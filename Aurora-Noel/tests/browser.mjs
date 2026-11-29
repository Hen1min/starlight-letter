import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { browser, site, origin } from './browser-setup.mjs';
const b = await browser();
try {
  const page = await b.newPage({ locale: 'zh-CN', viewport: { width: 1000, height: 660 }, reducedMotion: 'reduce' });
  const errors = [],
    requests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('request', (r) => requests.push(r.url()));
  await page.addInitScript(() => {
    window.mediaCalls = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      window.mediaCalls++;
      throw new DOMException('test denial', 'NotAllowedError');
    };
    window.gpuBuffers = 0;
    for (const [key, delta] of [
      ['createBuffer', 1],
      ['deleteBuffer', -1],
    ]) {
      const fn = WebGL2RenderingContext.prototype[key];
      WebGL2RenderingContext.prototype[key] = function (...args) {
        const result = fn.apply(this, args);
        window.gpuBuffers += delta;
        return result;
      };
    }
  });
  let startScene;
  const ready = new Promise(resolve => { startScene = resolve; });
  await page.route('**/assets/index-*.js', async route => {
    await ready;
    await route.continue();
  }, { times: 1 });
  await page.goto(site, {waitUntil: 'commit'});
  await page.locator('#boot .brand-name').waitFor();
  assert.equal(await page.locator('#boot .brand-name').textContent(), 'Aurora Noël');
  assert.equal(await page.evaluate(async () =>
    (await document.fonts.load('500 22px "Cormorant Garamond"', 'Aurora Noël')).length), 1);
  startScene();
  await page.waitForSelector('body[data-scene=TREE]');
  assert.equal(await page.locator('#snow').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#stage').getAttribute('data-renderer'), 'webgl');
  assert.equal(await page.title(), 'Aurora Noël');
  assert.equal(await page.locator('.wordmark').textContent(), 'Aurora Noël');
  assert.equal(await page.locator('.wordmark em').textContent(), 'Noël');
  const logoStyle = await page.locator('.wordmark em').evaluate(el => {
    const s = getComputedStyle(el);
    return [s.fontFamily.split(',')[0].replace(/["']/g, ''), s.fontWeight, s.fontStyle, s.fontSize, s.letterSpacing];
  });
  assert.deepEqual(logoStyle, ['Cormorant Garamond', '500', 'italic', '28px', '-0.98px']);
  assert.equal(await page.getByText('场景在线', {exact: true}).count(), 0);
  assert.equal(await page.evaluate(() => window.mediaCalls), 0);
  assert.ok(!requests.some((url) => /hand-worker|\.wasm|\.task/.test(url)));
  assert.ok(!requests.some((url) => /entrance-(wide|tall).*\.mp4/.test(url)));
  await page.locator('#guide').click();
  assert.equal(await page.locator('dialog[open]').count(), 1);
  assert.equal(await page.locator('#help .dialog-head .brand-name').textContent(), 'Aurora Noël');
  await page.keyboard.press('Escape');
  const language = page.locator('#language'), panel = page.locator('#language-panel');
  assert.equal(await page.getByRole('combobox').count(), 0);
  await language.focus();
  await page.keyboard.press('Enter');
  await panel.waitFor();
  assert.equal(await panel.getByRole('button', {pressed: true}).innerText().then(t => t.includes('简体中文')), true);
  assert.equal(await panel.locator('button[data-language]').count(), 24);
  const title = page.locator('h1');
  const heading = () => title.evaluate(el => [el.textContent.trim(), el.lang, getComputedStyle(el).font, getComputedStyle(el).direction, getComputedStyle(el.querySelector('em')).font]);
  const english = await heading();
  assert.equal(english[0], 'Merry Christmas');
  assert.equal(english[1], 'en');
  await panel.getByRole('button', {name: 'العربية'}).click();
  await page.waitForFunction(() => document.documentElement.dir === 'rtl' && !document.querySelector('#language-panel').open);
  assert.deepEqual(await heading(), english);
  assert.equal(await language.evaluate(el => el === document.activeElement), true);
  await language.click();
  await panel.getByRole('button', {name: '简体中文'}).click();
  await page.waitForFunction(() => document.documentElement.lang === 'zh-CN');

  await page.locator('#snow').click();
  assert.equal(await page.locator('#snow').getAttribute('aria-pressed'), 'false');
  await page.locator('#snow').click();
  await page.locator('#orbit').click();
  await page.locator('#orbit').click();
  const expectedX = Math.round(
    0.645 * 1000 + (2.14 * (660 / (2 * Math.tan((38 * Math.PI) / 360)))) / (10.9 - 1.14),
  );
  const expectedY = Math.round(
    330 + (1.54 * (660 / (2 * Math.tan((38 * Math.PI) / 360)))) / (10.9 - 1.14),
  );
  await page.mouse.click(expectedX, expectedY);
  await page.waitForSelector('body[data-scene=FOCUS]');
  await page.locator('#gift-open').click();
  await page.waitForSelector('body[data-gift=open]');
  assert.ok(await page.locator('#wish-body').isVisible());
  const notes = readFileSync(new URL('../code_artifact.md', import.meta.url), 'utf8').split(/\r?\n/);
  assert.ok(notes.includes(await page.locator('#wish-body').textContent()));
  const firstNote = await page.locator('#wish-body').textContent();
  await page.locator('#wish-accept').click();
  // Center of a front-facing bauble in this fixed camera view.
  await page.mouse.click(509, 533);
  await page.getByRole('button', {name: /打开彩球/}).click();
  await page.waitForSelector('body[data-gift=open]');
  const ballNote = await page.locator('#wish-body').textContent();
  assert.ok(notes.includes(ballNote) && ballNote !== firstNote);
  await page.locator('#wish-accept').click();
  await page.mouse.click(380, 145);
  await page.waitForSelector('body[data-scene=TREE]');
  await page.mouse.move(560, 320);
  await page.mouse.down();
  await page.mouse.move(660, 342, { steps: 4 });
  await page.mouse.up();
  await page.mouse.wheel(0, -180);
  await page.keyboard.press('r');
  await page.keyboard.press('f');
  await page.waitForFunction(() => !!document.fullscreenElement);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.fullscreenElement);
  await page.keyboard.press('h');
  await page.locator('#restore').waitFor();
  await page.locator('#restore').click();
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Space');
  await page.waitForSelector('body[data-scene=SCATTER]');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'output/playwright/scatter.png' });
  await page.keyboard.press('Space');
  const buffers = await page.evaluate(() => window.gpuBuffers);
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Space');
    assert.equal(await page.locator('body').getAttribute('data-scene'), i % 2 ? 'TREE' : 'SCATTER');
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  const after = await page.evaluate(() => window.gpuBuffers);
  assert.ok(after <= buffers + 2, `WebGL buffers ${buffers} -> ${after}`);
  await page.locator('#camera').click();
  await page.waitForSelector('body[data-camera=DENIED]');
  assert.equal(await page.evaluate(() => window.mediaCalls), 1);
  assert.match(await page.locator('#sync-detail').textContent(), /权限未开启/);
  assert.equal(await page.locator('#sync-meter').getAttribute('aria-valuenow'), '0');
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#camera-sync').isHidden());
  await page.locator('#mode').click();
  assert.equal(await page.locator('body').getAttribute('data-scene'), 'SCATTER');
  assert.ok(
    requests.every((u) => u.startsWith(origin + '/') || u.startsWith('data:') || u.startsWith('blob:')),
  );
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('no device', 'NotFoundError');
    };
  });
  await page.locator('#camera').click();
  await page.waitForSelector('body[data-camera=ERROR]');
  assert.match(await page.locator('#camera-note').textContent(), /未找到摄像头/);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () =>
      new Promise((resolve) => {
        window.resolveMedia = resolve;
      });
  });
  await page.locator('#camera').click();
  await page.waitForSelector('body[data-camera=REQUESTING]');
  assert.ok(await page.locator('#camera-sync').isVisible());
  assert.equal(await page.locator('#sync-value').textContent(), '0%');
  await page.locator('#sync-close').click();
  assert.ok(await page.locator('#camera-sync').isHidden());
  assert.equal(
    await page.evaluate(async () => {
      const c = document.createElement('canvas');
      const stream = c.captureStream();
      window.resolveMedia(stream);
      await new Promise((r) => setTimeout(r, 50));
      return stream.getTracks()[0].readyState;
    }),
    'ended',
  );
  assert.deepEqual(errors, []);
  console.log(
    'Desktop, 30 state switches, focus, fullscreen, camera denial/missing/cancel, same-origin requests passed.',
    { buffers, after },
  );
  await page.close();
  const mobile = await b.newPage({
    locale: 'zh-CN',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  });
  mobile.on('pageerror', (e) => errors.push(e.message));
  await mobile.goto(site);
  await mobile.waitForSelector('body[data-scene=TREE]');
  await mobile.locator('#snow').tap();
  assert.equal(await mobile.locator('#snow').getAttribute('aria-pressed'), 'false');
  await mobile.reload();
  await mobile.waitForSelector('body[data-scene=TREE]');
  assert.equal(await mobile.locator('#snow').getAttribute('aria-pressed'), 'true');
  const cdp = await mobile.context().newCDPSession(mobile);
  for (const [type, pts] of [
    [
      'touchStart',
      [
        [125, 435],
        [240, 435],
      ],
    ],
    [
      'touchMove',
      [
        [102, 430],
        [275, 430],
      ],
    ],
    ['touchEnd', []],
  ]) {
    await cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: pts.map(([x, y], id) => ({ x, y, id })),
    });
  }
  await mobile.locator('#reset').tap();
  await mobile.locator('#mode').tap();
  await mobile.locator('#mode').tap();
  await mobile.waitForTimeout(4400);
  for (const [w, h, name] of [
    [390, 844, 'mobile'],
    [844, 390, 'landscape'],
    [768, 1024, 'tablet'],
    [1440, 900, 'desktop'],
  ]) {
    await mobile.setViewportSize({ width: w, height: h });
    await mobile.waitForTimeout(300);
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.ok(await mobile.locator('#camera').isVisible());
    const globe = mobile.locator('#language');
    assert.equal((await globe.innerText()).trim(), '', name);
    assert.equal(await globe.locator('svg').count(), 1, name);
    assert.deepEqual(await globe.evaluate(el => [el.offsetWidth, el.offsetHeight]), [44, 44], name);
    await mobile.screenshot({ path: 'output/playwright/' + name + '.png' });
  }
  await mobile.close();
  const fallback = await b.newPage({ locale: 'zh-CN', reducedMotion: 'reduce' });
  await fallback.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type.startsWith('webgl') ? null : get.call(this, type, ...rest);
    };
  });
  await fallback.addInitScript(() => {
    window.Worker = undefined;
    navigator.mediaDevices.getUserMedia = async () => {
      const frame = document.createElement('canvas');
      const context = frame.getContext('2d');
      const stream = frame.captureStream(10);
      window.fallbackTrack = stream.getVideoTracks()[0];
      window.drawTimer = setInterval(() => context.fillRect(0, 0, 20, 20), 100);
      return stream;
    };
  });
  await fallback.goto(site);
  await fallback.waitForSelector('canvas[aria-label="轻量互动星树"]');
  const ballCenter = await fallback.evaluate(() => {
    const height = Math.min(innerHeight * .67, innerWidth * 1.26);
    return [innerWidth * .645 - .53 * height * .38, innerHeight * .84 - .39 * height];
  });
  await fallback.mouse.click(...ballCenter);
  await fallback.getByRole('button', {name: /打开彩球/}).click();
  assert.ok(notes.includes(await fallback.locator('#wish-body').textContent()));
  await fallback.locator('#wish-accept').click();
  assert.equal(await fallback.locator('#snow').getAttribute('aria-pressed'), 'true');
  await fallback.locator('#mode').click();
  assert.equal(await fallback.locator('body').getAttribute('data-scene'), 'SCATTER');
  assert.deepEqual(errors, []);
  await fallback.locator('#camera').click();
  await fallback.waitForSelector('body[data-camera=ERROR]');
  assert.match(await fallback.locator('#camera-note').textContent(), /图形加速/);
  assert.equal(await fallback.evaluate(() => {
    clearInterval(window.drawTimer);
    return window.fallbackTrack.readyState;
  }), 'ended');
  await fallback.locator('#mode').click();
  assert.equal(await fallback.locator('body').getAttribute('data-scene'), 'TREE');
  console.log('Touch, four viewports, interactive Canvas2D fallback and camera release without WebGL passed.');
  await fallback.close();
  const cold = await b.newPage({ locale: 'zh-CN', viewport: { width: 900, height: 600 } });
  const coldRequests = [];
  cold.on('request', request => coldRequests.push(request.url()));
  await cold.addInitScript(() => {
    window.entranceTimes = {};
    new MutationObserver(() => {
      const phase = document.body?.dataset.entrance;
      if (phase && !(phase in window.entranceTimes)) window.entranceTimes[phase] = performance.now();
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-entrance'] });
  });
  let releaseTexture, requested;
  const held = new Promise(resolve => { releaseTexture = resolve; });
  const pending = new Promise(resolve => { requested = resolve; });
  await cold.route('**/*studio-reflections*.png', async route => {
    requested(); await held; await route.continue();
  });
  try {
    await cold.goto(site, { waitUntil: 'commit' });
    await pending;
    await cold.locator('#boot').waitFor();
    await cold.waitForTimeout(3100);
    assert.equal(await cold.locator('body').getAttribute('data-entrance'), 'loading');
    assert.equal(await cold.locator('#stage canvas').isVisible(), false);
  } finally { releaseTexture(); }
  await cold.waitForSelector('body[data-entrance="playing"]');
  assert.equal(await cold.locator('#stage').getAttribute('data-renderer'), 'webgl');
  assert.deepEqual(await cold.locator('#stage canvas').evaluate(el => {
    const css = getComputedStyle(el);
    return [css.opacity, css.filter, css.visibility];
  }), ['1', 'none', 'visible']);
  await cold.waitForSelector('body[data-entrance="complete"]');
  const elapsed = await cold.evaluate(() => window.entranceTimes.complete - window.entranceTimes.playing);
  assert.ok(elapsed >= 1780, 'visible growth lasted ' + elapsed + ' ms');
  assert.ok(!coldRequests.some(url => /entrance-(wide|tall).*\.mp4/.test(url)));
  await cold.locator('#mode').click();
  assert.equal(await cold.locator('body').getAttribute('data-scene'), 'SCATTER');
  await cold.close();
  console.log('Cold asset wait, fully opaque first frame and complete live growth passed (' + Math.round(elapsed) + ' ms).');
} finally {
  await b.close();
}
