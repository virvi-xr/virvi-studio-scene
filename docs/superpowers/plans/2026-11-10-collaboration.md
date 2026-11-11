# In-world collaboration: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring Design Studio collaboration (LIV-159 phase 1) into the Decentraland studio scene. Visitors see designs shared with them, accept invites from Virvi's panel, invite the player standing next to them by wallet, and see who sent each prompt. Collaborators prompt and finalize; viewers watch.

**Architecture:** The server needs no new routes. Every collaboration route in `apps/server/src/routes/studio.ts` already runs with the `auth`/`work` preHandler sets, which accept the studio pass (`STUDIO_ROUTE_SCENE_PASS`). Notifications (`/api/notifications`) refuse the pass, so the scene reads `GET /api/studio/invites` directly. The scene gains typed client calls, a pure `people.ts` module (copy, rules, nearby-player filtering, invite notices), loop support for invites, and panel and hologram wiring. One vlm-v2 test task pins the studio pass on the collaboration routes.

**Tech Stack:** `@dcl/sdk` 7.30.1 with React-ECS, and vitest (scene repo `~/-VLM/virvi-studio-scene`). vlm-v2 server tests for Task 1.

**Spec:** vlm-v2 `docs/superpowers/specs/2026-11-10-studio-collaboration-design.md` (phase 1). The in-world design calls below are Claude's: the owner skipped questions on 2026-11-10.

## Design calls (Claude's, owner skipped questions)

