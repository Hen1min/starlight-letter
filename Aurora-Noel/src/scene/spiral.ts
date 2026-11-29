// The solid ribbons, their travelling lights and the Canvas scene share these paths.
const tau = Math.PI * 2;
export function ribbonPoint(u: number, lane: number) {
  const blue = lane >= 2;
  const angle = u * tau * (blue ? 2.6 : 3.25) + (blue ? 2.6 : .4);
  const twist = u * 26 + lane * 2;
  const radius = (1 - u) ** .91 * 2.23 + .075 + Math.sin(twist) * .047;
  return [Math.cos(angle) * radius, -2.36 + 4.98 * u + Math.cos(twist) * .037, Math.sin(angle) * radius] as const;
}

export const ribbonGLSL = `
  vec3 orbit(float u,float lane){
    float blue=step(1.5,lane),a=u*6.283185*mix(3.25,2.6,blue)+mix(.4,2.6,blue);
    float twist=u*26.+lane*2.;
    float radius=pow(max(0.,1.-u),.91)*2.23+.075+sin(twist)*.047;
    return vec3(cos(a)*radius,-2.36+4.98*u+cos(twist)*.037,sin(a)*radius);
  }`;

function smooth(x: number) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

// Cubic Hermite keyframes: adjacent segments share the same velocity at each cut.
function keyframe(t: number, start: number, end: number, from: number, to: number, inSpeed: number, outSpeed: number) {
  const span = end - start, u = (t - start) / span, v = 1 - u;
  return from + (to - from) * u * u * (3 - 2 * u) + span * u * v * (v * inSpeed - u * outSpeed);
}

// Ease off the foot, sweep upwards, then let the tail clear the star as the head brakes.
export function spiralHeight(progress: number) {
  if (progress <= .23) return keyframe(progress, 0, .23, 0, .17, 0, 1.5);
  if (progress <= .71) return keyframe(progress, .23, .71, .17, 1, 1.5, 1.27);
  return keyframe(progress, .71, 1, 1, 1.30, 1.27, 0);
}

export function branchGrowth(head: number, height: number, azimuth: number) {
  const phase = azimuth - (.4 + height * tau * 3.25);
  const start = height + .025 + .06 * (1 - Math.cos(phase));
  return smooth((head - start) / .13);
}

export const branchGrowthGLSL = `
  float branchGrowth(float head,float height,vec2 radial){
    float azimuth=atan(radial.y,radial.x+.00001);
    float phase=azimuth-(.4+height*6.283185*3.25);
    float start=height+.025+.06*(1.-cos(phase));
    return smoothstep(start,start+.13,head);
  }`;

export function crownFlare(progress: number) {
  return smooth((progress - .705) / .085) * (1 - smooth((progress - .79) / .20));
}
