import assert from 'node:assert/strict';
import { firefox, webkit } from 'playwright-core';
import { browser as launchChrome, site } from './browser-setup.mjs';

const engine = process.env.MUSIC_ENGINE || 'chromium';
const browser = engine === 'chromium'
  ? await launchChrome()
  : await ({ firefox, webkit })[engine].launch({ executablePath: process.env[engine.toUpperCase() + '_BIN'] });
const media = /\.(?:ogg|mp3)(?:\?|$)/;
try {
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 390, height: 844 }, hasTouch: true });
  const requests = [];
  page.on('request', request => {
    if (media.test(request.url())) requests.push(request.url());
  });
  await page.goto(site);
  const music = page.getByRole('button', { name: '背景音乐' });
  const audio = page.locator('#bgm');
  await music.waitFor();
  await page.locator('.wordmark img').evaluate(image => image.decode());
  const box = await music.boundingBox();
  const language = await page.locator('#language').boundingBox();
  assert.ok(box.x > 240 && box.y < 30 && box.width >= 44 && box.height >= 44);
  assert.ok(language.x >= box.x + box.width && language.x + language.width <= 390);
  assert.ok(language.width >= 44 && language.height >= 44);
  assert.equal(await music.getAttribute('aria-pressed'), 'true');
  assert.ok(await audio.evaluate(el => el.loop));
  // A browser requiring activation must start from the first ordinary page tap.
  await page.locator('#guide').tap();
  await page.locator('#close').tap();
  await page.waitForFunction(() => document.querySelector('#bgm').currentTime > 0.2);
  const primary = await audio.evaluate(el => el.currentSrc);
  assert.equal(new Set(requests).size, 1);
  assert.equal(await music.getAttribute('aria-pressed'), 'true');
  await music.tap();
  const stopped = await audio.evaluate(el => el.currentTime);
  assert.equal(await music.getAttribute('aria-pressed'), 'false');
  await page.waitForTimeout(260);
  assert.equal(await audio.evaluate(el => el.currentTime), stopped);
  await page.locator('#guide').tap();
  await page.locator('#close').tap();
  assert.equal(await audio.evaluate(el => el.paused), true);
  await music.focus();
  await page.keyboard.press('Space');
  await page.waitForFunction(t => document.querySelector('#bgm').currentTime > t + 0.15, stopped);
  assert.equal(await page.locator('body').getAttribute('data-scene'), 'TREE');
  await page.evaluate(() => {
    const player = document.querySelector('#bgm');
    player.addEventListener('timeupdate', () => {
      if (player.currentTime < 2 && !player.paused) window.looped = true;
    });
    player.currentTime = player.duration - 0.35;
  });
  await page.waitForFunction(() => window.looped === true);

  // Retry after a network failure, and let the native player fall through to MP3.
  await music.tap();
  requests.length = 0;
  await page.reload();
  await music.waitFor();
  await page.locator('#guide').tap();
  assert.equal(await music.getAttribute('aria-pressed'), 'false');
  assert.equal(await audio.evaluate(el => el.paused && !el.currentSrc), true);
  assert.deepEqual(requests, []);
  await page.close();
  const retry = await browser.newPage({ locale: 'zh-CN', hasTouch: true });
  await retry.addInitScript(() => localStorage.setItem('aurora-music-muted', '1'));
  const unavailable = route => route.fulfill({ status: 503, contentType: 'text/plain', body: 'offline' });
  await retry.route(media, unavailable);
  await retry.goto(site);
  const retryButton = retry.getByRole('button', { name: '背景音乐' });
  await retryButton.tap();
  await retry.getByRole('status').filter({ hasText: '再点一次重试' }).waitFor();
  assert.equal(await retryButton.getAttribute('aria-pressed'), 'false');
  await retry.unroute(media);
  await retry.route(/\.ogg(?:\?|$)/, unavailable);
  await retryButton.tap();
  await retry.waitForFunction(() => document.querySelector('#bgm').currentTime > 0.2);
  assert.match(await retry.locator('#bgm').evaluate(el => el.currentSrc), /\.mp3$/);
  console.log(engine, 'primary', new URL(primary).pathname, 'mute, resume, loop, retry and MP3 fallback passed');
} finally {
  await browser.close();
}
