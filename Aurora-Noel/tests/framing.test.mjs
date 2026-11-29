import test from 'node:test';
import assert from 'node:assert/strict';
import { CameraFraming, restoreFrame, handExtent } from '../src/gestures/framing.ts';

test('video framing preserves camera aspect and landmark coordinates while changing distance', () => {
  const draws = [];
  const context = {
    fillRect() {},
    drawImage(...args) {
      draws.push(args);
    },
  };
  const canvas = { width: 0, height: 0, getContext: () => context };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => canvas },
  });
  try {
    const framing = new CameraFraming();
    for (const [w, h] of [
      [1920, 1080],
      [720, 1280],
    ]) {
      const near = [
        { x: 0.1, y: 0.05, z: 0.1 },
        { x: 0.91, y: 0.93, z: -0.2 },
      ];
      framing.observe([near]);
      const video = { videoWidth: w, videoHeight: h };
      const info = framing.sample(video, 540);
      assert.equal(info.aspect, w / h);
      assert.ok(info.scale < 1);
      assert.ok(Math.abs(canvas.width / canvas.height - w / h) < 0.004);
      assert.equal(Math.max(canvas.width, canvas.height), 540);
      const [source, x, y, width, height] = draws.at(-1);
      assert.equal(source, video);
      assert.ok(x > 0 && y > 0);
      assert.ok(Math.abs(x * 2 + width - canvas.width) < 1e-8);
      assert.ok(Math.abs(y * 2 + height - canvas.height) < 1e-8);
      const margin = (1 - info.scale) / 2;
      const encoded = near.map((p) => ({
        x: p.x * info.scale + margin,
        y: p.y * info.scale + margin,
        z: p.z * info.scale,
      }));
      const [restored] = restoreFrame([encoded], info.scale);
      assert.ok(Math.abs(handExtent(near) - handExtent(restored)) < 1e-10);
      restored.forEach((p, i) => {
        for (const key of ['x', 'y', 'z']) assert.ok(Math.abs(p[key] - near[i][key]) < 1e-10);
      });
      for (let i = 0; i < 8; i++)
        framing.observe([
          [
            { x: 0.4, y: 0.4, z: 0 },
            { x: 0.58, y: 0.55, z: 0 },
          ],
        ]);
      assert.equal(framing.sample(video, 540).scale, 1);
      for (let i = 0; i < 8; i++) framing.observe([]);
      assert.ok(framing.sample(video, 540).scale < 1);
    }
  } finally {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else delete globalThis.document;
  }
});
