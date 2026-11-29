import assert from 'node:assert/strict';
import test from 'node:test';
import { DampedValue, SceneMotion, ornamentArrival, crownArrival } from '../src/scene/motion.ts';
import { spiralHeight, branchGrowth, crownFlare, ribbonPoint } from '../src/scene/spiral.ts';
import { MAX_SNOW, sceneDetail } from '../src/scene/detail.ts';

test('spring positions converge equally at 30, 60 and 120 FPS and retain velocity when reversed', () => {
  const results = [30, 60, 120].map((fps) => {
    const value = new DampedValue();
    for (let i = 0; i < fps / 2; i++) value.step(1, 6.9, 1 / fps);
    return value.value;
  });
  assert.ok(Math.max(...results) - Math.min(...results) < 1e-10);
  const value = new DampedValue();
  value.step(1, 6.9, 0.15);
  const position = value.value,
    velocity = value.velocity;
  value.step(0, 8.8, 0);
  assert.equal(value.value, position);
  assert.equal(value.velocity, velocity);
  for (let i = 0; i < 90; i++) {
    value.step(0, 8.8, 1 / 60);
    assert.ok(value.value >= 0 && value.value <= 1);
  }
  assert.ok(value.value < 0.001);
});

test('orbit handoff coasts to a stop, reacquires on touch and resets by the shortest angle', () => {
  const motion = new SceneMotion(),
    view = { yaw: 0, pitch: 0, zoom: 1, scatter: false, auto: false, tracking: false, focused: false };
  motion.hold();
  motion.release(6, 0);
  for (let i = 0; i < 60; i++) motion.advance(view, 1 / 60, (i * 1000) / 60, false);
  assert.ok(view.yaw > .9 && view.yaw < 1.05);
  motion.hold();
  const stopped = view.yaw;
  motion.advance(view, 1 / 60, 1020, false);
  assert.equal(view.yaw, stopped);
  motion.release(1, 1050);
  motion.advance(view, 1 / 60, 1067, true);
  assert.equal(view.yaw, stopped);
  motion.angle.value = 5 * Math.PI + 0.04;
  motion.reset(view, 1200);
  assert.equal(view.yaw, 6 * Math.PI);
});

test('a flick has a longer braking tail than a precision drag at every refresh rate', () => {
  for (const fps of [30, 60, 120]) {
    for (const speed of [-6, -.35, .35, 6]) {
      const motion = new SceneMotion();
      const view = { yaw: 0, pitch: 0, zoom: 1, scatter: false, auto: false, tracking: false, focused: false };
      motion.release(speed, 0);
      const travel = [];
      let lastStep = Infinity;
      for (let frame = 1; frame <= 3 * fps; frame++) {
        const before = view.yaw;
        motion.advance(view, 1 / fps, 1000 * frame / fps, false);
        const step = Math.sign(speed) * (view.yaw - before);
        assert.ok(step >= 0 && step <= lastStep);
        lastStep = step;
        travel.push(Math.abs(view.yaw));
      }
      if (Math.abs(speed) < 1) assert.ok(travel.at(-1) < Math.PI / 180);
      else {
        assert.ok(travel.at(-1) > .9 && travel.at(-1) < 1.05);
        assert.ok(travel[.5 * fps - 1] < .90 * travel.at(-1));
        assert.ok(travel[fps - 1] > .97 * travel.at(-1));
      }
    }
  }
});

test('camera sweeps ease into the requested angle after the last sample, including hand loss', () => {
  for (const fps of [30, 60, 120]) for (const keepHand of [false, true]) {
    const motion = new SceneMotion();
    const view = { yaw: 0, pitch: 0, zoom: 1, scatter: false, auto: false, tracking: true, focused: false };
    const tick = frame => motion.advance(view, 1 / fps, frame * 1000 / fps, false);
    for (let frame = 0; frame < fps; frame++) {
      if (frame % (fps / 15) === 0) motion.turnHand(view, .4);
      tick(frame);
    }
    assert.ok(Math.abs(view.yaw - 6) < 1e-10);
    const stop = motion.angle.value;
    view.tracking = keepHand;
    let prev = stop;
    for (let frame = 1; frame <= fps * 2; frame++) {
      tick(fps + frame);
      assert.ok(motion.angle.value >= prev && motion.angle.value <= view.yaw + 1e-10);
      if (frame === Math.round(.2 * fps)) {
        const fraction = (motion.angle.value - stop) / (view.yaw - stop);
        assert.ok(fraction > .6 && fraction < .85);
      }
      prev = motion.angle.value;
    }
    assert.ok(Math.abs(view.yaw - motion.angle.value) < .0001);
  }
});

