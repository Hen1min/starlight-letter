import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { christmas } from '../src/ui/countdown.ts';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Christmas is local midnight with a holiday state and annual rollover', () => {
  assert.deepEqual(christmas(new Date(2026, 11, 24, 23, 59, 58)).values, [0, 0, 0, 2]);
  assert.equal(christmas(new Date(2026, 11, 25, 19)).holiday, true);
  assert.ok(christmas(new Date(2026, 11, 26)).values[0] >= 363);
});

test('the gift page is touch-only: no camera UI, camera API, gesture engine or model assets', () => {
  const main = read('../src/main.ts');
  const ui = read('../src/ui/interface.ts');
  const page = read('../index.html');
  const manifest = read('../package.json');
  for (const source of [main, ui, page]) {
    assert.doesNotMatch(source, /getUserMedia|mediaDevices|HandLandmarker|GestureController|HandTracker/);
  }
  assert.doesNotMatch(ui, /camera|手势控制|摄像头|握拳|张掌|双掌缩放/);
  assert.match(ui, /触控指南/);
  assert.match(ui, /拖动旋转/);
  assert.match(ui, /双指缩放/);
  assert.match(ui, /点击礼盒/);
  assert.doesNotMatch(manifest, /mediapipe/);
  assert.equal(existsSync(new URL('../public/models', import.meta.url)), false);
  assert.equal(existsSync(new URL('../public/wasm', import.meta.url)), false);
  assert.equal(existsSync(new URL('../public/hand-worker.js', import.meta.url)), false);
  assert.equal(existsSync(new URL('../src/gestures', import.meta.url)), false);
});
