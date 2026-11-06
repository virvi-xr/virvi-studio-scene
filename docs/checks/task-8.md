# Task 8 in-world checks

The localhost preview is blocked in the browser, so these were not checked by the engineer. `npx sdk-commands build`
and `npm test` pass. Check these in-world, signed in with a wallet, on a parcel where the studio is on.

## Virvi
- [ ] On arrival Virvi waves with a happy face and says "Hi! I'm Virvi. Tell me what you'd like to make." over its head; the line goes after about 6 s.
- [ ] Exactly one body animation and one face play at a time (no blended poses, no two faces showing).
- [ ] Moods change with the design: thinking face while the agent thinks, the tablet in hand with a determined face while it builds, dozing off after 3 min of building, a sad face on a failure.
- [ ] The tablet is only visible during `use_tech`, and sits roughly in Virvi's hands (it is a separate entity, not bound to the hand bone).
- [ ] When a new revision is ready Virvi runs (about 1 s) to 1.2 m in front of you, turns to the hologram and points with a proud face; it walks back to its spot when you send the next prompt.
- [ ] The speech text is readable from about 3 m, and its size and wrapping look right.

## Panel
- [ ] Clicking Virvi ("Talk to Virvi") opens the panel; so does walking within 3 m of it (only when you walk up, not every second). Spawn is 2.5 m from Virvi, so expect it to open on arrival.
- [ ] The header reads "Virvi Design Studio", with × to close.
- [ ] With no design, "What do you want to make?" shows Wearable / Emote / Building or furniture; picking one creates the design and opens it.
- [ ] The design name button opens the switcher (open designs, newest first); picking one switches the panel and the hologram. "New design" opens the kind picker.
- [ ] An empty conversation shows "Tell Virvi what you'd like to make."; Earlier / Later page through longer ones; agent Markdown shows as plain text, long messages end in "…".
- [ ] Typing a prompt and pressing Send (or Enter) sends it; Send is disabled while the agent works; the prompt clears; "<n> prompts left today" goes down by one.
- [ ] A proposal shows its slots as tick-boxes with the recommended ones ticked; the next prompt sends the ticked ones.
- [ ] A refusal shows in red under the input (for example a busy design).
- [ ] After a failed prompt the right button shows: Try again / Keep going / Fix it.
- [ ] The panel's size and font sizes look right on a normal screen (virtual 1920 × 1080).

## Hologram
- [ ] The frames show on the plane the right way up and not mirrored (the plane's UVs are set explicitly).
- [ ] `<` and `>` step one frame; holding one flips at about 12 frames a second; releasing stops.
- [ ] Dragging across the plane spins it, about one frame per 20 px (with the pointer locked, turning the camera does the same).
- [ ] View tabs beside the plane: a wearable shows Inspect, On avatar, Idle … Jump; an emote design On avatar and Your emote; a building Inspect and Walk through it; furniture Inspect and Scale. Piece tabs above the plane show when the design has more than one piece.
- [ ] Picking a view that isn't rendered shows "Rendering…" under the plane until the frames arrive.
- [ ] On an emote view with every piece worn (more than one piece, or an emote design) "Looks fine" and "I see clipping" show; "I see clipping" before the emote has been seen says "Play that emote first, then report what you see."; the third report says the clipping-fix limit line.
- [ ] "Walk through it" opens `<website>/studio/<design id>` in the browser.
- [ ] While building, the plane shows the last frame dimmed with the progress lines under it.
- [ ] Spinning stays smooth after the first turn (six small planes behind the hologram load the next frames ahead).
- [ ] Another visitor in the scene sees their own Virvi and hologram, not yours.
