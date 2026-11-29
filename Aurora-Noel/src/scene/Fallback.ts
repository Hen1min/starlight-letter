import { setLabel } from '../locale';
import { ribbonPoint, spiralHeight, branchGrowth, crownFlare } from './spiral';
import { seeded } from './particles';
import { SceneMotion, DampedValue, ornamentArrival, crownArrival } from './motion';
import type { View } from './view';

// A lightweight interactive drawing for browsers without a WebGL2 context.
export class Fallback implements View {
  readonly motion = new SceneMotion();
  private preference = matchMedia('(prefers-reduced-motion:reduce)');
  private coarse = matchMedia('(pointer:coarse)');
  private width = 1;
  private height = 1;
  private focusWeights: DampedValue[];
  scatter = false;
  auto = !matchMedia('(prefers-reduced-motion:reduce)').matches;
  snow = true;
  tracking = false;
  yaw = 0;
  pitch = 0;
  zoom = 1;
  opened = false;
  private lidWeights: DampedValue[];
  private index = -1;
  get focused() {
    return this.index >= 0;
  }
  get focusedBall() {
    return this.index >= this.giftCount;
  }
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private sky = document.createElement('canvas');
  private curtain = document.createElement('canvas');
  private frame = 0;
  private last = 0;
  private time = 0;
  private amount = 0;
  private angle = 0;
  private scale = 1;
  private stars: number[][] = [];
  private entranceSparks: number[][] = [];
  private snowfall: number[][] = [];
  private snowSprite = document.createElement('canvas');
  private dots: number[][] = [];
  private ornaments: number[][];
  private giftCount: number;
  private ornamentOrder: number[];
  private ornamentDepth: Float32Array;
  private screen: number[][] = [];
  constructor(readonly host: HTMLElement) {
    host.append(this.canvas);
    setLabel(this.canvas, '轻量互动星树');
    const r = seeded(709);
    for (let i = 0; i < 170; i++) this.stars.push([r(), r(), 0.3 + r() ** 2 * 1.1]);
    const spark = seeded(1225);
    for (let i = 0; i < 160; i++) this.entranceSparks.push([spark(), spark(), spark()]);
    const winter = seeded(11);
    for (let i = 0; i < 400; i++)
      this.snowfall.push([winter(), winter(), winter() ** 1.4, winter() * Math.PI * 2]);
    this.snowSprite.width = this.snowSprite.height = 24;
    const snowContext = this.snowSprite.getContext('2d')!;
    const snowGlow = snowContext.createRadialGradient(12, 12, 0, 12, 12, 12);
    snowGlow.addColorStop(0, '#edf7ff');
    snowGlow.addColorStop(.38, 'rgba(216,236,252,.78)');
    snowGlow.addColorStop(1, 'rgba(189,216,239,0)');
    snowContext.fillStyle = snowGlow;
    snowContext.fillRect(0, 0, 24, 24);
    for (let i = 0; i < 2600; i++) {
      const h = r(),
        a = r() * 6.283,
        rad = (1 - h) * (0.76 + r() * 0.23);
      this.dots.push([
        rad * Math.cos(a),
        h,
        rad * Math.sin(a),
        r() * 3 - 1.5,
        r() * 1.3 - 0.18,
        r() * 6.28,
        r(),
      ]);
    }
    this.ornaments = [
      [-0.91, 0.29, 0.25],
      [0.96, 0.14, 0.3],
      [0.62, 0.6, -0.2],
      [-0.32, 0.08, 0.7],
    ];
    this.giftCount = this.ornaments.length;
    this.ornaments.push([-.53,.39,.48],[.22,.75,.25],[.46,.44,.19],[-.21,.64,-.31],[.31,.23,.7]);
    this.ornamentOrder = this.ornaments.map((_, i) => i);
    this.ornamentDepth = new Float32Array(this.ornaments.length);
    this.focusWeights = this.ornaments.map(() => new DampedValue());
    this.lidWeights = this.ornaments.map(() => new DampedValue());
    this.resize();
    window.addEventListener('resize', this.resize);
  }
  start() {
    this.frame = requestAnimationFrame(this.draw);
  }
  resize = () => {
    this.width = this.host.clientWidth;
    this.height = this.host.clientHeight;
    const ratio = Math.min(
      devicePixelRatio,
      3,
      Math.sqrt(4600000 / Math.max(1, this.width * this.height)),
    );
    this.canvas.width = Math.round(this.width * ratio);
    this.canvas.height = Math.round(this.height * ratio);
    this.canvas.style.width = this.width + 'px';
    this.canvas.style.height = this.height + 'px';
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    // The background is diffuse. Cache it at CSS resolution and keep particles sharp.
    this.sky.width = Math.max(1, this.width);
    this.sky.height = Math.max(1, this.height);
    const sky = this.sky.getContext('2d')!;
    const w = this.sky.width, h = this.sky.height;
    const portrait = w <= 1050 && h > w;
    const bg = sky.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#050d1b');
    bg.addColorStop(.64, '#12354a');
    bg.addColorStop(1, '#101b30');
    sky.fillStyle = bg;
    sky.fillRect(0, 0, w, h);
    this.curtain.width = w;
    this.curtain.height = Math.ceil(h * 0.62);
    const light = this.curtain.getContext('2d')!;
    for (let x = 0; x < w; x += 2) {
      const u = x / w;
      const y = h * (portrait ? .14 + .045 * Math.sin(u * 7.5) : .31 + .13 * Math.sin(u * 6.2));
      const glow = light.createLinearGradient(0, y - h * .14, 0, y + h * .025);
      glow.addColorStop(0, 'rgba(25,118,134,0)');
      glow.addColorStop(.83, 'rgba(35,177,169,.70)');
      glow.addColorStop(1, 'rgba(25,118,134,0)');
      light.fillStyle = glow;
      light.fillRect(x, 0, 2, this.curtain.height);
    }
  };
  focusAt(x: number, y: number, nearest = false) {
    const previous = this.index;
    let best = Infinity;
    this.index = -1;
    this.screen.forEach(([a, b, radius], i) => {
      if (!nearest && radius === 0) return;
      const d = (x * this.width - a) ** 2 + (y * this.height - b) ** 2;
      if (!nearest && d > Math.max(16, radius) ** 2) return;
      if (d < best) {
        best = d;
        this.index = i;
      }
    });
    return this.index >= 0 && this.index === previous;
  }
  reset() {
    this.motion.reset(this, performance.now());
    this.blur();
  }
  blur() {
    this.opened = false;
    this.index = -1;
  }
  private draw = (now: number) => {
    this.frame = requestAnimationFrame(this.draw);
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (document.hidden) return;
    const reduced = this.preference.matches;
    if (!reduced) this.time += dt;
    this.motion.advance(this, dt, now, reduced);
    this.amount = this.motion.shape.value;
    this.angle = this.motion.angle.value;
    this.scale = this.motion.scale.value;
    const w = this.width,
      h = this.height,
      c = this.ctx,
      mobile = w <= 1050 && w < h;
    const x = w * this.motion.centerFraction(w, h),
      base = h * (mobile ? 0.78 : 0.84),
      height = Math.min(h * (mobile ? 0.48 : 0.67), w * 1.26) * this.scale,
      radiusRatio = 0.38, radius = height * radiusRatio;
    c.drawImage(this.sky, 0, 0, w, h);
    c.globalAlpha = 0.74 + 0.25 * Math.sin(this.time * 1.23);
    c.drawImage(this.curtain, w * (0.018 * Math.sin(this.time * 0.47) - 0.025),
      h * 0.009 * Math.sin(this.time * 0.61), w * 1.05, this.curtain.height);
    c.globalAlpha = 1;
    for (const [sx, sy, s] of this.stars) {
      c.fillStyle = '#bacddc';
      c.fillRect(sx * w, sy * h, s, s);
    }
    const co = Math.cos(this.angle),
      si = Math.sin(this.angle),
      m = this.amount;
    // Apply pitch after yaw about the tree centre. Y is in tree heights and Z in radii.
    const cosPitch = Math.cos(this.motion.tilt.value), sinPitch = Math.sin(this.motion.tilt.value);
    const tiltedY = (y: number, z: number) => .5 + (y - .5) * cosPitch - z * radiusRatio * sinPitch;
    const tiltedZ = (y: number, z: number) => z * cosPitch + (y - .5) * sinPitch / radiusRatio;
    const entrance = this.motion.entrance;
    const head = spiralHeight(entrance);
    const drawRibbon = (front: boolean) => {
      if (entrance >= 1) return;
      c.save();
      c.globalCompositeOperation = 'lighter';
      // Send the far half behind the foliage and the near half across its face.
      c.fillStyle = '#ffde9d';
      for (const [s, seed, grain] of this.entranceSparks) {
        const age = (entrance - .285 * s) / .32;
        if (age <= 0 || age >= 1) continue;
        const a = (.52 - s) * Math.PI * 2 - .11 * age - this.angle;
        const depth = Math.sin(a);
        if ((depth >= 0) !== front) continue;
        const ring = radius * (1.15 + .12 * seed + .09 * age);
        c.globalAlpha = Math.sin(Math.PI * age) * (.32 + .62 * grain) * (1 - m);
        const size = .8 + grain * 1.25;
        c.fillRect(x + ring * Math.cos(a), base - (.012 + .09 * age * grain + .055 * depth) * height, size, size);
      }
      for (const lane of [2, 0]) {
        const lead = head - (lane ? .058 * Math.min(1, Math.max(0, (1 - head) / .26)) : 0);
        const tail = lane ? .17 : .24;
        const color = lane ? '#92dcff' : '#ffd393';
        c.strokeStyle = c.fillStyle = color;
        c.lineCap = 'round';
        let lastX = 0, lastY = 0, started = false;
        for (let i = 0; i <= 80; i++) {
          const fraction = i / 80, u = lead - tail * (1 - fraction);
          if (u < 0 || u > 1) continue;
          const [rx, ry, rz] = ribbonPoint(u, lane);
          const sx = x + (rx * co + rz * si) * radius / 1.85;
          const sy = base - (ry + 2.36) * height / 4.98 - (rz * co - rx * si) * height * .052;
          if (started && ((rz * co - rx * si >= 0) === front)) {
            c.globalAlpha = .12 + .86 * fraction * fraction;
            c.lineWidth = Math.max(1, height * (.002 + .0045 * fraction));
            c.beginPath(); c.moveTo(lastX, lastY); c.lineTo(sx, sy); c.stroke();
            if (i % 2 === 0) {
              const [seed, grain] = this.entranceSparks[i + lane];
              const offset = height * (.004 + (1 - fraction) * .027);
              c.fillStyle = color;
              c.fillRect(sx + (seed - .5) * offset * 2, sy + (grain - .5) * offset, 1 + grain, 1 + grain);
            }
            if (i === 80) {
              const size = Math.max(4, height * .024);
              const halo = c.createRadialGradient(sx, sy, 0, sx, sy, size);
              halo.addColorStop(0, '#fff8e4'); halo.addColorStop(.23, color); halo.addColorStop(1, 'transparent');
              c.fillStyle = halo;
              c.fillRect(sx - size, sy - size, size * 2, size * 2);
            }
          }
          lastX = sx; lastY = sy; started = true;
        }
      }
      c.restore();
    };
    for (let i = 0; i < this.ornaments.length; i++) {
      const [gx, gy, gz] = this.ornaments[i];
      const weight = this.focusWeights[i].step(+(this.index === i), reduced ? 29 : 10, dt);
      this.ornamentDepth[i] = tiltedZ(gy, gz * co - gx * si) * (1 - weight) + 2 * weight;
    }
    this.ornamentOrder.sort((a, b) => this.ornamentDepth[a] - this.ornamentDepth[b]);
    const drawOrnament = (i: number) => {
      const [gx, gy, gz] = this.ornaments[i], depth = this.ornamentDepth[i];
      const weight = this.focusWeights[i].value;
      const perspective = 1 / (1 - .16 * depth * (1 - weight));
      const px = x + (gx * co + gz * si) * radius * perspective * (1 + m * 0.5) * (1 - weight);
      const py =
        base -
        (.5 + (tiltedY(gy, gz * co - gx * si) - .5) * perspective) * height * (1 - weight) -
        height * 0.54 * weight +
        Math.sin(this.time + i) * 3 * (1 - weight);
      const arrival = this.index === i ? 1 : ornamentArrival(head, gy);
      const s = height * perspective * (0.058 + 0.122 * weight) * arrival;
      this.screen[i] = [px, py, arrival > .01 ? s * .58 : 0];
      if (arrival === 0) return;
      c.save();
      c.globalAlpha = Math.min(1, .85 + .23 * depth);
      c.translate(px, py);
      c.rotate(0.12 * i - 0.2);
      const lift = this.lidWeights[i].step(+(this.opened && this.index === i), reduced ? 36 : 14, dt);
      if (i >= this.giftCount) {
        const radius = s * (.27 + .23 * weight);
        const enamel = c.createRadialGradient(-radius*.3,-radius*.45,0,0,0,radius);
        enamel.addColorStop(0, '#fff1c9');
        enamel.addColorStop(.42, ['#cb8664','#87c7c0','#bc9662'][(i-this.giftCount)%3]);
        enamel.addColorStop(1, '#69534c');
        c.fillStyle = enamel;
        for (const side of [0, 1]) {
          c.beginPath();
          c.arc(0, -side * radius * lift, radius, side * Math.PI, (side + 1) * Math.PI);
          c.fill();
        }
        c.restore();
        return;
      }
      c.fillStyle = ['#a24451', '#2b5870', '#9c7456', '#438184'][i];
      c.fillRect(-s / 2, -s / 2, s, s);
      c.fillStyle = '#ecd097';
      c.fillRect(-s * 0.07, -s * 0.5, s * 0.14, s);
      c.fillRect(-s * 0.5, -s * 0.25, s, s * 0.12);
      c.translate(s * 0.48 * lift, -s * 0.78 * lift);
      c.rotate(-0.35 * lift);
      c.fillStyle = ['#ab5c63', '#42758b', '#b48b67', '#5a9893'][i];
      c.fillRect(-s * 0.55, -s * 0.56, s * 1.1, s * 0.19);
      c.fillStyle = '#ecd097';
      c.fillRect(-s * 0.07, -s * 0.56, s * 0.14, s * 0.19);
      c.restore();
    };
    for (const i of this.ornamentOrder) if (this.ornamentDepth[i] < 0) drawOrnament(i);
    drawRibbon(false);
    for (const [px, py, pz, ax, ay, phase, v] of this.dots) {
      const dx =
        (px * co + pz * si) * (1 - m) + (ax * co + Math.cos(phase) * si + 0.08 * Math.sin(this.time * 0.4 + phase)) * m;
      const dy = py * (1 - m) + ay * m;
      const arrival = entrance === 1 ? 1 : branchGrowth(head, py, Math.atan2(pz, px));
      if (arrival === 0) continue;
      c.fillStyle = v > 0.83 ? '#f6d294' : v > 0.62 ? '#ccecfb' : '#80b7a2';
      const radialScale = .12 + .88 * arrival;
      const z = ((pz * co - px * si) * (1 - m) + (Math.cos(phase) * co - ax * si) * m) * radialScale;
      const y = dy - .024 * (1 - arrival);
      const depth = tiltedZ(y, z);
      const perspective = 1 / (1 - .16 * depth);
      const size = (1 + v * 1.2) * perspective;
      c.globalAlpha = Math.min(1, (.4 + v * .6) * (.85 + .25 * depth)) * Math.min(1, arrival * 11);
      c.fillRect(x + dx * radius * radialScale * perspective, base - (.5 + (tiltedY(y, z) - .5) * perspective) * height, size, size);
    }
    drawRibbon(true);
    const crownY = base - (.5 + (tiltedY(1, 0) - .5) / (1 - .16 * tiltedZ(1, 0))) * height;
    const flare = crownFlare(entrance);
    if (flare > 0) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = '#ffe5ad';
      for (const [s, seed, grain] of this.entranceSparks) {
        const age = (entrance - .715 - .065 * grain) / .214;
        if (age <= 0 || age >= 1) continue;
        const a = Math.floor(seed * 8) * Math.PI / 4 + .19;
        const dist = height * (.012 + .123 * s) * age * (2 - age);
        c.globalAlpha = Math.sin(age * Math.PI) * (.36 + .42 * grain);
        c.fillRect(x + Math.cos(a) * dist, crownY - height * .015 - Math.sin(a) * dist, 1 + grain, 1 + grain);
      }
      c.restore();
    }
    c.globalAlpha = crownArrival(entrance);
    c.fillStyle = '#f8d59b';
    c.font = Math.round(height * (.12 + .045 * flare)) + 'px Georgia';
    c.textAlign = 'center';
    c.fillText('✧', x, crownY + height * 0.026);
    c.globalAlpha = 1;
    for (const i of this.ornamentOrder) if (this.ornamentDepth[i] >= 0) drawOrnament(i);
    if (this.snow) {
      const count = Math.min(this.coarse.matches ? 260 : this.snowfall.length, Math.round(85 + w*h/2800));
      for (let i = 0; i < count; i++) {
        const [sx, sy, depth, phase] = this.snowfall[i];
        const size = 1.7 + 4.2 * depth * depth;
        const drift = this.time * (4 + 9 * depth) + (3 + 9 * depth) * Math.sin(this.time * .7 + phase);
        const x = ((sx + 1) * (w + 12) + drift) % (w + 12) - 6;
        const y = (sy * (h + 12) + this.time * (17 + 44 * depth)) % (h + 12) - 6;
        c.globalAlpha = .54 + .32 * depth;
        c.drawImage(this.snowSprite, x, y, size, size);
      }
      c.globalAlpha = 1;
    }
    this.motion.presented();
  };
  dispose() {
    cancelAnimationFrame(this.frame);
    window.removeEventListener('resize', this.resize);
    this.canvas.remove();
  }
}
