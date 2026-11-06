# Virvi Design Studio (Decentraland scene)

Standalone SDK7 scene: each visitor chats with their own Virvi mascot, which designs things through Virvi's server.

- `npm test` runs the unit tests (Node 22).
- `npm start` runs the local preview.
- `tools/standin.py` regenerates the stand-in Virvi (`models/virvi.glb`, `models/virvi-faces.png`, `models/virvi-tablet.glb`):
  `"/Applications/Blender 4.4.app/Contents/MacOS/Blender" -b -P tools/standin.py`. The parcel in `scene.json` is a placeholder.

## Spike result

FRAME_FORMAT=png

The spike could NOT be observed, so this is a conservative default, not a measurement. The spike scene (A: webp and B: png frame
on extension-less URLs, C and D: 36 frames flipped at 12 fps by swapping `Material.Texture.Common({ src })`) built and ran under
`sdk-commands start`, and the frame server answered correctly with image/webp, image/png and CORS `*`. But the web preview
(decentraland.org/play with `realm=http://localhost:8123`, in Brave) answered "World not found ... isn't reachable" on three
tries (localhost, 127.0.0.1, localhost again), most likely the browser blocking a public page from reaching localhost.
PNG is the safe choice, so the server needs to offer PNG frames (`?fmt=png`). If WebP turns out to work, switch FRAME_FORMAT to webp; the server's `?fmt=png` option is then unused.

To re-run the check: serve a few WebP and PNG frames at extension-less URLs with CORS `*`, put them on planes and flip a 36-frame set at 12 fps by swapping `Material.Texture.Common({ src })`, then open the preview in the desktop Explorer with `npx sdk-commands start --explorer-alpha` (a public browser page may not be able to reach localhost). Note which formats show and whether the flip stutters after one loop.
