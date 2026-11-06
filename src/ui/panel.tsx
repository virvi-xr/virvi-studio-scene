// The chat panel (React-ECS, right side). What it shows comes from studio/chat.ts and studio/state.ts; this draws it
// and sends what the visitor does through the client, then asks the loop to re-read.
import ReactEcs, { Input, Label, ReactEcsRenderer, UiEntity } from '@dcl/sdk/react-ecs'
import type { StudioClient } from '../api/client'
import type { StudioKind } from '../api/types'
import { MAX_PROMPT, messageText, outOfPrompts, promptBody, promptsBlocked, promptsLine, proposalSlots, retryAction, showsStudio, switcherDesigns, toggleSlot } from '../studio/chat'
import { PAUSED_NOTE, refusalText } from '../studio/copy'
import type { LoopState, StudioLoop } from '../studio/loop'
import { pageMessages } from '../studio/state'
import { Btn, C } from './kit'
import { KindPicker } from './kinds'
import { Proposal } from './proposal'

export type PanelDeps = {
  client: Pick<StudioClient, 'prompt' | 'createDesign'>
  loop: Pick<StudioLoop, 'select' | 'refresh'>
  /** Task 9: the top-up checkout. The button shows only once this is wired. */
  onTopUp?: () => void
}

const ui = {
  open: false,
  state: null as LoopState | null,
  line: null as string | null, // Virvi's current line, for stages with nothing else to show
  draft: '',
  page: 0,
  sending: false,
  refusal: null as { text: string; action?: 'topup' | 'fix' } | null,
  picker: false,
  switcher: false,
  ticks: { messageId: '', ticked: [] as string[] },
}

let deps: PanelDeps

export const openPanel = () => { ui.open = true }

export function updatePanel(state: LoopState, line: string | null) {
  if (ui.state?.activeDesignId !== state.activeDesignId) { ui.page = 0; ui.refusal = null }
  ui.state = state
  if (line !== null) ui.line = line
}

async function act(fn: () => Promise<{ ok: boolean; body: any }>, onOk: (body: any) => void) {
  if (ui.sending) return
  ui.sending = true
  ui.refusal = null
  try {
    const r = await fn()
    if (r.ok) onOk(r.body)
    else ui.refusal = refusalText(r.body ?? {}, new Date())
  } catch {
    ui.refusal = refusalText({}, new Date())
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

function PanelUi() {
  if (!ui.open) return null
  const s = ui.state
  const view = s?.view ?? { stage: 'signing_in' as const }
  const detail = s?.detail ?? null
  const studio = showsStudio(view.stage)
  const paused = promptsBlocked(view.stage)
  const name = s?.designs.find((d) => d.id === s.activeDesignId)?.name ?? null
  const busy = ui.sending || paused || view.stage === 'thinking' || view.stage === 'building'
  const showPicker = studio && !paused && (ui.picker || !s?.activeDesignId)
  const page = detail ? pageMessages(detail.messages, ui.page) : null
  const pick = detail && view.stage === 'needs_input' && detail.design.kind === 'wearable' ? proposalSlots(detail.messages) : null
  if (pick && ui.ticks.messageId !== pick.messageId) ui.ticks = { messageId: pick.messageId, ticked: pick.ticked }
  const retry = view.stage === 'failed' && detail ? retryAction(view.retry, detail.messages) : null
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
        <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', margin: { bottom: 8 } }}>
          {name && <Btn label={name} onPress={() => { ui.switcher = !ui.switcher }} />}
          <Btn label="New design" onPress={() => { ui.picker = true; ui.switcher = false }} disabled={ui.sending || paused} />
        </UiEntity>
      )}
      {studio && ui.switcher && (
        <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', padding: 8, margin: { bottom: 8 } }} uiBackground={{ color: C.card }}>
          {switcherDesigns(s?.designs ?? []).map((d) => (
            <UiEntity key={d.id} uiTransform={{ width: '100%', height: 36, alignItems: 'center', padding: { left: 8 } }}
              uiBackground={{ color: d.id === s?.activeDesignId ? C.mine : C.clear }}
              onMouseDown={() => { ui.switcher = false; deps.loop.select(d.id) }}>
              <Label value={d.name} fontSize={18} color={C.text} />
            </UiEntity>
          ))}
        </UiEntity>
      )}

      {paused && <Label value={PAUSED_NOTE} fontSize={17} color={C.dim} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%', margin: { bottom: 8 } }} />}
      {!studio && <Label value={ui.line ?? ''} fontSize={19} color={C.dim} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%', margin: { bottom: 8 } }} />}
      {showPicker && <KindPicker busy={ui.sending} onPick={create} onCancel={s?.activeDesignId ? () => { ui.picker = false } : null} />}

      {studio && !showPicker && page && (
        <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', margin: { bottom: 8 } }}>
          {page.hasEarlier && <Btn label="Earlier" onPress={() => { ui.page += 1 }} height={32} fontSize={16} />}
          {page.items.length === 0 && <Label value="Tell Virvi what you'd like to make." fontSize={18} color={C.muted} uiTransform={{ margin: { top: 8, bottom: 8 } }} />}
          {page.items.map((m) => (
            <UiEntity key={m.id} uiTransform={{ width: '100%', padding: 10, margin: { top: 6 } }} uiBackground={{ color: m.role === 'user' ? C.mine : C.card }}>
              <Label value={messageText(m)} fontSize={17} color={m.role === 'system' ? C.dim : C.text} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%' }} />
            </UiEntity>
          ))}
          {page.hasLater && <Btn label="Later" onPress={() => { ui.page = Math.max(0, ui.page - 1) }} height={32} fontSize={16} />}
        </UiEntity>
      )}

      {pick && <Proposal pick={pick} ticked={ui.ticks.ticked} onToggle={(c) => { ui.ticks.ticked = toggleSlot(ui.ticks.ticked, c) }} />}
      {retry && <Btn label={retry.label} onPress={() => send(retry.body)} disabled={ui.sending} primary />}

      {studio && !showPicker && (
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
      {ui.refusal && <Label value={ui.refusal.text} fontSize={17} color={C.red} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%', margin: { top: 6 } }} />}
      {ui.refusal?.action === 'fix' && <Btn label="Fix it" onPress={() => send({ fixChecks: true })} disabled={ui.sending} />}

      {studio && usage && (
        <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', margin: { top: 8 } }}>
          <Label value={promptsLine(usage)} fontSize={16} color={C.dim} uiTransform={{ margin: { right: 10 } }} />
          {(out || ui.refusal?.action === 'topup') && deps.onTopUp && <Btn label="Top up" onPress={deps.onTopUp} height={32} fontSize={16} />}
        </UiEntity>
      )}
    </UiEntity>
  )
}

export function mountPanel(d: PanelDeps) {
  deps = d
  ReactEcsRenderer.setUiRenderer(PanelUi, { virtualWidth: 1920, virtualHeight: 1080 })
}
