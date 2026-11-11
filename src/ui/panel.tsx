// The chat panel (React-ECS, right side). What it shows comes from studio/chat.ts and studio/state.ts; this draws it
// and sends what the visitor does through the client, then asks the loop to re-read.
import ReactEcs, { Input, Label, ReactEcsRenderer, UiEntity } from '@dcl/sdk/react-ecs'
import type { StudioClient } from '../api/client'
import type { MyInvite, StudioKind } from '../api/types'
import { MAX_PROMPT, bubbleHeight, messageText, progressLines, outOfPrompts, promptBody, promptsBlocked, promptsLine, proposalSlots, retryAction, showsStudio, switcherDesigns, toggleSlot } from '../studio/chat'
import { PAUSED_NOTE } from '../studio/copy'
import type { LoopState, StudioLoop } from '../studio/loop'
import { acceptRefusal, boxState, canPrompt, designLabel, inviteCandidates, peopleRefusal, senderLabel, showSenders, VIEWER_NOTE, type NearbyPlayer } from '../studio/people'
import { actionRefusal, LeaveConfirm, refusalToShow, topUpAllowed } from '../studio/roles'
import { SpeechHold } from '../studio/speech'
import { renameError } from '../studio/rename'
import { archiveCurrentLabel } from '../studio/archive'
import type { RefusalAction } from '../studio/copy'
import { pageMessages } from '../studio/state'
import { Btn, C } from './kit'
import { Header, resetRename } from './header'
import { Invites } from './invites'
import { KindPicker } from './kinds'
import { PeopleView } from './people'
import { InvitePicker, type InviteRole } from './invite'
import { Proposal } from './proposal'

export type PanelDeps = {
  client: Pick<StudioClient, 'prompt' | 'createDesign' | 'renameDesign' | 'archiveDesign' | 'me' | 'inviteWallet' | 'acceptInvite' | 'declineInvite' | 'leave'>
  loop: Pick<StudioLoop, 'select' | 'refresh' | 'refreshInvites' | 'refreshPeople' | 'answered'>
  webOrigin: string
  openUrl(url: string): void
  /** Players in the scene and the local player's wallet (scene/players.ts). */
  players: () => NearbyPlayer[]
  meWallet: () => string | null
  /** Task 9: the top-up checkout. The button shows only once this is wired. */
  onTopUp?: () => void
}

const ui = {
  open: false,
  state: null as LoopState | null,
  line: null as string | null, // Virvi's current line, for stages with nothing else to show
  lineHold: new SpeechHold(), // a collaboration line (lost access) shows in any stage while held
  draft: '',
  page: 0,
  sending: false,
  refusal: null as { text: string; action?: RefusalAction } | null,
  picker: false,
  switcher: false,
  people: false,
  inviting: false,
  inviteRole: 'collaborator' as InviteRole,
  peopleRefusal: null as string | null,
  inviteRefusal: null as string | null,
  leave: new LeaveConfirm(),
  archive: new LeaveConfirm(), // the same second-click confirm, for Archive
  ticks: { messageId: '', ticked: [] as string[] },
}

let deps: PanelDeps

export const openPanel = () => { ui.open = true }

/** `line`: the director's stage line; `held`: a collaboration line, which the stage line can't replace for SPEECH_MS. */
export function updatePanel(state: LoopState, line: string | null, held: string | null = null) {
  if (ui.state?.activeDesignId !== state.activeDesignId) { ui.page = 0; ui.refusal = null; resetRename(); ui.people = false; ui.inviting = false; ui.peopleRefusal = null; ui.leave.reset(); ui.archive.reset() }
  ui.state = state
  const now = Date.now()
  if (held !== null) { ui.line = held; ui.lineHold.hold(now) }
  else if (ui.lineHold.stage(line, now) !== null) ui.line = line
}

/** Drop an answered invite from the list shown and the loop's, before the next invites read lands. */
function dropInvite(id: string) {
  deps.loop.answered(id)
  if (ui.state) ui.state = { ...ui.state, invites: ui.state.invites.filter((x) => x.id !== id) }
}

/** Open or close the People view; opening it re-reads the people (invites, for Nearby). */
function toggleInviting() {
  ui.inviting = !ui.inviting
  ui.people = false
  ui.switcher = false
  ui.picker = false
  ui.peopleRefusal = null
  if (ui.inviting) deps.loop.refreshPeople()
}

function togglePeople() {
  ui.inviting = false
  ui.people = !ui.people
  ui.switcher = false
  ui.picker = false
  ui.peopleRefusal = null
  ui.leave.reset()
  if (ui.people) deps.loop.refreshPeople()
}

