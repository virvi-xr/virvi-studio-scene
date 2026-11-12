// The studio API's JSON, trimmed to what the scene reads. Sources: the website's lib/studio.ts and the server's studio/designs.ts, studio/wall.ts.

export type StudioKind = 'wearable' | 'emote' | 'scene'

export type Usage = {
  plan: string
  promptsLeft: number
  credits: number
  giftedPrompts: number
  allowance: number
  resetsAt: string
  openDesigns: number
  openDesignLimit: number | null
  topup: { cents: number; prompts: number }
  freeFinalizes: { available: number; held: number }
  creditCents?: number
  mana?: boolean
  paused?: boolean
}

export type Role = 'owner' | 'collaborator' | 'viewer'

export type Member = { userId: string; displayName: string | null; role: Role; joinedAt: string }

export type MyInvite = {
  id: string
  designId: string
  designName: string
  inviterName: string | null
  role: 'collaborator' | 'viewer'
  expiresAt: string
}

export type People = {
  members: Member[]
  invites?: { id: string; email: string | null; wallet: string | null; role: 'collaborator' | 'viewer'; expiresAt: string }[]
}

export type PublicDesign = {
  id: string
  name: string
  kind: StudioKind
  agent: string
  status: 'idle' | 'building' | string
  archivedAt: string | null
  lastJobAt: string | null
  finalizedAt: string | null
  createdAt: string
  role: Role
  ownerName?: string | null
}

export type Checker = { pass: boolean; failures: number; warnings: number; triangles?: { count: number; limit: number } | null } | null

export type View = { status: 'queued' | 'ready' | 'failed' | string; frames: number; urls: string[]; renderedAt: string; pending?: boolean }

export type FinalizedRevision = {
  revision: number
  kind: 'first' | 'revision'
  status: 'packaging' | 'ready' | 'failed' | string
  amountCents: number
  paidAt: string | null
}

export type Piece = {
  id: string
  category: string
  name: string
  /** `sound`: an emote's sound, a signed link (the server's piece-sounds), when it has one. */
  revision: { number: number; changeKind: string; checker: Checker; createdAt: string; sound?: string | null } | null
  renders: Record<string, View>
  finalized: FinalizedRevision[]
}

export type Message = {
  id: string
  role: 'user' | 'agent' | 'system'
  agent: string | null
  text: string
  proposal: { slots: { category: string; recommended: boolean; reason?: string }[] } | null
  jobId: string | null
  createdAt: string
  sender: { userId: string; displayName: string | null } | null
}

export type WallState = { shown: boolean; hidden: boolean; marketplaceUrl: string | null }

export type DesignDetail = {
  design: PublicDesign
  wall: WallState
  pieces: Piece[]
  messages: Message[]
  role: Role | null
  members: Member[]
  activeJob: {
    id: string
    type: 'prompt' | 'render' | 'finalize' | string
    status: string
    fixClipping?: { emote: string; bodyShape: 'male' | 'female'; outfit: string } | null
    phase: string | null
    progress: string[]
    senderName: string | null
  } | null
  set: {
    revisions: string
    views: Record<string, { status: 'queued' | 'ready' | 'failed' | string; frames: number; fps: number | null; renderedAt: string }>
    checks: { emote: string; bodyShape: string; state: 'fine' | 'clipping' | string }[]
    freeFixesLeft: Record<string, number>
  }
  lastPrompt: { jobId: string; outcome: string | null; status: string } | null
}

export type QuoteLine = {
  category: string
  revisionId: string
  revisionNumber: number
  pieceName: string
  priceKind: 'first' | 'first_extra' | 'revision' | 'revision_extra'
  amountCents: number
  waived: boolean
  held?: boolean
  gift?: boolean
  giftCents?: number
  admin?: boolean
}

export type FinalizeQuote = {
  pieces: { category: string; name: string; revisionNumber: number; state: 'payable' | 'entitled' | 'blocked' | 'none'; kind: 'first' | 'revision'; checker: Checker }[]
  lines: QuoteLine[]
  totalCents: number
  creditCents: number
  dueCents: number
  blocked: string[]
  giftsUsed: number
  notes: string[]
}

export type WallEntry = {
  designId: string
  name: string
  kind: StudioKind
  creator: string
  marketplaceUrl: string | null
  shownAt: string
  frames: string[]
}
