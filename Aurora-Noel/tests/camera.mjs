import { browser as launch, site } from './browser-setup.mjs';
import assert from 'node:assert/strict';
const browser = await launch([
  '--use-fake-ui-for-media-stream',
  '--use-fake-device-for-media-stream',
  '--use-file-for-fake-video-capture=' + process.cwd() + '/.local/hands.y4m',
]);
try {
  const page = await browser.newPage({ viewport: { width: 570, height: 420 } });
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('console', m.text().slice(0, 260));
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const requests = [];
  page.context().on('request', (r) => requests.push({ url: r.url(), method: r.method() }));
  page.on('worker', (w) => console.log('worker', w.url()));
  await page.addInitScript(() => {
    const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.calls = 0;
    window.states = [];
    navigator.mediaDevices.getUserMedia = async (c) => {
      window.calls++;
      const s = await orig(c);
      window.track = s.getVideoTracks()[0];
      return s;
    };
    window.addEventListener('DOMContentLoaded', () => {
      new MutationObserver(() => {
        const value = document.body.dataset.camera + '/' + document.body.dataset.scene;
        if (window.states.at(-1) !== value) window.states.push(value);
      }).observe(document.body, { attributes: true });
    });
  });
  await page.goto(site);
  await page.waitForSelector('body[data-camera="OFF"]');
  assert.equal(await page.evaluate(() => window.calls), 0);
  await page.locator('#camera').click({ force: true });
  await page.waitForFunction(() => window.states.includes('TRACKING/SCATTER'), null, {
    timeout: 65000,
  });
  await page.waitForSelector('body[data-gift=open]', { timeout: 75000 });
  assert.ok(await page.locator('#wish-slip').isVisible());
  await page.waitForSelector('body[data-gift=idle][data-gesture=palm]', { timeout: 75000 });
  await page
    .waitForFunction(
      () => {
        const scatter = window.states.indexOf('TRACKING/SCATTER');
        const focus = window.states.indexOf('TRACKING/FOCUS', scatter + 1);
        const released = window.states.indexOf('TRACKING/SCATTER', focus + 1);
        return (
          scatter >= 0 &&
          focus > scatter &&
          released > focus &&
          window.states.indexOf('TRACKING/TREE', released + 1) > released
        );
      },
      null,
      { timeout: 80000 },
    )
    .catch(async (error) => {
      console.error(await page.evaluate(() => window.states));
      throw error;
    });
  await page.locator('#camera').click({ force: true });
  console.log(
    await page.evaluate(() => ({
      state: document.body.dataset.camera,
      track: window.track.readyState,
      sequence: window.states,
      calls: window.calls,
    })),
  );
  assert.equal(await page.evaluate(() => window.calls), 1);
  assert.equal(await page.evaluate(() => window.track.readyState), 'ended');
  assert.deepEqual(errors, []);
  assert.ok(
    requests.every(
      ({ url, method }) =>
        method === 'GET' &&
        (url.startsWith(new URL(page.url()).origin + '/') ||
          url.startsWith('blob:') ||
          url.startsWith('data:')),
    ),
  );
} finally {
  await browser.close();
}