- **Invite the player next to you:** the panel's People view lists the players currently in the scene (`onEnterScene`/`onLeaveScene`/`getPlayer` from `@dcl/sdk/players`; `userId` is the wallet). The owner gets "Invite" (collaborator) and "Invite as viewer" for each one. Guests (`isGuest`), the visitor themselves, current members and already-invited wallets are left out. Invites go by wallet: `POST /api/studio/designs/:id/invites { wallet, role }`. A visitor who's signed into the studio already has a wallet account, so the invite reaches them at once. Otherwise it waits and is claimed when they sign in.
- **Invites to me:** fetched on the first poll, then every 60 s, and right after accept or decline (the website's bell also polls every 60 s). They're listed at the top of the panel with Accept and Decline. A new one makes Virvi say `"<inviter> invited you to <design>."` once. Accepting selects that design.
- **Managing people** (role changes, removing, cancelling and resending invites, inviting by email) stays on the website. The People view links to `${webOrigin}/studio/<id>` with "Manage people on Virvi". Leave is in-world for non-owners, behind a confirm step.
- **Viewers:** the website's viewer note replaces the message box. Finalize, the render requests, Looks fine/I see clipping and Top up are hidden for viewers. Download stays.
- **Names:** once a design has more than one member, each message shows its sender label above it. While a prompt job runs, the panel shows the website's "Working on …" line. The switcher labels shared designs the way the website does.
- **Losing access:** if the selected design starts returning 404 (removed, or the owner left), the loop drops it and selects the newest design still listed. Virvi says "You're no longer on that design."

## Global Constraints

- Everything from the Part 2 plan still holds:
  - `@dcl/sdk` 7.30.1 exact;
  - only signed render URLs as remote images;
  - links open only through `openExternalUrl`;
  - never log tokens or hand-off codes;
  - commit trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`;
  - Node 22.
- Copy the website's strings verbatim, typographic apostrophe `’` included:
  - `roleLabel`: `'Owner'`, `'Collaborator'`, `'Viewer'`.
  - `boxState`: `'Working on your prompt'`, `` `Working on ${name}’s prompt` ``, `'Working on someone else’s prompt'`.
  - `senderLabel`: `'You'`, otherwise the name, otherwise `'Someone'`. A support sender is `'Virvi support'`.
  - Design list: `` `${ownerName}’s design` `` or `'Shared with you'`, followed by `` ` · ${roleLabel}` ``.
  - Viewer note: `'You can view this design. Ask the owner to make you a collaborator to send prompts.'`
  - Leave confirm: `'Leave this design? You keep the packages finalized while you were on it.'`
  - Invite line: `` `${inviterName} invited you` ``, followed by `` ` as a ${role}` `` (role lower-case).
  - Wallet refusals:
    - `already_member` → `'That wallet is already on this design.'`
    - `already_invited` → `'That wallet already has an invite to this design.'`
    - `members_full` → `'This design is full. Remove someone or cancel an invite to make room.'`
    - `invite_limit` → `'You’ve sent today’s invites. Try again tomorrow.'`
    - `self` → `'That’s your own wallet.'`
    - `archived` → `'This design is archived. Unarchive it to invite people.'`
    - anything else → `'Something went wrong. Try again.'`
  - Accept refusals:
    - `already_member` → `'You’re already on this design.'`
    - `members_full` → `'This design is full. Ask the owner to make room.'`
    - `expired` → `'This invite has expired. Ask the owner to send a new one.'`
    - `used` → `'This invite has already been used.'`
  - A `403 { code: 'viewer' }` from any route shows the viewer note.
- Server shapes (from origin/main `ea9611ea`; read them there):
  - `GET /api/studio/designs` items gain `role: 'owner'|'collaborator'|'viewer'` and `ownerName: string|null`.
  - `GET /api/studio/designs/:id` gains:
    - `role` (null for Virvi support);
    - `members: { userId, displayName, role, joinedAt }[]`, owner first;
    - `messages[].sender: { userId, displayName } | null`;
    - `activeJob.senderName: string|null`.
  - `GET /api/studio/designs/:id/people` → `{ members, invites? }`. `invites` is owner only.
  - `POST …/invites` → `201 { invite: { id, email, wallet, role, expiresAt, link } }`.
  - `GET /api/studio/invites` → `[{ id, designId, designName, inviterName, role, expiresAt }]`.
  - `POST /api/studio/invites/:id/accept` → `{ designId, role }`.
  - `POST /api/studio/invites/:id/decline` → 204.
  - `DELETE /api/studio/designs/:id/members/:userId` (self = leave) → 204, or `400 owner`.
  - Errors come back as `{ error, code }`.
- The sign-in response's `user.id` is the visitor's own user id. The client keeps it as `me` and needs it for "You" and for Leave.

## Review Focus

1. **The selected design disappears while the visitor is in the scene** (removed, left, or the design is deleted). They expect to land on another design, not a stuck error. Task 4 has a loop test.
2. **A nearby player is already a member or already invited.** They expect no Invite button rather than an error. Task 3 tests `nearbyInvitable`.
3. **A viewer reaches an action anyway**, for example the role changed to viewer mid-session. They expect the viewer note, not "Something went wrong". Task 3 maps `refusal`, and Task 5 refreshes the role on the next poll.
4. **The owner never sees Leave**, because the owner can't leave (`400 owner`). Task 3 tests `canLeave`.
5. **The same invite never makes Virvi announce it twice** across polls. A declined invite that's re-sent (same id renewed) isn't announced again in that visit. Task 3 tests `InviteNotices`.

---

### Task 1 (vlm-v2): the studio pass works on the collaboration routes

**Files:** Test `apps/server/test/studio-pass-collab.test.ts`. Work on a branch `test/studio-pass-collab` off `main`, in a worktree.

- [ ] **Step 1: Write the tests.** Reuse `studio-pass.test.ts`'s sign-in mocks and helpers. Owner A signs in through the studio parcel (studio pass), and wallet B signs in the same way. Assert each of these:
  - A invites B by wallet → 201. B's `GET /api/studio/invites` lists it, with the studio pass. B accepts → `{ designId, role: 'collaborator' }`.
  - B's `GET /api/studio/designs` includes the design with `role: 'collaborator'` and `ownerName`.
  - `GET …/people` works for both. B's view has no `invites`.
  - B prompts (202). The detail's `activeJob.senderName` is B's name.
  - A viewer C gets `403 { code: 'viewer' }` on `POST …/prompts`.
  - B leaves (`DELETE …/members/<B>`) → 204, and B's detail is then 404.
  - Decline → 204.
  - `GET /api/notifications` with a studio pass → `403 studio_pass_not_allowed`. This pins the design call.
- [ ] **Step 2: Run them.** `TEST_DATABASE_URL=postgres://vlm:vlm_dev@localhost:5432/vlm_test_mana npx vitest run --no-file-parallelism test/studio-pass-collab.test.ts`. Expected: PASS. No production change is expected. If one fails, report it; don't change server code.
- [ ] **Step 3: Commit** `test(studio): the studio pass works on collaboration routes`.

### Task 2: client and types

**Files:** Modify `src/api/types.ts`, `src/api/client.ts`. Test `test/client.test.ts`.

**Interfaces:**
- Produces:
  - Types: `Role = 'owner'|'collaborator'|'viewer'`; `Member = { userId: string; displayName: string|null; role: Role; joinedAt: string }`; `MyInvite = { id; designId; designName; inviterName: string|null; role: 'collaborator'|'viewer'; expiresAt }`; `People = { members: Member[]; invites?: { id; email: string|null; wallet: string|null; role; expiresAt }[] }`.
  - `PublicDesign` gains `role: Role` and `ownerName: string|null`.
  - `DesignDetail` gains `role: Role|null` and `members: Member[]`; `Message` gains `sender: { userId: string; displayName: string|null } | null`; `activeJob` gains `senderName: string|null`.
  - Client: `me(): { id: string; displayName: string } | null` (from the last studio sign-in's `user`; cleared when the token is cleared); `people(designId)`; `inviteWallet(designId, wallet: string, role: 'collaborator'|'viewer')`; `myInvites()`; `acceptInvite(inviteId)`; `declineInvite(inviteId)`; `leave(designId)` (DELETE `…/members/${me.id}`; returns `{ ok:false, status:0, body:{ code:'not_signed_in' } }` without `me`).
- [ ] **Step 1: Write the failing tests.**
  - Each call hits the exact method and path, with the body above.
  - `me()` reflects a studio sign-in and is cleared after a guest re-sign.
  - `leave` uses `me().id`.
  - `inviteWallet` lowercases the wallet.
- [ ] **Step 2: Run them.** Expected: FAIL. **Step 3: Implement.** **Step 4: Run** `npm test` and `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: collaboration calls in the studio client`.

### Task 3: people rules and copy (pure)

**Files:** Create `src/studio/people.ts`. Test `test/people.test.ts`.

**Interfaces:**
- Consumes Task 2's types.
- Produces:
  - `roleLabel(role)`, `senderLabel(sender, meId)`, `boxState(detail, meId): string | null`, `designLabel(d: PublicDesign): string | null` (null for the visitor's own designs), `inviteLine(i: MyInvite)`.
  - `VIEWER_NOTE`, `LEAVE_CONFIRM`.
  - `peopleRefusal(body): string`, `acceptRefusal(body): string`, `isViewerRefusal(body): boolean`.
  - `canPrompt(role: Role|null): boolean` (owner or collaborator; null, for support, is false in the scene), `canLeave(role): boolean` (collaborator or viewer).
  - `showSenders(detail): boolean` (more than one member).
  - `type NearbyPlayer = { userId: string; name: string; isGuest: boolean }` and `nearbyInvitable(players: NearbyPlayer[], meWallet: string|null, people: People|null): NearbyPlayer[]`. It drops guests, the visitor themselves, members, and wallets with an open invite, comparing case-insensitively. It returns nothing unless the visitor is the owner, shown by `people.invites` being present. The result is sorted by name.
  - `class InviteNotices { take(invites: MyInvite[]): MyInvite[] }`, which returns invites not seen before in this visit.
- [ ] **Step 1: Write the failing tests.**
  - Every string in Global Constraints, exactly.
  - `boxState` for my own, someone else's, a nameless and no job (null).
  - `nearbyInvitable` drops each excluded case and keeps mixed-case wallets matched.
  - `InviteNotices` doesn't announce the same id twice, and announces a new id.
  - `canLeave('owner') === false`.
  - `isViewerRefusal({code:'viewer'})`.
- [ ] **Step 2: Run them.** Expected: FAIL. **Step 3: Implement.** **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: collaboration rules and copy`.

### Task 4: loop: invites, people and losing access

**Files:** Modify `src/studio/loop.ts`. Test `test/loop.test.ts`.

**Interfaces:**
- Produces:
  - `LoopState` gains `invites: MyInvite[]`, `people: People | null` (for the active design; fetched with each full read and when the active design changes), and `lost: boolean` (true for one publish after the active design 404'd and was dropped).
  - `StudioLoop` gains `refreshInvites()` and `refreshPeople()`.
- [ ] **Step 1: Write the failing tests.** With a fake client and clock, check that:
  - Invites are fetched on the first studio poll and then every 60 s, with no studio calls when the visitor isn't on a studio pass.
  - `refreshInvites()` re-fetches on the next tick.
  - People are fetched for the active design on select and on full reads.
  - A 404 on `design(active)` drops the selection, re-reads the design list, selects the newest listed design (or none), and publishes `lost: true` once.
  - A failed invites fetch keeps the last list.
- [ ] **Step 2: Run them.** Expected: FAIL. **Step 3: Implement.** **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: the loop follows invites, people and lost access`.

### Task 5: panel, hologram and Virvi wiring

**Files:** Modify `src/ui/panel.tsx` (split into `src/ui/people.tsx` and `src/ui/invites.tsx` so `panel.tsx` stays under about 250 lines), `src/scene/hologram.ts`, `src/scene/finalize.ts`, `src/index.ts`. Create `src/scene/players.ts` (it collects `NearbyPlayer`s from `onEnterScene`/`onLeaveScene`/`getPlayer`, and is thin).

- [ ] **Step 1: Wire it, following the design calls:**
  - **Invites** at the top of the panel: `inviteLine`, design name, Accept/Decline. An accept refusal shows `acceptRefusal`. Accepting selects the design and calls `refreshInvites()`.
  - **Virvi announcements:** a new invite (from `InviteNotices`) makes Virvi say `` `${inviterName ?? 'Someone'} invited you to ${designName}.` `` once. `lost` makes Virvi say `'You’re no longer on that design.'`
  - **Switcher labels:** shared designs show `designLabel`.
  - **People view:** opened by a "People" header button. It lists members with `roleLabel` (and "You" for me), then the owner's "Nearby" list from `nearbyInvitable` with "Invite" / "Invite as viewer" buttons (a refusal shows `peopleRefusal`, success calls `refreshPeople()`). It also has "Manage people on Virvi" (opens `${webOrigin}/studio/<id>`) and Leave with `LEAVE_CONFIRM` (a second click confirms) when `canLeave`.
  - **Messages:** each one shows `senderLabel` above it when `showSenders`. The "Working on …" line (`boxState`) shows under the header while a prompt job runs.
  - **Viewers:** when `!canPrompt(role)`, `VIEWER_NOTE` replaces the input. The hologram hides render requests and clipping buttons, Finalize hides, and Download and the wall toggle (owner only) stay. Any refusal with `isViewerRefusal` shows `VIEWER_NOTE`.
  - **Wall toggle:** owner only. `PUT /wall` is owner-only on the server; check, and hide it for others.
- [ ] **Step 2: Verify.** Run `npm test`, `npx tsc --noEmit`, `npm run build` and `npm run budget`. Add the new in-world checks to `docs/checks/in-world.md` under "Collaboration": two players in the parcel, invite, the invitee accepts in-world, both prompt, names show, the viewer sees the note, leave, the owner removes on the website and the other visitor lands on another design.
- [ ] **Step 3: Commit** `feat: collaboration in the studio`.

### Task 6: README

- [ ] **Step 1: Document the feature.** Add a "Working together" section to `README.md`: what visitors can do in-world, what stays on the website, and that invites to nearby players go by wallet. Commit `docs: working together in the studio`.
