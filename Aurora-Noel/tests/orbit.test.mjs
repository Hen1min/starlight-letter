import assert from 'node:assert/strict';
import test from 'node:test';
import { bindInput } from '../src/ui/input.ts';

function mockWindow(t) {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {configurable: true, value: new EventTarget()});
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else delete globalThis.window;
  });
}

test('successive horizontal drags accumulate on phones and desktops, including the final pointer sample', t => {
  mockWindow(t);
  for (const [width, height, stroke] of [[390, 844, 130], [1200, 780, 520 / 3], [844, 390, 130]]) {
    const host = Object.assign(new EventTarget(), {clientWidth: width, clientHeight: height, setPointerCapture() {}});
    let yaw = 0, pitch = 0;
    const unbind = bindInput(host, () => ({motion: {hold() {}, release() {}}}), {
      turn: (dx, dy) => { yaw += dx; pitch += dy; },
      focus: () => assert.fail('drag selected an ornament'),
    });
    const pointer = (type, x, y) => host.dispatchEvent(Object.assign(new Event(type), {
      pointerId: 4, button: 0, clientX: x, clientY: y,
    }));
    for (const direction of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const start = Math.round(width / 2);
        pointer('pointerdown', start, 300);
        pointer('pointermove', start + direction * 2, 300);
        pointer('pointermove', start + direction * stroke / 2, 309);
        pointer('pointerup', start + direction * stroke, 316);
        pointer('pointermove', start, 300);
      }
      assert.ok(Math.abs(yaw - (direction < 0 ? -2 * Math.PI : 0)) < 1e-8);
    }
    const before = pitch;
    pointer('pointerdown', 105, 200);
    pointer('pointermove', 105, 350);
    pointer('pointerup', 105, 390);
    assert.ok(Math.abs(yaw) < 1e-8);
    assert.ok(Math.abs(pitch - before - 190 * .004) < 1e-8);
    unbind();
  }
});

test('lift velocity follows the last stroke direction, pauses and cancellations', t => {
  mockWindow(t);
  const host = Object.assign(new EventTarget(), { clientWidth: 390, clientHeight: 844, setPointerCapture() {} });
  let launch;
  const motion = { hold() {}, release(speed) { launch = speed; } };
  const unbind = bindInput(host, () => ({ motion }), { turn() {} });
  t.after(unbind);
  function send(type, x, time) {
    const e = Object.assign(new Event(type), { pointerId: 1, button: 0, clientX: x, clientY: 320 });
    Object.defineProperty(e, 'timeStamp', { value: time });
    host.dispatchEvent(e);
  }
  for (const [reverse, pause, cancel] of [[false, 0, false], [true, 0, false], [false, 400, false], [false, 0, true]]) {
    send('pointerdown', 50, 0);
    send('pointermove', 70, 20);
    send('pointermove', 90, 40);
    const end = reverse ? 65 : 110;
    send('pointermove', end, 60);
    send(cancel ? 'pointercancel' : 'pointerup', end, 63 + pause);
    if (cancel) assert.equal(launch, 0);
    else if (pause) assert.ok(Math.abs(launch) < .1);
    else assert.ok(reverse ? launch < -2 : launch > 5);
  }
});