async function act(fn: () => Promise<{ ok: boolean; body: any }>, onOk: (body: any) => void) {
  if (ui.sending) return
  ui.sending = true
  ui.refusal = null
  try {
    const r = await fn()
    if (r.ok) onOk(r.body)
    else ui.refusal = actionRefusal(r.body ?? {}, new Date())
  } catch {
    ui.refusal = actionRefusal({}, new Date())
  } finally {
    ui.sending = false
  }
}

function send(body: object | null) {
  const id = ui.state?.activeDesignId
  if (!id || !body) return
  void act(() => deps.client.prompt(id, body), () => { ui.draft = ''; ui.page = 0; deps.loop.refresh({ full: true }) })
}

function create(kind: StudioKind) {
  void act(() => deps.client.createDesign(kind), (d) => {
    ui.picker = false
    if (typeof d?.id === 'string') deps.loop.select(d.id)
    deps.loop.refresh({ full: true })
  })
}

/** Validate and send a new name; true when it was saved (the loop re-reads so the switcher and header follow). */
async function rename(name: string): Promise<boolean> {
  const id = ui.state?.activeDesignId
  if (!id || ui.sending) return false
  const bad = renameError(name)
  if (bad) { ui.refusal = { text: bad }; return false }
  let ok = false
  await act(() => deps.client.renameDesign(id, name), () => { ok = true; deps.loop.refresh({ full: true }) })
  return ok
}

/** Archive the active design (the owner's): the first press arms the confirm, the second archives. The loop then moves to
 * the next open design, or to the kind picker when there is none. */
async function archiveDesign() {
  const id = ui.state?.activeDesignId
  if (!id || ui.sending) return
  if (ui.archive.click(Date.now()) === 'confirm') { ui.refusal = null; return }
  await act(() => deps.client.archiveDesign(id), () => {
    ui.switcher = false
    resetRename()
    deps.loop.select(null)
    deps.loop.refresh({ full: true })
  })
}

/** Accept or decline an invite; accepting selects its design. */
async function answer(i: MyInvite, accept: boolean) {
  if (ui.sending) return
  ui.sending = true
  ui.inviteRefusal = null
  try {
    const r = accept ? await deps.client.acceptInvite(i.id) : await deps.client.declineInvite(i.id)
    if (!r.ok) ui.inviteRefusal = accept ? acceptRefusal(r.body ?? {}) : peopleRefusal(r.body ?? {})
    else {
      dropInvite(i.id)
      if (accept && typeof (r.body as any)?.designId === 'string') { deps.loop.select((r.body as any).designId); deps.loop.refresh({ full: true }) }
    }
    deps.loop.refreshInvites()
  } catch {
    ui.inviteRefusal = peopleRefusal({})
  } finally {
    ui.sending = false
  }
}

async function invite(p: NearbyPlayer, role: 'collaborator' | 'viewer') {
  const id = ui.state?.activeDesignId
  if (!id || ui.sending) return
  ui.sending = true
  ui.peopleRefusal = null
  try {
    const r = await deps.client.inviteWallet(id, p.userId, role)
    if (r.ok) deps.loop.refreshPeople()
    else ui.peopleRefusal = peopleRefusal(r.body ?? {})
  } catch {
    ui.peopleRefusal = peopleRefusal({})
  } finally {
    ui.sending = false
  }
}

async function leaveDesign() {
  const id = ui.state?.activeDesignId
  if (!id || ui.sending) return
  if (ui.leave.click(Date.now()) === 'confirm') return
  ui.sending = true
  ui.peopleRefusal = null
  try {
    const r = await deps.client.leave(id)
    if (r.ok) { ui.people = false; deps.loop.refresh({ full: true }) }
    else ui.peopleRefusal = peopleRefusal(r.body ?? {})
  } catch {
    ui.peopleRefusal = peopleRefusal({})
  } finally {
    ui.sending = false
  }
}

