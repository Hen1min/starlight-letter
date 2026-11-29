import { chromium, firefox, webkit } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { site } from './browser-setup.mjs';

// The stream is local and contains real photographs, with camera-like changes of scale and position.
const photos = Object.fromEntries(
  await Promise.all(
    ['palm', 'fist', 'victory', 'thumb_up', 'pinch'].map(async (name) => [
      name,
      'data:image/jpeg;base64,' +
        (
          await readFile(
            name === 'pinch' ? 'tests/fixtures/ok-sign.jpg' : '.local/' + name + '.jpg',
          )
        ).toString('base64'),
    ]),
  ),
);
for (const engine of (process.env.BROWSER_ENGINES || 'chromium,firefox,webkit').split(',')) {
  const browserType = { chromium, firefox, webkit }[engine];
  const executablePath = {
    chromium: process.env.CHROME_BIN,
    firefox: process.env.FIREFOX_BIN,
    webkit: process.env.WEBKIT_BIN,
  }[engine];
  const browser = await browserType.launch({
    executablePath,
    headless: process.env.HEADED !== '1',
    ...(engine === 'chromium'
      ? { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] }
      : {}),
    ...(engine === 'firefox'
      ? { firefoxUserPrefs: { 'webgl.force-enabled': true, 'webgl.disabled': false } }
      : {}),
  });
  try {
    const iosChrome = process.env.IOS_CHROME === '1';
    const portrait = process.env.PORTRAIT === '1';
    const webcam = process.env.DESKTOP_WEBCAM === '1';
    const android = process.env.ANDROID_TABLET === '1';
    const p = await browser.newPage({
      locale: 'zh-CN',
      viewport: portrait ? { width: 390, height: 844 } : webcam || android ? { width: 960, height: 600 } : { width: 660, height: 500 },
      hasTouch: portrait || android,
      ...(portrait && engine !== 'firefox' ? { isMobile: true } : {}),
      ...(android ? { userAgent: 'Mozilla/5.0 (Linux; Android 14; Tablet) AppleWebKit/537.36 Chrome/145.0.0.0 Safari/537.36' } : {}),
      ...(iosChrome ? { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/150.0.0.0 Mobile/15E148 Safari/604.1' } : {}),
      reducedMotion: 'reduce',
    });
    if (iosChrome) {
      // A live MediaStream can paint new pixels without either video clock advancing.
      await p.addInitScript(() => {
        const currentTime = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
        Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', {
          ...currentTime,
          get() { return this.srcObject ? 0 : currentTime.get.call(this); },
        });
        HTMLVideoElement.prototype.requestVideoFrameCallback = () => 0;
        HTMLVideoElement.prototype.cancelVideoFrameCallback = () => {};
      });
    }
    if (process.env.FORCE_MAIN === '1')
      await p.addInitScript(() => {
        window.Worker = undefined;
      });
    const errors = [];
    p.on('pageerror', (e) => errors.push(String(e)));
    p.on('worker', (w) => console.log(engine, 'worker', w.url()));
    await p.goto(site);
    await p.waitForSelector('body[data-scene=TREE]');
    await p.locator('#guide').click();
    assert.ok(await p.getByText('点赞', { exact: true }).isVisible());
    await p.keyboard.press('Escape');
    const mode = await p.locator('#stage').getAttribute('data-renderer');
    console.log(engine, mode);
    p.on('console', (m) => {
      if (m.type() === 'warning' || m.type() === 'error')
        console.log(engine, m.text().slice(0, 220));
    });
    await p.evaluate(
      async ({ files, portrait, webcam }) => {
        const images = {};
        for (const [name, url] of Object.entries(files)) {
          const i = new Image();
          i.src = url;
          await i.decode();
          images[name] = i;
        }
        const solo = document.createElement('canvas');
        solo.width = 360;
        solo.height = 382;
        solo.getContext('2d').drawImage(images.palm, 360, 0, 360, 382, 0, 0, 360, 382);
        images.palm = solo;
        const canvas = document.createElement('canvas');
        canvas.width = webcam ? 960 : portrait ? 360 : 480;
        canvas.height = webcam ? 540 : portrait ? 480 : 360;
        const w = canvas.width,
          h = canvas.height;
        const ctx = canvas.getContext('2d');
        let pose = 'blank',
          spread = 0,
          coverage = 0.86,
          shift = 0;
        const boxes = {
          palm: [35, 20, 292, 353],
          fist: [125, 75, 255, 234],
          pinch: [20, 9, 211, 246],
          victory: [106, 51, 215, 292],
          thumb_up: [129, 102, 243, 285],
        };
        const draw = () => {
          ctx.fillStyle = '#53575b';
          ctx.fillRect(0, 0, w, h);
          if (pose === 'pair') {
            for (const sign of [-1, 1]) {
              ctx.save();
              ctx.translate(w / 2 + (sign * (78 + spread) * w) / 480, h * 0.27);
              ctx.scale((sign * w) / 480, w / 480);
              ctx.drawImage(solo, -69, 0, 138, 160);
              ctx.restore();
            }
          } else if (images[pose]) {
            const [l, t, r, b] = boxes[pose],
              height = (b - t) / coverage,
              width = (height * w) / h;
            ctx.drawImage(
              images[pose],
              (l + r - width) / 2,
              (t + b - height) / 2,
              width,
              height,
              shift,
              0,
              w,
              h,
            );
          }
        };
        const palmAspect = (292 - 35) / (353 - 20);
        window.feed = (name, delta = 0, size = 0.86, edge = false) => {
          pose = name;
          spread = delta;
          coverage = size;
          shift = edge ? (w - palmAspect * size * h) / 2 + 21 : 0;
          draw();
        };
        window.cameraRequests = [];
        Object.getPrototypeOf(navigator.mediaDevices).getUserMedia = async (constraints) => {
          draw();
          const stream = canvas.captureStream(webcam ? 8 : 16);
          window.testTrack = stream.getVideoTracks()[0];
          window.cameraRequests.push({ constraints, track: window.testTrack });
          clearInterval(window.frameTimer);
          window.frameTimer = setInterval(draw, webcam ? 125 : 60);
          return stream;
        };
      },
      { files: photos, portrait, webcam },
    );
    await p.evaluate(() => {
      window.syncProgress = [];
      const meter = document.querySelector('#sync-meter');
      new MutationObserver(() => window.syncProgress.push(Number(meter.getAttribute('aria-valuenow'))))
        .observe(meter, { attributes: true, attributeFilter: ['aria-valuenow'] });
    });
    await p.locator('#camera').click();
    await p.waitForFunction(
      () => ['READY', 'NO_HAND', 'TRACKING', 'ERROR', 'DENIED'].includes(document.body.dataset.camera),
      null,
      { timeout: 65000 },
    );
    if (iosChrome) {
      assert.deepEqual(await p.evaluate(() => window.cameraRequests[0].constraints), {
        audio: false, video: { facingMode: { ideal: 'user' } },
      });
      assert.ok(['READY', 'NO_HAND', 'TRACKING'].includes(await p.locator('body').getAttribute('data-camera')),
        await p.locator('#camera-note').textContent());
    }
    await p.waitForSelector('body[data-camera=NO_HAND]');
    assert.equal(await p.locator('#sync-value').textContent(), '100%');
    assert.deepEqual(await p.evaluate(() => [...new Set(window.syncProgress)]), [0, 35, 65, 90, 100]);
    await p.locator('#camera-sync').waitFor({state: 'hidden'});
    const waitGesture = async (name) => {
      try {
        await p.waitForFunction((n) => document.body.dataset.gesture === n, name, {
          timeout: 18000,
        });
      } catch (e) {
        console.error(
          engine,
          name,
          await p.locator('#camera-note').textContent(),
          await p.locator('body').getAttribute('data-gesture'),
        );
        throw e;
      }
    };
    if (webcam) {
      const constraints = await p.evaluate(() => window.cameraRequests[0].constraints.video);
      assert.deepEqual([constraints.width.ideal, constraints.height.ideal], [1280, 720]);
      await p.evaluate(() => {
        window.focusedBeforeOpen = 0;
        new MutationObserver(records => {
          if (document.body.dataset.gift === 'open' && records.some(r => r.oldValue === 'focused'))
            window.focusedBeforeOpen++;
        }).observe(document.body, {attributes: true, attributeFilter: ['data-gift'], attributeOldValue: true});
      });
      let previousNote;
      for (const [index, coverage] of [.38, .29].entries()) {
        await p.evaluate(size => window.feed('fist', 0, size), coverage);
        await waitGesture('fist');
        assert.equal(await p.locator('body').getAttribute('data-gift'), 'idle');
        if (index === 1) {
          await p.evaluate(size => window.feed('palm', 0, size), coverage);
          await p.waitForSelector('body[data-scene=SCATTER]');
        }
        await p.evaluate(size => window.feed('pinch', 0, size), coverage);
        await p.waitForSelector('body[data-gift=open]', { timeout: 18000 });
        assert.equal(await p.evaluate(() => window.focusedBeforeOpen), index + 1);
        assert.ok(await p.locator('#wish-slip').isVisible());
        const note = await p.locator('#wish-body').textContent();
        assert.ok(note.length > 10 && note !== previousNote);
        previousNote = note;
        await p.waitForTimeout(750);
        assert.equal(await p.locator('body').getAttribute('data-gift'), 'open');
        assert.equal(await p.locator('#wish-body').textContent(), note);
        await p.evaluate(size => window.feed('palm', 0, size), coverage);
        await p.waitForSelector('body[data-gift=idle]');
      }
      await p.locator('#camera').click();
      assert.equal(await p.evaluate(() => window.testTrack.readyState), 'ended');
      assert.deepEqual(errors, []);
      console.log(engine, '16:9 webcam at 8 fps: two distant pinches opened distinct wishes, fist and release OK');
      continue;
    }
    await p.evaluate(() => window.feed('palm', 0, 0.42));
    await waitGesture('palm');
    assert.doesNotMatch(await p.locator('#camera-note').textContent(), /近距/);
    await p.evaluate(async () => {
      for (let size = 0.46; size < 0.87; size += 0.04) {
        window.feed('palm', 0, size);
        await new Promise((r) => setTimeout(r, 85));
      }
      window.feed('palm');
    });
    await p.waitForFunction(() =>
      document.querySelector('#camera-note').textContent.includes('近距'),
    );
    let previousShape = 'SCATTER';
    let openedNote;
    for (const [name, gesture] of [
      ['palm', 'palm'],
      ['pinch', 'pinch'],
      ['palm', 'palm'],
      ['fist', 'fist'],
      ['pinch', 'pinch'],
      ['palm', 'palm'],
      ['fist', 'fist'],
      ['victory', 'victory'],
      ['thumb_up', 'thumb'],
    ]) {
      await p.evaluate((n) => window.feed(n), name);
      await waitGesture(gesture);
      assert.match(await p.locator('#camera-note').textContent(), /近距/);
      if (gesture === 'pinch') {
        assert.equal(await p.locator('body').getAttribute('data-scene'), 'FOCUS');
        await p.waitForSelector('body[data-gift=open]');
        openedNote = await p.locator('#wish-body').textContent();
        assert.ok(openedNote.length > 10);
        if (previousShape === 'TREE') {
          await p.evaluate(() => window.feed('blank'));
          await p.waitForSelector('body[data-camera=NO_HAND]');
          await p.waitForTimeout(550);
          assert.ok(await p.locator('#wish-slip').isVisible());
          await p.evaluate(() => window.feed('pinch'));
          await waitGesture('pinch');
          assert.equal(await p.locator('#wish-body').textContent(), openedNote);
          assert.ok(await p.locator('#wish-slip').isVisible());
          await p.evaluate(() => window.feed('fist'));
          await waitGesture('fist');
          assert.ok(await p.locator('#wish-slip').isVisible());
          await p.evaluate(() => window.feed('pinch'));
          await waitGesture('pinch');
          await p.waitForSelector('body[data-gift=idle]');
          await p.waitForTimeout(650);
          assert.equal(await p.locator('body').getAttribute('data-scene'), previousShape);
          openedNote = undefined;
        }
      }
      if (gesture === 'palm' && openedNote) {
        await p.waitForSelector('body[data-gift=idle]');
        await p.waitForTimeout(550);
        assert.ok(await p.locator('#wish-slip').isHidden());
        assert.equal(await p.locator('body').getAttribute('data-scene'), previousShape);
        openedNote = undefined;
        continue;
      }
      if (gesture === 'palm' || gesture === 'fist') {
        previousShape = gesture === 'palm' ? 'SCATTER' : 'TREE';
        assert.equal(await p.locator('body').getAttribute('data-scene'), previousShape);
      }
      if (gesture === 'victory') {
        assert.equal(await p.locator('#snow').getAttribute('aria-pressed'), 'false');
        await p.waitForTimeout(850);
        assert.equal(await p.locator('#snow').getAttribute('aria-pressed'), 'false');
      }
      if (gesture === 'thumb') assert.match(await p.locator('#toast').textContent(), /重置/);
    }
    // Near the right edge the little fingertip is outside the source frame.
    await p.evaluate(() => window.feed('palm', 0, 0.86, true));
    await waitGesture('palm');
    assert.equal(await p.locator('body').getAttribute('data-scene'), 'SCATTER');
    await p.evaluate(() => window.feed('blank'));
    await p.waitForFunction(() => document.body.dataset.camera === 'NO_HAND');
    assert.equal(await p.locator('body').getAttribute('data-scene'), 'SCATTER');
    await p.keyboard.press('+');
    await p.evaluate(() => window.feed('pair'));
    await waitGesture('zoom');
    const keyboardZoom = Number(
      (await p.locator('#camera-note').textContent()).match(/(\d+)%/)?.[1],
    );
    assert.ok(keyboardZoom >= 105 && keyboardZoom <= 111, 'keyboard zoom before two-hand tracking');
    await p.keyboard.press('-');
    await p.evaluate(() => window.feed('pair', 42));
    await p.waitForFunction(
      () => Number(document.querySelector('#camera-note').textContent.match(/(\d+)%/)?.[1]) > 115,
      null,
      { timeout: 13000 },
    );
    const zoomed = await p.locator('#camera-note').textContent();
    await p.evaluate(() => window.feed('pair', -12));
    await p.waitForFunction(
      () => Number(document.querySelector('#camera-note').textContent.match(/(\d+)%/)?.[1]) < 100,
      null,
      { timeout: 13000 },
    );
    await p.locator('#camera').click();
    assert.equal(await p.evaluate(() => window.testTrack.readyState), 'ended');
    assert.ok(await p.evaluate(() => window.cameraRequests.every(({ track }) => track.readyState === 'ended')));
    await p.evaluate(() => clearInterval(window.frameTimer));
    for (const key of ['ArrowLeft', 'ArrowUp', 'r', 'h']) await p.keyboard.press(key);
    assert.equal(await p.locator('#restore').isVisible(), true);
    await p.keyboard.press('h');
    assert.equal(await p.locator('#restore').isVisible(), false);
    assert.deepEqual(errors, []);
    console.log(
      engine,
      mode,
      portrait ? 'portrait' : 'landscape',
      'near palm/pinch/fist/V/thumb, two-hand zoom, release, keyboard OK',
      zoomed,
    );
  } finally {
    await browser.close();
  }
}