test('mobile detail preserves desktop foliage and native Retina buffers within tier budgets', () => {
  const phone = sceneDetail(390, 844, 3, 0, true);
  assert.ok(phone.ratio > 3);
  const desktop = sceneDetail(1440, 900, 2, 0, false);
  for (const field of ['tree', 'trail', 'foliage']) assert.equal(phone[field], desktop[field]);
  for (const tier of [0, 1]) assert.equal(sceneDetail(807, 1015, 2.625, tier, true).ratio, 2.625);
  const tracking = sceneDetail(808, 1015, 2.625, 1, true, true);
  assert.ok(tracking.ratio < 2.625 && tracking.ratio > 2);
  assert.equal(tracking.tree, sceneDetail(808, 1015, 2.625, 1, true).tree);
  for (const [w, h, dpr, compact] of [
    [390, 844, 3, true],
    [1015, 807, 2.625, true],
    [1024, 1366, 3, true],
    [1280, 780, 1, false],
    [3840, 2160, 2, false],
    [7680, 4320, 3, false],
  ]) {
    const profiles = [0, 1, 2].map((t) => sceneDetail(w, h, dpr, t, compact));
    assert.ok(profiles[0].ratio >= profiles[1].ratio && profiles[1].ratio >= profiles[2].ratio);
    const budgets = compact ? [6400000, 5700000, 2900000] : [8300000, 5200000, 3400000];
    for (const [i, p] of profiles.entries()) assert.ok(w * h * p.ratio ** 2 <= budgets[i] + 1);
    assert.ok(profiles[2].tree < profiles[1].tree && profiles[2].bloom === 0);
  }
});

test('snow follows the visible area, keeps the same density at different pixel ratios and scales down under load', () => {
  const count = (w, h, dpr, tier) => sceneDetail(w, h, dpr, tier, w < h).snow;
  const phone = count(390, 844, 1, 0);
  const desktop = count(1280, 800, 1, 0);
  assert.ok(phone >= 300 && desktop > phone * 2);
  assert.equal(count(390, 844, 3, 0), phone);
  assert.equal(count(844, 390, 2, 0), phone);
  assert.equal(count(3840, 2160, 1, 0), MAX_SNOW);
  assert.ok(count(390, 844, 3, 2) < count(390, 844, 3, 1));
  assert.ok(count(390, 844, 3, 1) < phone);
});

test('hand rotation ramps up, brakes continuously and settles without overshooting', () => {
  for (const fps of [30, 60, 120]) {
    const motion = new SceneMotion();
    const view = { yaw: .4, pitch: 0, zoom: 1, scatter: false, auto: false, tracking: true, focused: false };
    motion.advance(view, 1 / fps, 0, false);
    assert.ok(motion.angle.value > 0 && motion.angle.value < .12);
    let previous = motion.angle.value;
    for (let frame = 1; frame <= fps / 2; frame++) {
      motion.advance(view, 1 / fps, frame * 1000 / fps, false);
      assert.ok(motion.angle.value >= previous && motion.angle.value <= view.yaw);
      previous = motion.angle.value;
    }
    assert.ok(Math.abs(view.yaw - previous) < .001);
  }
});

