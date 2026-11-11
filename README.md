# Virvi Design Studio (Decentraland scene)

A standalone Decentraland SDK7 scene (`@dcl/sdk` 7.30.1, one parcel). Each visitor gets their own Virvi mascot and a chat panel; Virvi designs
wearables, emotes and buildings through Virvi's server (virvi.io). Only server-made preview renders reach the scene (a hologram plane whose
views spin 24–36 frames; the wall's entries spin 12), plus a "Made with Virvi Design Studio" wall of fame. No model files are ever loaded from the server.

## Working together

Several players can work on the same design. Everyone on a design sees it, and each message shows who sent it. In the chat panel's
People view, the owner can invite a nearby player by wallet, as a collaborator or as a viewer. The invite waits at the top of the
invitee's panel, where they can accept or decline it. If the invitee has already signed into the studio, the invite reaches them at
once, and their panel shows it within a minute. Otherwise it waits until they sign in. Collaborators can send prompts and leave a
design from the panel. Viewers can see the design and download it, but they cannot send prompts, finalize, request renders or
put it on the wall.

Managing people stays on the website: role changes, removing people, inviting by email, and cancelling or resending invites. The
People view links there. Notifications also stay on the website, behind the bell.

## Commands (Node 22: `source ~/.nvm/nvm.sh && nvm use 22`)

- `npm test` runs the unit tests (including the character contract and the budget check).
- `npx tsc --noEmit` type-checks.
- `npm run build` builds `bin/index.js`.
- `npm run budget` prints triangles, materials, textures and file sizes against the budget (run it after a build; exits 1 over 15 MB).
- `npm start` runs the local preview.
- `tools/virvi.py` builds Virvi from the owner's character sheet (`models/virvi.glb`, `models/virvi-tablet.glb`). Paint the faces
  first, then build: `python3 tools/virvi_faces.py` (needs Pillow), then
  `"/Applications/Blender 4.4.app/Contents/MacOS/Blender" -b -P tools/virvi.py -- --preview <dir>` (`--preview` also renders
  front, three-quarter, side and back views). `tools/standin.py` is the old capsule placeholder, kept for reference.

## The studio building

`models/virvi-studio.glb` is the owner's asset pack (`tools/studio/`, with its own README and source script), made ready for
the scene by `tools/studio.py`:

    "/Applications/Blender 4.4.app/Contents/MacOS/Blender" -b -P tools/studio.py [-- --preview <dir>]

It uses the pack's version 3 (doors standing open inward), makes the door hardware plain boxes to save triangles, puts the
real Virvi branding on both signs (`tools/studio_sign.py` paints `tools/studio/virvi_sign.png` from the website's wordmark,
with Inter for "DESIGN STUDIO": white outside on the dark fascia, navy inside), sets the floor on the ground, turns the doorway towards the spawn, folds the
pack's 18 materials into 4 (two small palette textures, the glass, the sign) and adds invisible `*_collider` boxes for the walls,
the open door leaves and the furniture, so you can walk in through the doorway but not through the glass. The scene places it unrotated at (8, 0, 8);
`src/scene/positions.ts` has where everything else sits in it (Virvi by the entrance, the hologram over the lounge table, the wall
of fame on the 4 gallery panels). To change the building, update the pack (its `build_virvi_studio.py` rebuilds it in Blender from `source/`), copy the
furnished GLB into `tools/studio/`, then rerun `tools/studio.py`; if a piece moves, update its collider in `COLLIDERS` there.
`test/studio-model.test.ts` checks the result, and `tools/layout-mockup.py` renders `docs/layout/*.png` with everything in place
(run `npm run layout:json` first after changing positions).

## The character contract

`models/virvi.glb` is about 0.76 m tall, origin at the feet, facing +Z. It carries these animations:

- Body: `idle`, `walk`, `run`, `wave`, `point`, `jump`, `sit`, `float`, `use_tech`, `sleep`, `think`, `sad`.
- Face: 12 quads named `face_<expression>`, children of the `head` bone, sharing one texture `models/virvi-faces.png` (a 4x3 atlas). The
  expressions are happy, excited, curious, wink, laughing, surprised, determined, thinking, silly, proud, sad, sleepy; each has a
  `face_<expression>` animation that scales its quad to 1 and the other 11 to 0, played on its own layer next to a body clip.
- Bones: `root`, `hips`, `spine`, `chest`, `neck`, `head`, `ear.L/R`, `upper_arm.L/R`, `forearm.L/R`, `hand.L/R`, `thigh.L/R`, `shin.L/R`,
  `foot.L/R`, `tail.1`, `tail.2`.
- The floating screen of `use_tech` is a separate prop, `models/virvi-tablet.glb`.

`test/standin.test.ts` checks all of this.

## Limits

