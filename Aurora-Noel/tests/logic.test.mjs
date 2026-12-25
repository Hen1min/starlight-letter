import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraPlatform } from '../src/gestures/config.ts';
import { GestureClassifier } from '../src/gestures/classifier.ts';
import { christmas } from '../src/ui/countdown.ts';
function points(pose) {
  const p = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.75, z: 0 }));
  p[4] = { x: 0.19, y: 0.57, z: 0 };
  for (let f = 0; f < 4; f++) {
    const i = 5 + 4 * f,
      x = 0.36 + 0.085 * f;
    for (let j = 0; j < 4; j++)
      p[i + j] = { x, y: j === 3 && pose === 'fist' ? 0.65 : 0.56 - j * 0.104, z: 0 };
  }
  if (pose === 'pinch') p[4] = { ...p[8] };
  return p;
}
test('gesture holds, release hysteresis, mirrored hands and tracking loss', () => {
  for (const flip of [false, true]) {
    const c = new GestureClassifier();
    let t = 0;
    const run = (pose, ticks) => {
      let r;
      for (let i = 0; i < ticks; i++) {
        const p = points(pose);
        if (flip) p.forEach((q) => (q.x = 1 - q.x));
        r = c.update(p, (t += 50), 4 / 3);
      }
      return r;
    };
    assert.equal(run('palm', 4).pose, 'neutral');
    assert.equal(run('palm', 6).pose, 'palm');
    assert.equal(run('fist', 2).pose, 'palm');
    assert.equal(run('fist', 14).pose, 'fist');
    assert.equal(run('pinch', 18).pose, 'pinch');
    assert.equal(c.update([], (t += 50)).pose, 'pinch');
    assert.equal(run('palm', 16).pose, 'palm');
    assert.equal(c.update([], (t += 600)).pose, 'neutral');
  }
});
test('tuned recognition settles a clear fist or palm within 250ms without reacting to one stray frame', () => {
  for (const profile of ['mobile', 'desktop']) {
    const c = new GestureClassifier(profile);
    let t = 0;
    const dt = 1000 / 30;
    for (let i = 0; i < 20; i++) c.update(points('palm'), (t += dt), 16 / 9);
    assert.equal(c.update(points('fist'), (t += dt), 16 / 9).pose, 'palm');
    const start = t;
    let switched = 0;
    for (let i = 0; i < 12; i++) {
      const result = c.update(points('fist'), (t += dt), 16 / 9);
      if (result.pose === 'fist') { switched = t - start; break; }
    }
    assert.ok(switched > 0 && switched <= 250, `${profile} took ${switched}ms to settle a fist`);
  }
});
test('Christmas is local midnight with a holiday state and annual rollover', () => {
  assert.deepEqual(christmas(new Date(2026, 11, 24, 23, 59, 58)).values, [0, 0, 0, 2]);
  assert.equal(christmas(new Date(2026, 11, 25, 19)).holiday, true);
  assert.ok(christmas(new Date(2026, 11, 26)).values[0] >= 363);
});

test('pinch uses separate enter and exit thresholds; horizontal movement is mirrored', () => {
  const classifier = new GestureClassifier();
  let time = 0;
  function sample(gap, offset = 0) {
    const p = points('palm');
    const palmWidth = Math.abs(p[5].x - p[17].x);
    p[4] = { ...p[8], x: p[8].x - gap * palmWidth };
    p.forEach((point) => (point.x += offset));
    let result;
    for (let i = 0; i < 20; i++) result = classifier.update(p, (time += 50));
    return result;
  }
  assert.equal(sample(0.34).pose, 'palm');
  assert.equal(sample(0.22).pose, 'pinch');
  const held = sample(0.34);
  assert.equal(held.pose, 'pinch');
  const moved = sample(0.34, 0.06);
  assert.ok(moved.center.x < held.center.x - 0.05);
  assert.equal(sample(0.52).pose, 'palm');
});

