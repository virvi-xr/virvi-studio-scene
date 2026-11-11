# In-world checks

These could not be run in a browser preview, so check them in-world before going live: once as a guest (not signed in) and once
signed in with a wallet on a parcel where the studio is on, against a server with a few opted-in designs and test payments.
Build with `npm run build` first.

## Virvi and the chat panel

### Virvi
- [ ] On arrival Virvi waves with a happy face and says "Hi! I'm Virvi. Tell me what you'd like to make." over its head; the line goes after about 6 s.
- [ ] Exactly one body animation and one face play at a time (no blended poses, no two faces showing).
- [ ] Moods change with the design: thinking face while the agent thinks, the tablet in hand with a determined face while it builds, dozing off after 3 min of building, a sad face on a failure.
- [ ] The tablet is only visible during `use_tech`, and sits roughly in Virvi's hands (it is a separate entity, not bound to the hand bone).
- [ ] When a new revision is ready Virvi runs (about 1 s) to 1.2 m in front of you, turns to the hologram and points with a proud face; it walks back to its spot when you send the next prompt.
- [ ] The speech text is readable from about 3 m, and its size and wrapping look right.

### Panel
- [ ] Clicking Virvi ("Talk to Virvi") opens the panel; so does walking within 3 m of it (only when you walk up, not every second). Spawn is 2.5 m from Virvi, so expect it to open on arrival.
- [ ] The header reads "Virvi Design Studio", with × to close.
- [ ] With no design, "What do you want to make?" shows Wearable / Emote / Building or furniture; picking one creates the design and opens it.
- [ ] Switching designs while a poll is under way shows the new design straight away, never the old one's conversation.
- [ ] The design name button opens the switcher (open designs, newest first); picking one switches the panel and the hologram. "New design" opens the kind picker.
- [ ] An empty conversation shows "Tell Virvi what you'd like to make."; Earlier / Later page through longer ones; agent Markdown shows as plain text, long messages end in "…".
- [ ] Typing a prompt and pressing Send (or Enter) sends it; Send is disabled while the agent works; the prompt clears; "<n> prompts left today" goes down by one.
- [ ] A proposal shows its slots as tick-boxes with the recommended ones ticked; the next prompt sends the ticked ones.
- [ ] A refusal shows in red under the input (for example a busy design).
- [ ] After a failed prompt the right button shows: Try again / Keep going / Fix it.
- [ ] The panel's size and font sizes look right on a normal screen (virtual 1920 × 1080).

