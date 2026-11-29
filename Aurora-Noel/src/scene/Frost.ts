import * as T from 'three';
import { branchGrowthGLSL } from './spiral';
import { firWindGLSL } from './motion';
import { seeded, cloud, firLightGLSL, type Dot } from './particles';

interface Shoot {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  length: number;
  frost: number;
  tone: number;
  taper: number;
}

export const TREE_PARTICLES = 36000;

// A single skeleton anchors the blades and the glitter on their outer shoots.
export function makeFir() {
  const random = seeded(251224);
  const shoots: Shoot[] = [];
  const tiers = 24;
  for (let level = 0; level < tiers; level++) {
    const t = level / tiers;
    const branchCount = 7 + Math.round(13 * (1 - t));
    for (let b = 0; b < branchCount; b++) {
      const angle = (b * 2 * Math.PI) / branchCount + level * 2.39996 + (random() - 0.5) * 0.16;
      const dx = Math.cos(angle),
        dz = Math.sin(angle);
      const length = (1 - t) ** 0.87 * (1.54 + 0.38 * random());
      const levelY = -2.34 + 4.98 * t + (random() - 0.5) * 0.095;
      const dip = (0.15 + 0.21 * random()) * (1 - 0.65 * t);
      const lift = (0.08 + 0.2 * random()) * (1 - 0.55 * t);
      const bend = (random() - 0.5) * 0.2,
        snowPatch = random();
      const heightAt = (u: number) =>
        levelY + 0.22 * (1 - u) ** 2 - dip * Math.sin(Math.PI * u) + lift * u * u;
      const sideShoots = 7 + Math.floor(5 * (1 - t));
      for (let k = 0; k < sideShoots; k++) {
        for (const side of [-1, 1]) {
          const u = 0.1 + (0.88 * (k + random() * 0.4)) / sideShoots;
          const sideAngle = angle + side * (0.47 + 0.45 * (1 - u)) + bend * u;
          const len = length * (0.032 + 0.3 * (1 - u) ** 0.64) * (0.83 + 0.31 * random());
          shoots.push({
            x: length * u * dx - dz * bend * u * u,
            z: length * u * dz + dx * bend * u * u,
            y: heightAt(u),
            dx: Math.cos(sideAngle),
            dz: Math.sin(sideAngle),
            dy: 0.15 + 0.42 * u + 0.21 * random(),
            length: len,
            frost: 0.06 + 0.85 * snowPatch + 0.09 * random(),
            tone: 0.75 + 0.16 * Math.cos(angle + 0.5),
            taper: 0.6 + 0.4 * (1 - t),
          });
        }
      }
    }
  }

  const passes = 10,
    vertexCount = shoots.length * passes * 2 * 3;
  const pos = new Float32Array(vertexCount * 3),
    col = new Float32Array(pos.length);
  const release = new Uint8Array(vertexCount);
  const pine = new T.Color('#194437'),
    spruce = new T.Color('#509680'),
    ice = new T.Color('#cceee4');
  const base = new T.Color(),
    tip = new T.Color();
  let v = 0;
  // Interleave all branch tiers in every pass so reducing drawRange preserves the silhouette.
  for (let pass = 0; pass < passes; pass++) {
    for (const s of shoots) {
      for (const side of [-1, 1]) {
        const u = (pass * 0.61803398875 + random() * 0.095) % 1;
        const along = s.length * u;
        const x = s.x + s.dx * along,
          z = s.z + s.dz * along;
        const y = s.y + s.dy * along + 0.03 * u * u;
        const len = (0.056 + 0.115 * (1 - u)) * (0.66 + 0.57 * random()) * s.taper;
        const width = (0.004 + 0.007 * (1 - u)) * s.taper;
        const axial = (0.39 + 0.28 * random()) * len,
          lateral = side * len * (0.52 + 0.22 * random());
        const ex = x + s.dx * axial - s.dz * lateral,
          ez = z + s.dz * axial + s.dx * lateral;
        const ey = y + len * (0.43 + 0.51 * random());
        base
          .copy(pine)
          .lerp(spruce, s.frost * 0.46)
          .multiplyScalar(s.tone);
        tip
          .copy(spruce)
          .lerp(ice, Math.min(1, s.frost * (0.26 + 0.85 * u)) * (0.65 + 0.35 * random()))
          .multiplyScalar(0.58 + s.tone * 0.52);
        const threshold = Math.round(
          255 *
            ((0.44 * (s.y + 2.34)) / 5.2 +
              0.56 * (0.5 + 0.5 * Math.sin(s.x * 9 + s.z * 11 + pass * 2.4))),
        );
        release.fill(threshold, v / 3, v / 3 + 3);
        pos.set(
          [
            x - s.dz * width,
            y - width * 0.4,
            z + s.dx * width,
            x + s.dz * width,
            y + width * 0.4,
            z - s.dx * width,
            ex,
            ey,
            ez,
          ],
          v,
        );
        col.set([base.r, base.g, base.b, base.r, base.g, base.b, tip.r, tip.g, tip.b], v);
        v += 9;
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  geo.setAttribute('releasePhase', new T.BufferAttribute(release, 1, true));
  const foliage = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: true,
    }),
  );
  foliage.material.forceSinglePass = true;
  foliage.renderOrder = -4;
  const windTime = { value: 0 },
    head = { value: 0 },
    opening = { value: 0 };
  foliage.material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = windTime;
    shader.uniforms.head = head;
    shader.uniforms.opening = opening;
    shader.vertexShader = [
      'uniform float windTime,opening,head; attribute float releasePhase; varying float visibility;',
      firWindGLSL,
      branchGrowthGLSL,
      firLightGLSL,
      shader.vertexShader.replace(
        '#include <color_vertex>',
        '#include <color_vertex>\nvColor.rgb*=firLight(position);',
      ).replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed+=firWind(position,windTime);
        visibility=1.-smoothstep(releasePhase*.42,releasePhase*.42+.34,opening);
        if(head<1.28){
          float height=clamp((position.y+2.36)/5.,0.,1.);
          float grow=branchGrowth(head,height,position.xz);
          transformed.xz*=.12+.88*grow;
          transformed.y-=.12*(1.-grow);
          // A narrow reveal edge keeps each emerging needle solid as its branch extends.
          visibility*=smoothstep(.005,.075,grow);
        }`,
      ),
    ].join('\n');
    shader.fragmentShader =
      'varying float visibility;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      if(visibility<.055)discard;
      diffuseColor.a*=visibility;`,
      );
  };

  const palette = ['#609c86', '#8bc8b4', '#bce2da', '#e1f5ff', '#dfbb82', '#f9d9a4'].map(
    (c) => new T.Color(c),
  );
  const dots: Dot[] = [];
  for (let i = 0; i < TREE_PARTICLES; i++) {
    const s = shoots[Math.floor(random() * shoots.length)];
    const u = Math.sqrt(random()),
      off = (random() - 0.5) * (0.026 + 0.093 * (1 - u)) * s.taper;
    const along = s.length * u + Math.abs(off) * 0.68;
    const frostiness = s.frost * (0.4 + 0.65 * u),
      roll = random();
    const color =
      roll > 0.96
        ? 5
        : roll > 0.86
          ? 4
          : frostiness + random() * 0.62 > 0.88
            ? 3
            : frostiness > 0.55
              ? 2
              : roll > 0.38
                ? 1
                : 0;
    dots.push([
      s.x + s.dx * along - s.dz * off,
      s.y + along * s.dy + 0.034 * u * u + Math.abs(off) * 0.71,
      s.z + s.dz * along + s.dx * off,
      palette[color],
      0.011 + random() ** 2 * 0.037 + (color === 3 ? 0.015 : color === 5 ? 0.013 : 0),
    ]);
  }
  return { foliage, windTime, opening, head, particles: cloud(dots, random, 'frost') };
}

export function fairyLights() {
  const r = seeded(2281),
    dots: Dot[] = [];
  const amber = new T.Color('#ffc776').multiplyScalar(1.85),
    champagne = new T.Color('#ffebc3').multiplyScalar(1.9);
  const blue = new T.Color('#abe4ff').multiplyScalar(1.75);
  for (let i = 0; i < 880; i++) {
    const t = 1 - Math.sqrt(r()),
      a = r() * Math.PI * 2;
    const edge = (1 - t) ** 0.87 * (1.38 + 0.49 * r());
    const col = r() < 0.32 ? blue : r() > 0.56 ? champagne : amber;
    dots.push([Math.cos(a) * edge, -2.3 + t * 4.94, Math.sin(a) * edge, col, 0.025 + r() ** 4 * 0.21]);
  }
  return cloud(dots, r, 'glint');
}