test('near poses retain their meaning with partial fingertips, mirror and scale', () => {
  function stable(hand) {
    const classifier = new GestureClassifier();
    for (let t = 0; t <= 800; t += 50) classifier.update(hand, t);
    return classifier.pose;
  }
  const palm = points('palm'),
    fist = points('fist');
  const victory = points('fist');
  for (const i of [8, 12]) victory[i] = { ...palm[i] };
  victory[8].x -= 0.035;
  const thumb = points('fist');
  thumb[3] = { x: 0.27, y: 0.4, z: 0 };
  thumb[4] = { x: 0.26, y: 0.28, z: 0 };
  for (const [pose, hand] of [
    ['victory', victory],
    ['thumb', thumb],
    ['palm', palm],
    ['fist', fist],
  ]) {
    for (const k of [0.6, 1.56])
      for (const direction of [-1, 1]) {
        const framed = hand.map((p) => ({
          x: 0.5 + (p.x - 0.44) * k * direction,
          y: 0.5 + (p.y - 0.5) * k,
          z: p.z * k,
        }));
        assert.equal(stable(framed), pose);
      }
  }
  const pinch = points('pinch');
  for (const hand of [palm, pinch]) hand[20] = { ...hand[20], x: 1.09 };
  assert.equal(stable(palm), 'palm');
  assert.equal(stable(pinch), 'pinch');
  fist[4] = { ...fist[8] };
  fist[20] = { ...fist[20], x: 1.07 };
  assert.equal(stable(fist), 'neutral');
  pinch[4] = { ...pinch[4], x: -0.12 };
  assert.notEqual(stable(pinch), 'pinch');
});

test('a low-rate camera can switch from a steady palm into a brief held pinch', () => {
  for (const interval of [350, 700, 1200]) {
    const classifier = new GestureClassifier();
    const palm = points('palm');
    const pinch = points('pinch');
    classifier.update(palm, 0);
    assert.equal(classifier.update(palm, interval).pose, 'palm');
    assert.equal(classifier.update(pinch, interval * 2).pose, 'palm');
    assert.equal(classifier.update(pinch, interval * 3).pose, 'pinch');
    classifier.update(palm, interval * 4);
    assert.equal(classifier.update(palm, interval * 5).pose, 'palm');
  }
});

test('camera rotation follows deliberate translation immediately while damping stationary palm jitter', () => {
  for (const fps of [15, 20, 30]) {
    const dt = 1000 / fps;
    const tracker = new GestureClassifier();
    const sample = (dx, t) =>
      tracker.update(
        points('palm').map((p) => ({ ...p, x: p.x + dx })),
        t,
      ).center.x;
    const rest = sample(0, 0);
    const moved = sample(0.085, dt);
    assert.ok(rest - moved > 0.078, 'large movement responds on the first observation');
    const stopped = sample(0, 2 * dt);
    assert.ok(Math.abs(stopped - rest) < 0.008, 'direction reversal leaves no appreciable tail');
    const wobble = [];
    for (let i = 3; i < 44; i++) wobble.push(sample(i % 2 ? 0.0015 : -0.0015, i * dt));
    assert.ok(Math.max(...wobble.slice(8)) - Math.min(...wobble.slice(8)) < 0.0025);
  }
});

test('five gathered tips aim as a cluster in landscape and portrait, distinct from a folded fist', () => {
  // The thumb/index gap is wider than a two- or three-finger pinch.
  const tips = [4, 8, 12, 16, 20];
  for (const aspect of [4 / 3, 3 / 4]) {
    for (const mirror of [false, true]) {
      const hand = points('palm');
      const offsets = [-0.052, 0.052, 0.014, -0.012, -0.027];
      tips.forEach((i, j) => {
        hand[i] = { x: 0.49 + offsets[j], y: 0.41 + 0.008 * j, z: -0.07 };
      });
      for (const p of hand) {
        p.x = 0.5 + (p.x - 0.5) * (mirror ? -1 : 1) / aspect;
        p.z /= aspect;
      }
      const classifier = new GestureClassifier();
      let result;
      for (let t = 0; t <= 400; t += 35) result = classifier.update(hand, t, aspect);
      assert.equal(result.pose, 'pinch');
      assert.ok(Math.abs(result.aim.x - (1 - tips.reduce((s, i) => s + hand[i].x / 5, 0))) < 1e-8);
      const fist = points('fist');
      // Even a tightly closed fist may have all fingertips touching inside the palm.
      tips.forEach(i => { fist[i] = { x: 0.48, y: 0.65, z: 0 }; });
      for (let t = 450; t < 1400; t += 35) result = classifier.update(fist, t, aspect);
      assert.equal(result.pose, 'fist');
    }
  }
});

