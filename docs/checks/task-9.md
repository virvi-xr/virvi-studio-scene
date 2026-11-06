# Task 9 in-world checks

No preview was run (controller ruling R16). `npm test`, `npx tsc --noEmit` and `npx sdk-commands build` pass. Check these
in-world, signed in with a wallet, against a server with test payments.

## Finalize
- [ ] With a revision and no prompt running, "Finalize $X.YY" shows to the left of the hologram (below "I see clipping"); it is hidden while a prompt runs, with no revision, or when the quote is blocked or free with nothing covering it.
- [ ] A design that is covered by credit or a gift shows "Finalize Free with your credit".
- [ ] The price updates after a new revision, not on every poll.
- [ ] Clicking it opens the website checkout in the browser (confirm dialog from the explorer); a double click opens one link.
- [ ] If the link can't be made, Virvi says "I couldn't make your checkout link. Try again in a moment."
- [ ] After paying, within about 5 s of the package being ready Virvi jumps with a laughing face and says "It's yours! Download it on Virvi."; polling returns to 30 s.
- [ ] Walking away from an unpaid checkout: polling drops back to 30 s after 15 min.

## After finalizing
- [ ] "Download on Virvi" opens `<website>/studio/<id>`.
- [ ] "Show it on the wall" shows only once finalized, with ": on" when shown; clicking flips it and the wall of fame follows.
- [ ] A design the owner hid shows "Hidden by Virvi" (greyed, no toggle).
- [ ] A 409 shows "Finalize this design to show it on the wall." over Virvi's head.

## Top up
- [ ] When out of prompts, the panel's "Top up" button opens the website top-up checkout; a failure gives Virvi's checkout-link line.

## Top-up landing (round 1)
- [ ] After paying a top-up, the panel's prompt count rises within about 5 s of the payment landing, without reopening the panel; polling returns to 30 s after.
- [ ] Double-clicking Top up opens one link only.
- [ ] Switching to another design while a design checkout is open stops the 5 s polling.
