# Aurora Noël

[简体中文](README.md) · English

A full-screen interactive Christmas tree for the web. Switch between a tree and a cloud of stars, or enable the camera to control the scene with one or both hands. The site serves its own fonts, hand model, WebAssembly and music. [Open Aurora Noël](https://christmas.ichingfate.com/)

## Run and build

Version **1.0.0** uses Node.js 22.13 or a newer 22.x release. From the repository root, run:

```bash
cd Aurora-Noel
npm ci
npm run dev
```

Open the local URL in the terminal. Camera access works on localhost or HTTPS. The site requests video permission and loads the model when you select **开启手势控制** (Enable gestures).

```bash
npm run check
npm test
npm run build
npm run preview
```

The preview defaults to port 4173. The complete site is in `dist/`. A production host needs only an HTTPS static file server.

## Controls

| Input | Result |
| --- | --- |
| Open palm / fist | Scatter the stars / form the tree |
| Move your palm | Move your palm sideways to orbit, or up and down to tilt the view. Move out of the camera view and re-enter at a new starting point to continue in the same direction |
| Pinch with two, three or five fingertips | Aim at a present or bauble and hold for about 0.28 seconds on desktop or 0.32 seconds on mobile after selection to unwrap a wish. Open your palm, release and pinch again, or tap **收下这张签** (Keep this wish) to return |
| V sign / thumbs up | Toggle snow / reset the view. Hold for about half a second. Each hold triggers once |
| Open both palms | Spread them apart to zoom in or bring them together to zoom out |
| Drag / wheel / touch pinch | Drag sideways to orbit through 360° across repeated strokes. Drag vertically to tilt up or down by about 20° from level. Scroll or pinch to zoom |
| Click or tap an ornament | Focus it, then tap again or use the open button to read its wish |
| Left and right arrows / up and down arrows / plus and minus | Rotate 15° per horizontal keypress / tilt / zoom |
| Space, R, H, F, Esc | Change shape, reset, hide controls, enter fullscreen, leave focus or fullscreen |
| Speaker in the top-right corner | Mute or resume the soundtrack where it stopped |

The side controls toggle snow, automatic rotation, fullscreen and the interface. Hiding the controls in landscape gently centres the tree. Portrait keeps its original framing. The countdown follows the browser's time zone, shows a greeting on December 25 and rolls over the next day.

**Music.** The app tries to start “圣诞歌 T2” after the first rendered frame. Browsers that block autoplay start the track on the first tap or keystroke. The mute preference survives a refresh. Both web encodings come from the 48 kHz stereo WAV and rise from 30% to 100% gain over the opening five seconds of each loop. The player streams Opus with an MP3 fallback through HTTP Range requests.

**Wishes.** The source contains 500 entries, including one duplicate. The game shuffles the 499 distinct wishes and draws each once per round. Consecutive rounds also avoid an immediate repeat. Local storage remembers your progress across reloads. [Wish collection](code_artifact.md)

## Source guide

| Path | Contents |
| --- | --- |
| [src/main.ts](src/main.ts) | Scene, camera, gesture events and UI entry point |
| [src/scene/](src/scene/) | Tree, ornaments, aurora and snow. Motion, adaptive resolution and the Canvas 2D fallback live here |
| [src/gestures/](src/gestures/) | Camera scheduling, hand classification and gesture-to-action mapping |
| [public/models/hand_landmarker.task](public/models/hand_landmarker.task) | Self-hosted hand model, loaded on demand |
| [public/hand-worker.js](public/hand-worker.js) · [public/wasm/](public/wasm/) | Inference worker and browser runtime |
| [src/ui/](src/ui/) · [code_artifact.md](code_artifact.md) | Interface, input, countdown, audio and wish draws |
| [src/media/](src/media/) · [BGM/](BGM/) | Web audio and gold tree icon / original WAV and MP3 for archival and re-encoding |
| [tests/](tests/) · [verification guide](docs/verification.en.md) | Unit and browser tests, physical-device checks and measurements |
| [PRD.md](PRD.md) · [visual reference](assets/aurora-noel-visual-reference.png) | Original Chinese product brief and reference image |

### Rendering and motion

The loading wordmark stays on screen while the scene fonts, reflection atlas, foliage, ornament materials and postprocessing are prepared. The first scene frame appears fully opaque at the device's rendering resolution. A **1.8-second live entrance** then sweeps light around the base, winds gold and ice-blue filaments up the branches and lights the crown. Background tabs pause the timeline and resume from the same point when shown. Reduced motion displays the complete tree immediately.

The scene generates its needles, frost, light ribbons, ornaments and snow in code. The high detail tier draws 36,000 tree particles, 18,000 ribbon and ground particles, and 880 lights alongside the needles. Fine snow falls behind the branches, with drifting midground flakes and a few larger ones close to the viewer. The count scales with viewport area and rendering quality, up to 1,600 flakes. Snow is enabled initially. In portrait, the aurora runs above the crown. The renderer reuses the mountain texture and updates the sky separately from the foreground.

Resolution depends on the viewport and pixel budget. High-quality mobile rendering allows up to 6.4 million pixels and a 3.5 pixel ratio. Small phones can use 1.1× supersampling. Bloom runs at a lower resolution. Sustained slow frames reduce secondary particles, bloom and resolution, with recovery in steps. Touch devices reserve GPU time for camera inference. A high-DPI Canvas 2D scene provides the same controls when WebGL2 is unavailable.

Dragging takes over from automatic rotation. A quick flick coasts to a gradual stop. A slow adjustment or a pause before lifting leaves very little glide. Camera sweeps ease the last part of the rotation into the angle set by the hand. Branches scatter in sequence and can reverse mid-transition. Presents approach in an arc. The system's reduced-motion preference turns off initial automatic rotation and environmental drift and shortens transitions.

### Camera and hand tracking

Selecting the gesture control button opens a centered progress panel. It follows camera permission, engine loading, model readiness and the first processed frame. An empty camera view also completes startup. The panel closes automatically at 100%, and its close button can cancel startup.

Desktop webcams request 720p and use a dedicated pinch check. A visible thumb and index finger can make contact in the image even with some depth-estimation error, provided the index reaches beyond its knuckle. The first selected ornament stays locked while the hand holds. Brief gaps pause the hold timer. iPad desktop browsing and Android tablets with a mouse use the mobile profile.

On iPhone and iPad, the tracker requests the native front-camera format and samples decoded frames on the display clock. It starts with the full frame and runs CPU inference on the main thread at up to 15 samples per second. Returning to the tab reattaches the same camera stream. Other supported devices prefer worker inference. Both paths process one frame at a time and track up to two hands. It preserves the camera aspect ratio and pads large or near-edge hands before mapping the 21 landmarks back to the frame. Classification uses palm width and elapsed frame time. Palm movement passes through a jitter filter and a critically damped spring. With automatic rotation on, stars drift after an open-palm gesture.

Open-palm and fist poses need about 250 ms of stability, a pinch about 80 ms on desktop or 90 ms on mobile, and a V sign or thumbs up about 470 ms. Three visible extended fingers can establish an open palm. Three-finger pinches use fingertip distances and extension to distinguish a pinch from a fist. A two-finger pinch requires a visible thumb and index finger. Android touch tablets try worker GPU inference, then CPU inference, and finally a rate-limited main-thread fallback. Close-range tracking depends on the lens's focus distance and field of view.

Frames and inference stay on the device. The page suspends capture in the background and releases camera tracks when tracking is turned off. Pointer, keyboard and touch controls remain available throughout.

## Assets, licenses and verification

Installation copies the pinned MediaPipe runtime into `public/wasm/`. The bundled Google Hand Landmarker float16 v1 model has SHA-256 `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`. [Official model](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) · [Google's web integration guide](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js)

Original code and technical documentation use MIT. CC BY 4.0 covers the specified wishes and artwork to the extent 65kun can license them. “圣诞歌 T2” (Christmas Song T2) was created by 65kun using Suno. The original recording and the web audio are licensed under CC BY 4.0. Three.js uses MIT, MediaPipe and the model use Apache 2.0, and the fonts use SIL OFL 1.1. Camera tests also use four MediaPipe test photographs fetched on demand and one credited pinch photograph. [Project licenses and attribution example](../README.md) · [Bundled notices](public/licenses/NOTICE.txt) · [Test photo credit](tests/fixtures/README.md)

Run `npm test` for the unit suite. Against a running production preview, use `npm run test:browser`, `test:music`, `test:camera` and `test:compat` as npm scripts. [Browser setup, device checks and results](docs/verification.en.md)

## Deployment

Publish all of `dist/` over HTTPS. Preserve its directory structure, including `licenses/`. Serve JavaScript and WebAssembly with their correct MIME types and enable HTTP Range for audio. Content-hashed assets support long-lived caching. Revalidate the HTML entry point, worker, model and WASM.