test('desktop webcam contact tolerates depth error while mobile keeps its original pinch and fist thresholds', () => {
  for (const aspect of [4 / 3, 16 / 9]) {
    const desktop = new GestureClassifier('desktop'), mobile = new GestureClassifier('mobile');
    const hand = points('pinch');
    const palm = hand[17].x - hand[5].x;
    // A distant pinching hand: the gap covers only a few pixels in a wide video.
    hand[4].x = hand[8].x - .32 * palm;
    hand[4].z = hand[8].z - .7 * palm;
    const project = points => points.map(p => ({
      x: .5 + (p.x - .5) * .48 / aspect, y: .5 + (p.y - .5) * .48, z: p.z * .48 / aspect,
    }));
    for (let t = 0; t < 600; t += 80) {
      mobile.update(project(hand), t, aspect);
      desktop.update(project(hand), t, aspect);
    }
    assert.equal(desktop.pose, 'pinch');
    assert.notEqual(mobile.pose, 'pinch');
    const fist = points('fist');
    fist[4] = { ...fist[8] };
    for (let t = 600; t < 1350; t += 70) desktop.update(project(fist), t, aspect);
    assert.equal(desktop.pose, 'fist');
  }
});

test('iPad desktop mode and Android with a mouse stay mobile; touch Windows laptops use the desktop profile', () => {
  const pick = (userAgent, platform, maxTouchPoints, coarse) =>
    cameraPlatform({userAgent, platform, maxTouchPoints}, coarse);
  assert.equal(pick('Macintosh', 'MacIntel', 5, false), 'ios');
  assert.equal(pick('iPhone', 'iPhone', 5, true), 'ios');
  assert.equal(pick('Linux Android', 'Linux armv8l', 5, false), 'android');
  assert.equal(pick('Windows NT', 'Win32', 10, true), 'desktop');
  assert.equal(pick('Macintosh', 'MacIntel', 0, false), 'desktop');
});

async function loadController(t) {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null } });
  t.after(() => server.close());
  const { GestureController } = await server.ssrLoadModule('/src/gestures/GestureController.ts');
  const previousMedia = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({matches: false}) });
  t.after(() => {
    if (previousMedia) Object.defineProperty(globalThis, 'matchMedia', previousMedia);
    else delete globalThis.matchMedia;
  });
  return GestureController;
}

test('a held desktop pinch retries a missed pick, survives a dropped frame, and unwraps only once', async (t) => {
  const GestureController = await loadController(t);
  for (const interval of [125, 1200]) {
    let picks = 0, opens = 0, reading = false, dismissed = 0;
    const controller = new GestureController({
      focus: () => ++picks === 2,
      open: () => { opens++; reading = true; },
      reading: () => reading,
      dismiss: () => { dismissed++; reading = false; },
      feedback() {}, tracking() {}, turn() {}, shape() {}, blur() {},
    }, () => {});
    let now = 0;
    const feed = (pose) => {
      controller.tracker.onResult(pose ? [points(pose)] : [], now, 16 / 9);
      now += interval;
    };
    for (let i = 0; i < 4; i++) feed('fist');
    assert.equal(picks, 0);
    feed('pinch');
    feed('pinch');
    assert.equal(picks, 1);
    feed('pinch');
    assert.equal(picks, 2);
    feed('pinch');
    assert.equal(opens, 0);
    if (interval === 125) {
      feed(null);
      feed('pinch');
      assert.equal(opens, 0);
    }
    for (let i = 0; i < 6; i++) feed('pinch');
    assert.deepEqual([picks, opens, dismissed], [2, 1, 0]);
    for (let i = 0; i < 6; i++) feed('palm');
    assert.deepEqual([picks, opens, dismissed], [2, 1, 1]);
  }
});

test('mirrored horizontal hand sweeps accumulate a revolution and vertical movement controls pitch', async t => {
  const GestureController = await loadController(t);
  for (const direction of [-1, 1]) {
    let yaw = 0, pitch = 0, now = 0;
    const controller = new GestureController({
      turn(dx, dy) { yaw += dx; pitch += dy; },
      reading: () => false,
      tracking() {}, feedback() {}, shape() {}, blur() {},
    }, () => {});
    const frame = (x, y = 0) => {
      const hands = x == null ? [] : [points('fist').map(p => ({ ...p, x: p.x + x, y: p.y + y }))];
      controller.tracker.onResult(hands, now, 4 / 3);
      now += 50;
    };
    for (let pass = 0; pass < 3; pass++) {
      const before = yaw, beforePitch = pitch;
      frame(0);
      assert.equal(pitch, beforePitch);
      frame(0, .1);
      assert.ok(Math.abs(yaw - before) < 1e-8);
      assert.ok(pitch > beforePitch + .02 && pitch <= beforePitch + .166);
      for (let step = 1; step <= 8; step++) frame(direction * (2 / 9) * step / 8);
      for (let i = 0; i < 3; i++) frame(direction * 2 / 9);
      frame(null);
      assert.ok(Math.abs(yaw + direction * (pass + 1) * 2 * Math.PI / 3) < .055);
    }
  }
});
