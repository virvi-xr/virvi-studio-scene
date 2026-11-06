# Task 10 in-world checks

No preview was run (controller ruling R16). `npm test`, `npx tsc --noEmit` and `npx sdk-commands build` pass. Check these
in-world, as a guest and as a signed-in studio visitor, against a server with a few opted-in designs.

## The wall
- [ ] The wall loads at startup for guests and not-studio visitors too (no sign-in needed).
- [ ] With 3 or more entries the 3 panels show each entry's first frame; with 1 entry it hangs in the middle panel; with 2 they fill the left and middle panels.
- [ ] With more than 3 entries the set moves along by one every 8 s and every entry shows up in turn.
- [ ] Under each panel: the name, then "by <creator>" on the next line; long ones are cut at about 28 characters with "…".
- [ ] The middle panel slowly spins its entry's 12 frames (about 2 per second); the side panels stay on frame 1.
- [ ] No design on the wall: "Be the first on the wall!" on the middle panel, panels blank, no hover on them.
- [ ] After about 30 min the wall reads again and the images still load (signed URLs refreshed).
- [ ] With the server down at startup the panels stay blank and the wall is retried after about a minute; later failures keep the last entries.
- [ ] Toggling "Show it on the wall" (finalized design) re-reads the wall within a second or so; the design appears or leaves.

## Clicking an entry
- [ ] Hovering a filled panel says "Look closer"; empty panels give no hover.
- [ ] Clicking puts that entry's 12 frames on the hologram (spin by drag or arrows) with its name and creator under it.
- [ ] "See it on the Marketplace" shows only when the entry has a Marketplace link, and opens it (confirm dialog).
- [ ] "Back to your design" returns to the visitor's own design and view; so does picking a piece or a view.
- [ ] While an entry is on the hologram the visitor's own view, piece, clipping, Finalize, Download and wall buttons are hidden.
- [ ] If the visitor's design changes stage (a prompt starts, a render lands) the hologram goes back to their design.
- [ ] A guest can click an entry and spin it; "Back to your design" leaves the plane at its empty look.