### Hologram
- [ ] The frames show on the plane the right way up and not mirrored (the plane's UVs are set explicitly).
- [ ] `<` and `>` step one frame; holding one flips at about 12 frames a second; releasing stops.
- [ ] Dragging across the plane spins it, about one frame per 20 px (with the pointer locked, turning the camera does the same).
- [ ] View tabs beside the plane: a wearable shows Inspect, On avatar, Idle … Jump; an emote design On avatar and Your emote; a building Inspect and Walk through it; furniture Inspect and Scale. Piece tabs above the plane show when the design has more than one piece.
- [ ] Picking a view that isn't rendered shows "Rendering…" under the plane until the frames arrive.
- [ ] Every wearable's emote views (Idle … Jump) and an emote design's "Your emote" are played with every piece worn, and show "Looks fine" and "I see clipping" with "<n> free fixes left for this emote" under the plane.
- [ ] Both buttons are greyed out until the frames show; "I see clipping" is also greyed out while a prompt runs ("You can report clipping once the agent has finished."); a double click sends one report.
- [ ] While a clipping fix runs, the buttons go and "Being fixed… The agent is looking at frames of this emote. It renders again when it’s done." shows; a report after the free fixes are used says the clipping-fix limit line.
- [ ] Changing another piece (a new revision of it) re-renders the emote views when you look at them again.
- [ ] "Walk through it" opens `<website>/studio/<design id>` in the browser.
- [ ] While building, the plane shows the last frame dimmed with the progress lines under it.
- [ ] Spinning stays smooth after the first turn (three small planes behind the hologram load the next frames ahead).
- [ ] Another visitor in the scene sees their own Virvi and hologram, not yours.

## Checkout

### Finalize
- [ ] With a revision and no prompt running, "Finalize $X.YY" shows to the left of the hologram (below "I see clipping"); it is hidden while a prompt runs, with no revision, or when the quote is blocked or free with nothing covering it.
- [ ] A design that is covered by credit or a gift shows "Finalize Free with your credit".
- [ ] The price updates after a new revision, not on every poll.
- [ ] Clicking it opens the website checkout in the browser (confirm dialog from the explorer); a double click opens one link.
- [ ] If the link can't be made, Virvi says "I couldn't make your checkout link. Try again in a moment."
- [ ] After paying, within about 5 s of the package being ready Virvi jumps with a laughing face and says "It's yours! Download it on Virvi."; polling returns to 30 s.
- [ ] Walking away from an unpaid checkout: polling drops back to 30 s after 15 min.

### After finalizing
- [ ] "Download on Virvi" opens `<website>/studio/<id>`.
- [ ] "Show it on the wall" shows only once finalized, with ": on" when shown; clicking flips it and the wall of fame follows.
- [ ] A design the owner hid shows "Hidden by Virvi" (greyed, no toggle).
- [ ] A 409 shows "Finalize this design to show it on the wall." over Virvi's head.

### Top up
- [ ] When out of prompts, the panel's "Top up" button opens the website top-up checkout; a failure gives Virvi's checkout-link line.

### Top-up landing (round 1)
- [ ] After paying a top-up, the panel's prompt count rises within about 5 s of the payment landing, without reopening the panel; polling returns to 30 s after.
- [ ] Double-clicking Top up opens one link only.
- [ ] Switching to another design while a design checkout is open stops the 5 s polling.

## The wall

### Wall panels
- [ ] The wall loads at startup for guests and not-studio visitors too (no sign-in needed).
- [ ] With 3 or more entries the 3 panels show each entry's first frame; with 1 entry it hangs in the middle panel; with 2 they fill the left and middle panels.
- [ ] With more than 3 entries the set moves along by one every 8 s and every entry shows up in turn.
- [ ] Under each panel: the name, then "by <creator>" on the next line; long ones are cut at about 28 characters with "…".
- [ ] The middle panel slowly spins its entry's 12 frames (about 2 per second); the side panels stay on frame 1.
- [ ] No design on the wall: "Be the first on the wall!" on the middle panel, panels blank, no hover on them.
- [ ] After about 30 min the wall reads again and the images still load (signed URLs refreshed).
- [ ] With the server down at startup the panels stay blank and the wall is retried after about a minute; later failures keep the last entries.
- [ ] Toggling "Show it on the wall" (finalized design) re-reads the wall within a second or so; the design appears or leaves.

### Clicking an entry
- [ ] Hovering a filled panel says "Look closer"; empty panels give no hover.
- [ ] Clicking puts that entry's 12 frames on the hologram (spin by drag or arrows) with its name and creator under it.
- [ ] "See it on the Marketplace" shows only when the entry has a Marketplace link, and opens it (confirm dialog).
- [ ] "Back to your design" returns to the visitor's own design and view; so does picking a piece or a view.
- [ ] While an entry is on the hologram the visitor's own view, piece, clipping, Finalize, Download and wall buttons are hidden.
- [ ] If the visitor's design changes stage (a prompt starts, a render lands) the hologram goes back to their design.
- [ ] A guest can click an entry and spin it; "Back to your design" leaves the plane at its empty look.

## Collaboration

Needs two players (A the owner, B a second signed-in wallet) in the parcel. No browser: use the Decentraland client.

- [ ] A opens People: A sees "Owner", and B in Nearby with "Invite" and "Invite as viewer". With nobody else around it says "Nobody else is here right now."
- [ ] A guest in the parcel, A's own avatar, a member and a wallet with an open invite never appear in Nearby. A wallet whose invite has expired shows again.
- [ ] B is already in the parcel when A arrives (or A reloads the scene): B is in Nearby without having to walk out and back in.
- [ ] A taps "Invite": within a minute B's panel lists "A invited you as a collaborator" and Virvi says "A invited you to <design>." once (not again on later polls).
- [ ] An invite whose inviter has no display name reads "You’re invited as a collaborator", and Virvi says "Someone invited you to <design>."
- [ ] B taps Accept: the design is selected and the invite disappears at once (not a minute later). B taps Decline on another invite: it disappears. Accepting an invite A cancelled meanwhile says "This invite has already been used."
- [ ] B accepts an invite on the website while in the scene: within a minute the invite leaves the panel and the design is in B's switcher.
- [ ] With People open on B, A adds or removes someone on the website: B's member list follows within a poll. Closing and reopening People re-reads A's Nearby invites.
- [ ] Both prompt: each message shows its sender name above it ("You" for your own), and the other's running prompt shows "Working on <name>’s prompt".
- [ ] The switcher labels B's shared design "<A>’s design · Collaborator".
- [ ] A invites B as a viewer (or changes B's role on the website): B sees the viewer note in place of the message box, no Finalize, no render requests, no clipping buttons, no Top up and no wall toggle; Download still works. A role change mid-session shows the note, not "Something went wrong".
- [ ] A collaborator (not viewer) sees no wall toggle; the owner does.
- [ ] A never sees Leave. B taps "Leave this design": the confirm text and "Leave" show, and reset after 6 s; tapping "Leave" leaves and B lands on another design.
- [ ] "Manage people on Virvi" opens the design's page on the website.
- [ ] A removes B on the website while B is in the scene: B lands on another design within a poll and Virvi says "You’re no longer on that design." with no "Hi! I'm Virvi" before it; the line stays up for about 6 s (the next stage line doesn't replace it) and also shows in the panel. With no design left, B sees the line and then the new-design picker.
- [ ] Rename: the owner sees a small "Rename" beside the name button (which shows "▾" and still opens the switcher); a collaborator or viewer does not. "Rename" swaps the header for a box with the name, "Save" and "Cancel". Saving a new name updates the header and the switcher; "Cancel" and switching design leave the old name. An empty name says "Give the design a name." and over 120 characters says "Names can be up to 120 characters."; a server refusal shows in the red line under the box.
