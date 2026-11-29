// Exact critically damped spring. Retargeting preserves velocity, including midway through a reversal.
export class DampedValue {
  value: number;
  velocity = 0;
  constructor(value = 0) {
    this.value = value;
  }
  step(target: number, rate: number, dt: number) {
    const delta = this.value - target;
    const impulse = this.velocity + rate * delta;
    const decay = Math.exp(-rate * dt);
    this.value = target + (delta + impulse * dt) * decay;
    this.velocity = (this.velocity - rate * impulse * dt) * decay;
    return this.value;
  }
}

interface MotionTarget {
  yaw: number;
  pitch: number;
  zoom: number;
  scatter: boolean;
  auto: boolean;
  tracking: boolean;
  focused: boolean;
}

const pitchLimit = 0.35;

export class SceneMotion {
  entrance = 0;
  private entranceStart?: number;
  private entranceBase = 0;
  onEntranceFrame?: (progress: number) => void;
  readonly angle = new DampedValue();
  readonly tilt = new DampedValue();
  readonly scale = new DampedValue(1);
  readonly shape = new DampedValue();
  palmOpen = false;
  uiHidden = false;
  private composition = new DampedValue(1);
  private lastCenter = -1;
  onCenter?: (x: number) => void;
  centerFraction(w: number, h: number) {
    const x = h > w ? (w <= 1050 ? 0.5 : 0.645) : 0.5 + 0.145 * this.composition.value;
    if (x !== this.lastCenter && this.onCenter) {
      this.lastCenter = x;
      this.onCenter(x);
    }
    return x;
  }
  private spin = new DampedValue();
  private coast = 0;
  private coastDecay = 6.4;
  private handTail = 0;
  private held = false;
  private resumeAt = 0;

  resumeEntrance(now: number) {
    this.entranceStart = now;
    this.entranceBase = this.entrance;
  }

  pauseEntrance() {
    this.entranceStart = undefined;
  }

  presented() {
    this.onEntranceFrame?.(this.entrance);
    if (this.entrance === 1) this.onEntranceFrame = undefined;
  }

  hold() {
    this.held = true;
    this.coast = 0;
    this.handTail = 0;
  }
  release(speed: number, now: number) {
    this.held = false;
    // A flick carries farther and brakes more gradually than a precision drag.
    const launch = 4.2 * Math.tanh(speed / 4.2);
    const strength = Math.min(1, Math.abs(launch) / 2);
    this.coast = launch * strength;
    this.coastDecay = 6.4 - 2.6 * strength;
    this.resumeAt = now + 850 + 400 * strength;
  }
  turn(view: MotionTarget, yaw: number, pitch: number) {
    view.yaw += yaw;
    view.pitch = Math.max(-pitchLimit, Math.min(pitchLimit, view.pitch + pitch));
  }
  turnHand(view: MotionTarget, delta: number, pitch = 0) {
    if (this.held || view.focused || (delta === 0 && pitch === 0)) return;
    if (Math.abs(delta) > .012) this.coast = 0;
    this.turn(view, delta, pitch);
    // Deliver most of the stroke immediately and ease the remaining angle into
    // place across render frames. No extra rotation is added at the endpoint.
    this.handTail = Math.max(-.32, Math.min(.32, this.handTail + .30 * delta));
  }
  reset(view: MotionTarget, now: number) {
    // Find the nearest equivalent front view even after several full revolutions.
    view.yaw = Math.round(this.angle.value / (Math.PI * 2)) * Math.PI * 2;
    view.pitch = 0;
    view.zoom = 1;
    this.handTail = 0;
    this.release(0, now);
    this.resumeAt = now + 1250;
  }
  advance(view: MotionTarget, dt: number, now: number, reduced: boolean) {
    if (reduced) this.entrance = 1;
    if (this.entrance < 1) {
      if (this.entranceStart === undefined) this.resumeEntrance(now);
      const visibleMs = Math.max(0, now - this.entranceStart!);
      this.entrance = Math.min(1, this.entranceBase + visibleMs / 1800);
    }
    const inset = this.uiHidden ? 0 : 1;
    if (this.composition.value !== inset) {
      const offset = this.composition.step(inset, 9, dt);
      if (reduced || Math.abs(inset - offset) < 0.0001) {
        this.composition.value = inset;
        this.composition.velocity = 0;
      }
    }
    if (reduced || view.focused) this.coast = this.handTail = 0;
    const drag = Math.exp(-this.coastDecay * dt);
    view.yaw += (this.coast * (1 - drag)) / this.coastDecay;
    this.coast *= drag;
    this.handTail *= Math.exp(-5.2 * dt);
    const palmSky = view.scatter && this.palmOpen;
    const drift = (this.entrance === 1 || view.scatter) && view.auto && !this.held && !view.focused && now >= this.resumeAt &&
      (!view.tracking || palmSky);
    view.yaw += this.spin.step(drift ? 0.049 : 0, 6.2, dt) * dt;
    // Inference sends unevenly spaced targets. Carry angular velocity through
    // the intervening render frames, including when the hand stops or reverses.
    const followingHand = view.tracking || Math.abs(this.handTail) > .001;
    const response = this.held ? 39 : followingHand ? (reduced ? 46 : 30) : reduced ? 34 : 14;
    this.angle.step(view.yaw - this.handTail, response, dt);
    const tilt = this.tilt.step(view.pitch, response, dt);
    // Releasing a fast drag changes the spring rate while it still carries velocity.
    if (Math.abs(tilt) > pitchLimit) {
      this.tilt.value = Math.sign(tilt) * pitchLimit;
      this.tilt.velocity = 0;
    }
    this.scale.step(view.zoom, view.tracking || this.held ? 34 : reduced ? 36 : 16, dt);
    this.shape.step(+view.scatter, reduced ? 26 : view.scatter ? 6.9 : 8.8, dt);
  }
}

// Ornaments follow the same rising front as their supporting branches.
export function ornamentArrival(head: number, height: number) {
  const t = Math.min(1, Math.max(0, (head - height - .045) / .17));
  return t * t * (3 - 2 * t);
}

export function crownArrival(progress: number) {
  const t = Math.min(1, Math.max(0, (progress - .695) / .09));
  return t * t * (3 - 2 * t);
}

export const firWindGLSL = `
  vec3 firWind(vec3 p,float time){
    float edge=smoothstep(.08,1.45,length(p.xz))*.017+.004;
    float gust=sin(time*.71+p.y*1.52+p.z*.65)*.74+sin(time*1.03+p.x*2.2)*.26;
    return vec3(edge*gust,edge*.48*sin(time*.78+p.y*1.4+p.x*1.2),edge*.54*gust);
  }`;
