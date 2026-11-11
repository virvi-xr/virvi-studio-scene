// Refusal copy, ported from the website's refusalMessage (vlm-v2 apps/web/src/lib/studio.ts) for the codes the scene can meet.

/** The website's PAUSED_NOTE (vlm-v2 apps/web/src/lib/studio.ts), copied. */
export const PAUSED_NOTE = 'Your studio access is paused, so you can’t send new messages. You can still finalize and download your designs. Contact support@virvi.io.'

const OWN_EMOTE = 'own'

const categoryLabel = (category: string) => category.replace(/_/g, ' ')

function joinAnd(items: string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

const emoteLabel = (kind: string, emote: string) => (kind === 'emote' || emote === OWN_EMOTE ? 'the emote' : `the ${emote}`)

/** Time left until `resetsAt`: `3 h 20 min`, or `20 min` under an hour. */
export function untilReset(resetsAt: string, now: Date): string {
  const mins = Math.max(0, Math.round((new Date(resetsAt).getTime() - now.getTime()) / 60_000))
  return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`
}

export type RefusalBody = { code?: string; resetsAt?: string; categories?: string[]; emote?: string }

export type RefusalAction = 'topup' | 'fix' | 'archive'

export function refusalText(body: RefusalBody, now: Date): { text: string; action?: RefusalAction } {
  switch (body.code) {
    case 'allowance':
      return {
        text: `You’ve used today’s prompts. More at midnight UTC${body.resetsAt ? ` (in ${untilReset(body.resetsAt, now)})` : ''}.`,
        action: 'topup',
      }
    case 'cost_ceiling':
      return { text: 'The studio needs a rest for today. Come back tomorrow.' }
    case 'busy':
      return { text: 'The agent is still working on your last message.' }
    case 'clipping_fix_limit':
      return { text: `We’ve tried to fix the clipping in ${emoteLabel(body.emote === OWN_EMOTE ? 'emote' : 'wearable', body.emote ?? 'emote')} twice. Describe what you see in a prompt and the agent will take another look.` }
    case 'not_seen':
      return { text: 'Play that emote first, then report what you see.' }
    case 'open_design_limit':
      // The website ends with ", or upgrade."; the scene can't upgrade, but it can archive the open one
      return { text: 'Your plan has room for one open design. Archive or finalize the one you have to start another.', action: 'archive' }
    case 'checks_failed':
      return {
        text: `${joinAnd((body.categories ?? []).map(categoryLabel)) || 'A piece'} failed the checker. Ask the agent to fix it: it doesn’t use a prompt.`,
        action: 'fix',
      }
    case 'payments_unavailable':
      return { text: 'Payments aren’t available right now.' }
    case 'rate_unavailable':
      return { text: 'MANA pricing is unavailable right now. Try again in a minute, or pay by card.' }
    default:
      return { text: 'Something went wrong. Try again in a moment.' }
  }
}