function PanelUi() {
  if (!ui.open) return null
  const s = ui.state
  const view = s?.view ?? { stage: 'signing_in' as const }
  const detail = s?.detail ?? null
  const studio = showsStudio(view.stage)
  const paused = promptsBlocked(view.stage)
  const name = s?.designs.find((d) => d.id === s.activeDesignId)?.name ?? null
  const busy = ui.sending || paused || view.stage === 'thinking' || view.stage === 'building'
  const role = detail?.role ?? null
  const mayPrompt = canPrompt(role)
  const viewer = !!detail && !mayPrompt
  const inPeople = studio && ui.people && !!detail
  const inInvite = studio && ui.inviting && !!detail && role === 'owner'
  const meId = deps.client.me()?.id ?? null
  const working = detail ? boxState(detail, meId) : null
  const showPicker = studio && !paused && !inPeople && !inInvite && (ui.picker || !s?.activeDesignId)
  const page = detail ? pageMessages(detail.messages, ui.page, 3) : null
  const pick = detail && view.stage === 'needs_input' && detail.design.kind === 'wearable' && mayPrompt ? proposalSlots(detail.messages) : null
  if (pick && ui.ticks.messageId !== pick.messageId) ui.ticks = { messageId: pick.messageId, ticked: pick.ticked }
  const retry = view.stage === 'failed' && detail && mayPrompt ? retryAction(view.retry, detail.messages) : null
  const usage = s?.usage ?? null
  const out = outOfPrompts(usage)
  const canSend = !busy && !!s?.activeDesignId && !out && promptBody(ui.draft, null) !== null

  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { right: 30, top: 110 }, width: 620, maxHeight: 860, flexDirection: 'column', padding: 18 }} uiBackground={{ color: C.bg }}>
      <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', margin: { bottom: 10 } }}>
        <Label value="Virvi Design Studio" fontSize={24} color={C.accent} />
        <Btn label="×" onPress={() => { ui.open = false }} width={40} fontSize={22} />
      </UiEntity>

      {studio && (
        <Header name={name} hasDetail={!!detail} inPeople={inPeople} inInvite={inInvite} canRename={role === 'owner'} canInvite={role === 'owner'} busy={ui.sending || paused}
          canArchive={role === 'owner' && !working} archiveArmed={ui.archive.armed(Date.now())} onArchive={() => void archiveDesign()} onKeep={() => ui.archive.reset()}
          onSwitcher={() => { ui.switcher = !ui.switcher }} onPeople={togglePeople} onInvite={toggleInviting} onNew={() => { ui.picker = true; ui.switcher = false }} onSave={rename} />
      )}
      {studio && <Invites invites={s?.invites ?? []} busy={ui.sending} refusal={ui.inviteRefusal} onAccept={(i) => void answer(i, true)} onDecline={(i) => void answer(i, false)} />}
      {working && <Label value={working} fontSize={17} color={C.accent} uiTransform={{ width: '100%', height: 24, margin: { bottom: 4 } }} />}
      {working && progressLines(detail?.activeJob?.progress ?? []).map((l, i) => (
        <Label key={i} value={l} fontSize={15} color={C.dim} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%', height: bubbleHeight(l, 15, 584), margin: { bottom: 4 } }} />
      ))}
      {studio && ui.switcher && (
        <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', padding: 8, margin: { bottom: 8 } }} uiBackground={{ color: C.card }}>
          {switcherDesigns(s?.designs ?? []).map((d) => (
            <UiEntity key={d.id} uiTransform={{ width: '100%', height: 36, alignItems: 'center', padding: { left: 8 } }}
              uiBackground={{ color: d.id === s?.activeDesignId ? C.mine : C.clear }}
              onMouseDown={() => { ui.switcher = false; deps.loop.select(d.id) }}>
              <Label value={designLabel(d) ? `${d.name} · ${designLabel(d)}` : d.name} fontSize={18} color={C.text} />
            </UiEntity>
          ))}
        </UiEntity>
      )}

      {paused && <Label value={PAUSED_NOTE} fontSize={17} color={C.dim} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%', height: bubbleHeight(PAUSED_NOTE, 17, 584), margin: { bottom: 8 } }} />}
      {(!studio || ui.lineHold.held(Date.now())) && <Label value={ui.line ?? ''} fontSize={19} color={C.dim} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%', height: bubbleHeight(ui.line ?? '', 19, 584), margin: { bottom: 8 } }} />}
      {showPicker && <KindPicker busy={ui.sending} onPick={create} onCancel={s?.activeDesignId ? () => { ui.picker = false } : null} />}

      {inInvite && detail && (
        <InvitePicker
          candidates={inviteCandidates(deps.players(), deps.meWallet(), s?.people ?? null, Date.now())}
          role={ui.inviteRole} loading={!s?.people} busy={ui.sending} refusal={ui.peopleRefusal}
          onRole={(r) => { ui.inviteRole = r }} onInvite={(p) => void invite(p, ui.inviteRole)}
          onEmail={() => deps.openUrl(`${deps.webOrigin}/studio/${encodeURIComponent(detail.design.id)}`)}
        />
      )}
      {inPeople && detail && (
        <PeopleView
          loading={!s?.people} members={detail.members} meId={meId} role={role} isOwner={role === 'owner'} busy={ui.sending}
          nearby={[]} onOpenInvite={toggleInviting}
          refusal={ui.peopleRefusal} leaveArmed={ui.leave.armed(Date.now())}
          onInvite={(p, r) => void invite(p, r)} onLeave={() => void leaveDesign()}
          onManage={() => deps.openUrl(`${deps.webOrigin}/studio/${encodeURIComponent(detail.design.id)}`)}
        />
      )}

      {studio && !showPicker && !inPeople && !inInvite && page && (
        <UiEntity uiTransform={{ width: '100%', maxHeight: 440, flexDirection: 'column', overflow: 'hidden', margin: { bottom: 8 } }}>
          {page.hasEarlier && <Btn label="Earlier" onPress={() => { ui.page += 1 }} height={32} fontSize={16} />}
          {page.items.length === 0 && <Label value="Tell Virvi what you'd like to make." fontSize={18} color={C.muted} uiTransform={{ margin: { top: 8, bottom: 8 } }} />}
          {page.items.map((m) => (
            <UiEntity key={m.id} uiTransform={{ width: '100%', flexDirection: 'column', flexShrink: 0, padding: 10, margin: { top: 6 } }} uiBackground={{ color: m.role === 'user' ? C.mine : C.card }}>
              {detail && showSenders(detail) && senderLabel(m, meId) && <Label value={senderLabel(m, meId) ?? ''} fontSize={14} color={C.accent} uiTransform={{ height: 18 }} />}
              <Label value={messageText(m)} fontSize={17} color={m.role === 'system' ? C.dim : C.text} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%', height: bubbleHeight(messageText(m), 17, 560) }} />
            </UiEntity>
          ))}
          {page.hasLater && <Btn label="Later" onPress={() => { ui.page = Math.max(0, ui.page - 1) }} height={32} fontSize={16} />}
        </UiEntity>
      )}

      {pick && <Proposal pick={pick} ticked={ui.ticks.ticked} onToggle={(c) => { ui.ticks.ticked = toggleSlot(ui.ticks.ticked, c) }} />}
      {retry && <Btn label={retry.label} onPress={() => send(retry.body)} disabled={ui.sending} primary />}

      {studio && !showPicker && !inPeople && !inInvite && viewer && <Label value={VIEWER_NOTE} fontSize={17} color={C.dim} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%', height: bubbleHeight(VIEWER_NOTE, 17, 584), margin: { top: 8 } }} />}
      {studio && !showPicker && !inPeople && !inInvite && !viewer && (
        <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', margin: { top: 8 } }}>
          <Input
            uiTransform={{ width: 470, height: 48, margin: { right: 8 } }}
            uiBackground={{ color: C.card }}
            color={C.text}
            placeholderColor={C.muted}
            placeholder="Tell Virvi what you'd like to make."
            fontSize={18}
            value={ui.draft}
            disabled={busy}
            onChange={(v) => { ui.draft = v.slice(0, MAX_PROMPT) }}
            onSubmit={() => { if (canSend) send(promptBody(ui.draft, pick ? ui.ticks.ticked : null)) }}
          />
          <Btn label="Send" primary disabled={!canSend} onPress={() => send(promptBody(ui.draft, pick ? ui.ticks.ticked : null))} />
        </UiEntity>
      )}
      {refusalToShow(ui.refusal?.text ?? null, viewer) && <Label value={ui.refusal?.text ?? ''} fontSize={17} color={C.red} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%', height: bubbleHeight(ui.refusal?.text ?? '', 17, 584), margin: { top: 6 } }} />}
      {mayPrompt && ui.refusal?.action === 'fix' && <Btn label="Fix it" onPress={() => send({ fixChecks: true })} disabled={ui.sending} />}
      {ui.refusal?.action === 'archive' && role === 'owner' && !working && !ui.archive.armed(Date.now()) && (
        <Btn label={archiveCurrentLabel(name)} onPress={() => void archiveDesign()} disabled={ui.sending} />
      )}

      {studio && usage && (
        <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', margin: { top: 8 } }}>
          <Label value={promptsLine(usage)} fontSize={16} color={C.dim} uiTransform={{ margin: { right: 10 } }} />
          {topUpAllowed(detail) && (out || ui.refusal?.action === 'topup') && deps.onTopUp && <Btn label="Top up" onPress={deps.onTopUp} height={32} fontSize={16} />}
        </UiEntity>
      )}
    </UiEntity>
  )
}

export function mountPanel(d: PanelDeps) {
  deps = d
  ReactEcsRenderer.setUiRenderer(PanelUi, { virtualWidth: 1920, virtualHeight: 1080 })
}
