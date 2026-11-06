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
PNG is the safe choice, so Task 4b (`?fmt=png`) should run. Re-run the spike in the desktop Explorer to confirm WebP and to judge stutter after one loop.