Budget for the one parcel: about 10,000 triangles, 200 entities, 20 materials and 10 textures (soft), 15 MB shipped (hard), about 20 m high.
`npm run budget` checks the triangles, materials, textures and size of everything `sdk-commands deploy` would upload (it honours `.dclignore`);
it cannot count entities, so keep an eye on that one by hand.

## Settings

- `scene.json` `virvi.apiUrl` (default `https://virvi.io`) is the API base. For local development point it at a local vlm-v2 server,
  `http://localhost:3001`, and **never commit that change**. The studio only opens for you in local preview if you also run Virvi's server on
  your computer; otherwise Virvi says the studio opens in Genesis City.
- Server setting `STUDIO_SCENE_PARCEL` (see step 3 below) must equal `scene.json` `scene.base` exactly, written as `"x,y"`.
  Otherwise Virvi answers "My studio opens in Genesis City". The studio sign-in only works in official Genesis City realms, not in Worlds.
- Frames are requested as PNG (`FRAME_FORMAT` in `src/studio/frames.ts`). If you confirm in the desktop explorer that WebP shows, switch it to
  `'webp'` to save the server some work (see the spike result below).
- MANA payments in the checkout stay off until the server's `STUDIO_MANA_RECIPIENT` is set. Card payments work regardless.

## Deploying to Genesis City

Use Node 22 (`source ~/.nvm/nvm.sh && nvm use 22`).

1. `npm install` (once, and after pulling changes).
2. **`scene.json` still holds the placeholder parcel `0,0`. Change it before deploying**, in both places: `scene.parcels` (an array of
   `"x,y"` strings, for example `["12,-34"]`) and `scene.base` (a single `"x,y"` string, one of those parcels). Check that
   `virvi.apiUrl` is `https://virvi.io`.
3. Set `STUDIO_SCENE_PARCEL` on the Virvi server to the same `"x,y"` as `base`: in the Railway dashboard open the Virvi server service,
   then Variables, and add or edit it; or run `railway variables --set STUDIO_SCENE_PARCEL=x,y` from the vlm-v2 folder. **The server needs a
   redeploy for the new value to take effect** (Railway usually offers one when you save a variable).
4. `npm run build`, then `npm run budget` (must stay under 15 MB; warnings over 10,000 triangles, 20 materials or 10 textures).
5. `npx sdk-commands deploy`, signing with the land owner's (or an authorized operator's) wallet.
6. Visit the scene, sign in, and check that Virvi greets you with a design prompt, not "My studio opens in Genesis City".

Before going live, walk through the in-world checklist in [`docs/checks/in-world.md`](docs/checks/in-world.md). These checks could not be
run in a browser preview.

## Changing Virvi

Edit `tools/virvi_faces.py` (the 12 expressions) or `tools/virvi.py` (shapes, colours, animations), rebuild as above, run
`npm test` (it checks the character contract and a 5,000-triangle cap), then `npm run build` and `npm run budget`.

Body clips (`tools/virvi.py`, `body_actions`): idle, walk, run, wave, point, jump, sit, float, use_tech, sleep, think and sad.
Poses are written in Virvi's body axes (the comment above `body_actions` says which way each sign turns) and sampled once
per frame, so loops stay seamless. Wave and jump play once and the scene settles into idle; the rest loop. While presenting,
the scene turns Virvi so the design is 60° to its right, which is the way the point clip points.

To check the motion without exporting, render a contact sheet of every clip (or a few with `--clips`):

    "/Applications/Blender 4.4.app/Contents/MacOS/Blender" -b -P tools/virvi.py -- --no-export --anim /tmp/virvi-anim [--clips wave,point]

It writes 4 frames per clip as `<clip>_<n>.png`, with the face the scene shows during that clip.

## Spike result

FRAME_FORMAT=png

The spike could NOT be observed, so this is a conservative default, not a measurement. The spike scene (A: webp and B: png frame
on extension-less URLs, C and D: 36 frames flipped at 12 fps by swapping `Material.Texture.Common({ src })`) built and ran under
`sdk-commands start`, and the frame server answered correctly with image/webp, image/png and CORS `*`. But the web preview
(decentraland.org/play with `realm=http://localhost:8123`, in Brave) answered "World not found ... isn't reachable" on three
tries (localhost, 127.0.0.1, localhost again), most likely the browser blocking a public page from reaching localhost.
PNG is the safe choice, so the server needs to offer PNG frames (`?fmt=png`). If WebP turns out to work, switch FRAME_FORMAT to webp; the server's `?fmt=png` option is then unused.

To re-run the check: serve a few WebP and PNG frames at extension-less URLs with CORS `*`, put them on planes and flip a 36-frame set at 12 fps by swapping `Material.Texture.Common({ src })`, then open the preview in the desktop Explorer with `npx sdk-commands start --explorer-alpha` (a public browser page may not be able to reach localhost). Note which formats show and whether the flip stutters after one loop.