test('a held open palm keeps a scattered sky drifting with the idle orbit', () => {
  function travel(palm, scatter, auto, focused, tracking) {
    const motion = new SceneMotion();
    motion.palmOpen = palm;
    const view = { yaw: 0, pitch: 0, zoom: 1, scatter, auto, focused, tracking };
    for (let i = 0; i < 120; i++) motion.advance(view, 1/60, i*1000/60, false);
    return motion.angle.value;
  }
  const idle = travel(false,true,true,false,false);
  assert.ok(idle > .06);
  assert.ok(Math.abs(travel(true,true,true,false,true) - idle) < .01);
  assert.equal(travel(true,false,true,false,true),0);
  assert.equal(travel(true,true,false,false,true),0);
  assert.equal(travel(true,true,true,true,true),0);
});

test('hiding the interface eases the landscape composition and keeps portrait framing fixed', () => {
  const motion = new SceneMotion();
  const view = { yaw: 0, pitch: 0, zoom: 1, scatter: false, auto: false, tracking: false, focused: false };
  assert.equal(motion.centerFraction(1143, 807), 0.645);
  motion.uiHidden = true;
  const positions = [];
  for (let i = 0; i < 100; ++i) {
    motion.advance(view, 1 / 60, i * 1000 / 60, false);
    positions.push(motion.centerFraction(1143, 807));
    assert.equal(motion.centerFraction(807, 1143), 0.5);
  }
  assert.ok(positions[0] > 0.64 && positions[0] < 0.645);
  assert.ok(positions[20] > 0.5 && positions[20] < 0.58);
  assert.equal(positions.at(-1), 0.5);
  assert.ok(positions.every((n,i) => !i || n <= positions[i-1]));
  motion.uiHidden = false;
  motion.advance(view, 1 / 60, 2000, true);
  assert.equal(motion.centerFraction(1143, 807), 0.645);
});

test('the visible entrance lasts 1800 milliseconds at 30, 60 and 120 Hz regardless of loading time', () => {
  const view = { yaw: 0, pitch: 0, zoom: 1, scatter: false, auto: false, tracking: false, focused: false };
  for (const fps of [30, 60, 120]) for (const firstPaint of [100, 12400]) {
    const motion = new SceneMotion();
    motion.advance(view, .12, firstPaint, false);
    assert.equal(motion.entrance, 0);
    for (let frame = 1; frame < 1.8 * fps; frame++) {
      motion.advance(view, 1 / fps, firstPaint + frame * 1000 / fps, false);
      assert.ok(motion.entrance < 1);
      if (frame === 0.6 * fps) {
        assert.equal(ornamentArrival(spiralHeight(motion.entrance), 0), 1);
        assert.equal(ornamentArrival(spiralHeight(motion.entrance), 1), 0);
        assert.equal(crownArrival(motion.entrance), 0);
      }
    }
    motion.advance(view, 1 / fps, firstPaint + 1800, false);
    assert.equal(motion.entrance, 1);
    assert.equal(crownArrival(motion.entrance), 1);
    motion.reset(view, firstPaint + 4100);
    motion.advance(view, .02, firstPaint + 4120, false);
    assert.equal(motion.entrance, 1);
  }
});

test('input keeps the original pacing and time in a hidden tab consumes no keyframes', () => {
  const view = { yaw: 0, pitch: 0, zoom: 1, scatter: false, auto: false, tracking: true, focused: false };
  const motion = new SceneMotion();
  motion.advance(view, .016, 8000, false);
  motion.hold();
  motion.advance(view, .1, 8360, false);
  assert.equal(motion.entrance, .2);
  motion.release(0, 8360);
  motion.pauseEntrance();
  motion.advance(view, .12, 34800, false);
  assert.equal(motion.entrance, .2);
  motion.advance(view, .12, 35520, false);
  assert.ok(Math.abs(motion.entrance - .6) < 1e-9);
  motion.advance(view, .12, 36240, false);
  assert.equal(motion.entrance, 1);
});

