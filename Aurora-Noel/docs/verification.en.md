# Aurora Noël web verification

[简体中文](verification.md) · English

Run these commands from the application directory. [Build and preview instructions](../README.en.md#run-and-build)

## Release baseline

On November 26, 2026, a clean build of the v1.0.0 release produced 28 files. The filenames and SHA-256 hashes matched the release manifest. Both production and preview returned HTTP 200 with byte-identical entry pages.

All 18 unit tests passed. Chromium received a video of real hand photographs through its camera interface and exercised scatter, pinch, open, return, fist and camera release. Music tests covered mute, resume, looping and MP3 fallback. Browser tests covered 30 shape changes, four touch viewports and Canvas 2D fallback.

## Browser regression tests

Build and run `npm run preview` first. In a second terminal:

```bash
npx playwright-core install chromium firefox webkit
npm run test:browser
npm run test:music
npm run test:camera
npm run test:compat
```

Use `CHROME_BIN`, `FIREFOX_BIN` or `WEBKIT_BIN` for an existing browser executable. On headless Linux with software rendering, use `xvfb-run -a env HEADED=1 LIBGL_ALWAYS_SOFTWARE=1 npm run test:compat`.

Camera tests require Bash, curl, sha256sum and FFmpeg. The fixture script assembles real hand photos into a video. Chromium passes the video through getUserMedia, the WASM model, the gesture classifier and the scene. Tests check media tracks and network requests on shutdown. Set `TEST_URL` to verify your own HTTPS deployment.

Cross-engine tests use local video tracks to exercise close and off-centre gestures, V signs, thumbs up, two-hand zoom and camera shutdown. Set `BROWSER_ENGINES` to choose engines, `PORTRAIT=1` for a portrait touch viewport and camera frame, or `FORCE_MAIN=1` to check main-thread fallback. Viewport screenshots go in `output/playwright/`.

The browser suite also checks WebGL buffer counts after 30 transitions, ornament focus, keyboard control, fullscreen, two-finger touch, denied or missing cameras, cancelling a pending request, four viewports and loss of WebGL support.

### Desktop pinch and landscape tablet

Run `DESKTOP_WEBCAM=1 BROWSER_ENGINES=chromium npm run test:compat` for a 16:9, 8 fps input with the hand covering 38% and 29% of the frame height. The test starts a pinch in both tree and scatter mode, checks selection before the wish opens, holds without opening twice, releases with an open palm and checks that a fist never selects a gift. Run `ANDROID_TABLET=1 BROWSER_ENGINES=chromium npm run test:compat` for the Android landscape tablet path.

### iOS Chrome frame regression

Against the preview, run `IOS_CHROME=1 PORTRAIT=1 BROWSER_ENGINES=webkit npm run test:compat`. This profile uses an iPhone Chrome user agent, freezes the camera playback clock and withholds video-frame callbacks. A blank frame is followed by real hand photographs. The actual model must recognize gestures, open a wish, zoom with two hands and release the tracks on shutdown. The physical lens is covered by the separate device checklist.

## Physical camera checklist

1. Open the site over HTTPS, select **开启手势控制**, allow the camera, and put your whole hand in view under good light. Check the tracking status.
2. Hold an open palm for about half a second to scatter the stars. Make a fist and check that they form the tree.
3. Move your palm and check mirrored movement. Pinch a present with your thumb and index finger or with three fingertips. A brief pinch focuses the present. A held pinch opens it. Release and open your hand to put away the slip and return to the previous shape. Repeat with the other hand.
4. Move closer and check the near-range indicator. Try moving your little finger out of view, then back. The lens should still be able to focus on your fingers.
5. Hold a V sign for one second and verify that snow toggles once. Give a thumbs up to reset. Spread and close two open palms to zoom.
6. Move your hands out of frame. The current shape should persist. Turn gestures off, check the camera indicator, then enable tracking again.
7. Deny or disconnect the camera and try dragging, zooming, selecting a present and changing shape. A persistent permission denial can be reset in the browser's site settings.

## Historical results

- A clean install, TypeScript checks, unit tests and a production build passed. On HTTPS, Chromium tracked scatter → focus → scatter → tree from real hand photographs. It requested one video stream, released its tracks and fetched runtime assets from the same origin.
- Active WebGL buffer count was stable across 30 tree/cloud transitions. Camera denial, absent devices, cancellation during setup and interactive 2D fallback passed.
- Chromium covered 390×844, 844×390, 768×1024 and 1440×900 viewports. Linux WebKit rendered the scene, handled touch and opened the guide. A 390×844 mobile viewport at device pixel ratio 3 initially drew 1287×2785 pixels. A 1280×780 desktop viewport at ratio 1 drew 1792×1092. Physical iPhones, desktop webcams and low-light capture were not individually verified.
- Linux Chromium, Firefox and WebKit handled the same hand-photo stream. An open palm occupying about 42% to 86% of frame height remained usable. Near-range pinch, fist, V and thumbs up triggered, including open palm with the little finger out of frame. Two-hand zoom worked. Chromium and WebKit also passed portrait capture, and WebKit passed the main-thread fallback.
- An OPPO Pad 3 Pro running Android 16 and Chrome 158 was tested with GPU inference and opening presents. In an eight-move photo-stream test, median time to submit 90% of the target rotation fell from roughly 453 ms to 210 ms. This measures application response and excludes lens exposure and display scanout. Front-camera samples were used to distinguish three-finger pinches from relaxed fists.
- In a later portrait quality pass on the same tablet, the default canvas grew from 1620×2036 to 2121×2664 and tree particle count from 20,160 to 36,000. With camera tracking enabled, the eight-move test finished at 1871×2351 and median response improved from 327 ms to 266 ms against that pass's baseline. The tablet also exercised default snowfall, reload behaviour and opening a wish.
