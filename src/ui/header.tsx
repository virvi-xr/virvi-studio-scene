// The panel header: the design name (opens the switcher), Rename, Archive, People and New design. Rename swaps it for an
// Input; Archive asks once more before it goes.
import ReactEcs, { Input, Label, UiEntity } from '@dcl/sdk/react-ecs'
import { ARCHIVE_ARMED_LABEL, ARCHIVE_LABEL, archiveConfirm, KEEP_LABEL } from '../studio/archive'
import { CANCEL_LABEL, MAX_NAME, RENAME_LABEL, SAVE_LABEL } from '../studio/rename'
import { Btn, C } from './kit'
import { bubbleHeight, cutWords } from '../studio/chat'

const edit = { on: false, draft: '' }

/** Leave rename mode (another design, or the panel's own reset). */
export function resetRename() { edit.on = false; edit.draft = '' }

export type HeaderProps = {
  name: string | null
  hasDetail: boolean
  inPeople: boolean
  inInvite: boolean
  canRename: boolean
  /** The owner, and not while Virvi is working on it. */
  canArchive: boolean
  archiveArmed: boolean
  onArchive(): void
  onKeep(): void
  canInvite: boolean
  busy: boolean
  onSwitcher(): void
  onPeople(): void
  onInvite(): void
  onNew(): void
  /** Save pressed: the panel validates, sends, and returns true when the rename went through. */
  onSave(name: string): Promise<boolean>
}

export function Header(p: HeaderProps) {
  const save = () => { void p.onSave(edit.draft).then((ok) => { if (ok) resetRename() }) }
  if (edit.on) {
    return (
      <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', margin: { bottom: 8 } }}>
        <Input
          uiTransform={{ width: 350, height: 40, margin: { right: 8 } }}
          uiBackground={{ color: C.card }}
          color={C.text}
          fontSize={18}
          value={edit.draft}
          disabled={p.busy}
          onChange={(v) => { edit.draft = v.slice(0, MAX_NAME + 20) }}
          onSubmit={() => { if (!p.busy) save() }}
        />
        <Btn label={SAVE_LABEL} primary disabled={p.busy} onPress={save} />
        <Btn label={CANCEL_LABEL} onPress={resetRename} />
      </UiEntity>
    )
  }
  return (
    <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', margin: { bottom: 8 } }}>
      {p.name && (
        <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', margin: { bottom: 6 } }}>
          <Btn label={`${cutWords(p.name, 30)} ▾`} onPress={p.onSwitcher} />
          {p.canRename && !p.archiveArmed && <Btn label={RENAME_LABEL} onPress={() => { edit.on = true; edit.draft = p.name ?? '' }} height={34} fontSize={16} />}
          {p.canArchive && <Btn label={p.archiveArmed ? ARCHIVE_ARMED_LABEL : ARCHIVE_LABEL} primary={p.archiveArmed} disabled={p.busy} onPress={p.onArchive} height={34} fontSize={16} />}
          {p.canArchive && p.archiveArmed && <Btn label={KEEP_LABEL} onPress={p.onKeep} height={34} fontSize={16} />}
        </UiEntity>
      )}
      {p.name && p.canArchive && p.archiveArmed && (
        <Label value={archiveConfirm(p.name)} fontSize={16} color={C.dim} textWrap="wrap" textAlign="top-left"
          uiTransform={{ width: '100%', height: bubbleHeight(archiveConfirm(p.name), 16, 584), margin: { bottom: 6 } }} />
      )}
      <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center' }}>
        {p.hasDetail && p.canInvite && <Btn label={p.inInvite ? 'Back' : 'Invite'} primary={!p.inInvite} onPress={p.onInvite} />}
        {p.hasDetail && !p.inInvite && <Btn label={p.inPeople ? 'Back' : 'People'} onPress={p.onPeople} />}
        <Btn label="New design" onPress={p.onNew} disabled={p.busy} />
      </UiEntity>
    </UiEntity>
  )
}