test('reduced motion presents the finished tree once and does not replay when preferences change', () => {
  const view = { yaw: 0, pitch: 0, zoom: 1, scatter: false, auto: false, tracking: false, focused: false };
  for (const fromStart of [true, false]) {
    const motion = new SceneMotion();
    const seen = [];
    motion.onEntranceFrame = progress => seen.push(progress);
    motion.advance(view, .016, 0, fromStart);
    motion.presented();
    motion.advance(view, .016, 300, true);
    motion.presented();
    motion.advance(view, .016, 600, false);
    motion.presented();
    assert.deepEqual(seen, fromStart ? [1] : [0, 1]);
    assert.equal(motion.entrance, 1);
  }
});

test('the light leads branch growth on an ascending three-turn spiral and ignites the crown', () => {
  let previous = 0;
  for (let i = 1; i <= 100; i++) {
    const head = spiralHeight(i / 100);
    assert.ok(head >= previous);
    previous = head;
  }
  const step = .00001;
  for (const key of [.23, .71]) {
    const incoming = (spiralHeight(key) - spiralHeight(key - step)) / step;
    const outgoing = (spiralHeight(key + step) - spiralHeight(key)) / step;
    assert.ok(incoming > 1 && Math.abs(incoming - outgoing) < .001);
  }
  assert.ok(spiralHeight(step) < step * .001);
  assert.ok(spiralHeight(1) - spiralHeight(1 - step) < step * .001);
  assert.equal(spiralHeight(.71), 1);
  assert.equal(crownFlare(.70), 0);
  assert.ok(crownFlare(.79) > .99);
  assert.equal(crownFlare(1), 0);
  for (const u of [0, .15, .45, .72, 1]) {
    const [x,,z] = ribbonPoint(u, 0);
    assert.equal(branchGrowth(u, u, Math.atan2(z, x)), 0);
    assert.ok(branchGrowth(u + .1, u, Math.atan2(z, x)) > .5);
    assert.equal(branchGrowth(spiralHeight(1), u, Math.atan2(z, x)), 1);
  }
  let angle = 0;
  for (let step = 0; step < 90; step++) {
    const [ax,,az] = ribbonPoint(step / 90, 0);
    const [bx,,bz] = ribbonPoint((step + 1) / 90, 0);
    angle += Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
  }
  assert.ok(Math.abs(angle / (2 * Math.PI) - 3.25) < 1e-7);
});

test('pitch eases within the historical stops, reverses immediately at a stop and resets to level', () => {
  for (const fps of [30, 60, 120]) {
    const motion = new SceneMotion();
    const view = { yaw: 0, pitch: 0, zoom: 1, scatter: false, auto: false, tracking: false, focused: false };
    let now = 0;
    const tick = () => {
      now += 1000 / fps;
      motion.advance(view, 1 / fps, now, false);
      assert.ok(Math.abs(motion.tilt.value) <= .35);
    };
    motion.hold();
    motion.turn(view, 4 * Math.PI, 2);
    tick();
    assert.equal(view.pitch, .35);
    assert.ok(motion.tilt.value > 0 && motion.tilt.value < .35);
    motion.release(0, now);
    for (let i = 0; i < fps; i++) tick();
    assert.ok(motion.tilt.value > .349);
    view.tracking = true;
    motion.turnHand(view, 0, -.04);
    assert.ok(Math.abs(view.pitch - .31) < 1e-8);
    motion.turnHand(view, 0, -3);
    assert.equal(view.pitch, -.35);
    for (let i = 0; i < fps; i++) tick();
    assert.ok(motion.tilt.value < -.349);
    assert.equal(view.yaw, 4 * Math.PI);
    motion.reset(view, now);
    for (let i = 0; i < fps; i++) tick();
    assert.equal(view.pitch, 0);
    assert.ok(Math.abs(motion.tilt.value) < .001);
  }
});

test('automatic orbit waits for the entrance to finish', () => {
  const motion = new SceneMotion();
  const view = { yaw: 0, pitch: 0, zoom: 1, scatter: false, auto: true, tracking: false, focused: false };
  for (let frame = 0; frame < 108; frame++) motion.advance(view, 1/60, frame*1000/60, false);
  assert.equal(view.yaw, 0);
  motion.advance(view, 1/60, 1800, false);
  assert.ok(view.yaw > 0);
});
