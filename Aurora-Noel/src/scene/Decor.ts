import * as T from 'three';
import { ribbonPoint } from './spiral';
import { giftShell } from './giftShell';
import { MAX_SNOW } from './detail';
import { DampedValue, ornamentArrival } from './motion';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cloud, seeded, northStar, type Dot } from './particles';

const gold = new T.Color('#ffcc82'),
  ice = new T.Color('#94deff'),
  pearl = new T.Color('#fff4d7');
export const TRAIL_PARTICLES = 18000;
function orbit(u: number, lane: number) {
  return new T.Vector3(...ribbonPoint(u, lane));
}

export function trails() {
  const rand = seeded(910),
    dots: Dot[] = [],
    stream: number[] = [];
  const amber = new T.Color('#dfa252'),
    cinereal = new T.Color('#62badb');
  for (let i = 0; i < TRAIL_PARTICLES; i++) {
    // Interleave the ground with both helices at every detail level.
    if (i % 6 === 0) {
      const a = rand() * Math.PI * 2,
        r = 1.14 + 0.95 * Math.sqrt(rand()) + Math.sin(a * 3) * 0.12;
      dots.push([
        Math.cos(a) * r,
        -2.47 + (rand() - 0.5) * 0.07,
        Math.sin(a) * r * 0.88,
        rand() > 0.27 ? gold : ice,
        0.009 + rand() ** 2 * 0.041,
      ]);
      stream.push(0, -1, 0.025 + rand() * 0.032);
      continue;
    }
    if (i % 7 === 1) {
      const loose = 0.018 + 0.2 * rand() ** 3;
      dots.push([
        (rand() - 0.5) * loose,
        (rand() - 0.5) * loose,
        (rand() - 0.5) * loose,
        rand() < 0.78 ? gold : ice,
        0.01 + rand() ** 4 * 0.057,
      ]);
      stream.push(rand(), -2, 0.009 + rand() * 0.005);
      continue;
    }
    const u = rand(),
      lane = Math.floor(rand() * 4),
      blue = lane >= 2,
      pos = orbit(u, lane);
    const sprayed = rand() ** 4,
      loose = 0.012 + 0.31 * sprayed;
    pos.x += (rand() - 0.5) * loose;
    pos.z += (rand() - 0.5) * loose;
    pos.y += (rand() - 0.5) * loose * 0.71;
    const c = blue
      ? rand() > 0.38
        ? ice
        : cinereal
      : rand() < 0.25
        ? pearl
        : rand() < 0.72
          ? gold
          : amber;
    dots.push([pos.x, pos.y, pos.z, c, 0.01 + rand() ** 2 * 0.036 + sprayed * 0.012]);
    stream.push(u, lane, rand() < 0.25 ? 0.022 + rand() * 0.012 : 0.002 + rand() * 0.004);
  }
  const obj = cloud(dots, rand, 'trail');
  obj.geometry.setAttribute('stream', new T.Float32BufferAttribute(stream, 3));
  return obj;
}
function wrappingPaper(base: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const c = canvas.getContext('2d')!;
  c.fillStyle = base;
  c.fillRect(0, 0, 192, 192);
  c.strokeStyle = 'rgba(238,203,146,.64)';
  c.lineWidth = 1.5;
  for (const [x, y, s] of [
    [46, 40, 16],
    [144, 51, 9],
    [149, 145, 17],
    [42, 141, 10],
  ]) {
    c.save();
    c.translate(x, y);
    c.beginPath();
    for (let n = 0; n < 6; n++) {
      c.moveTo(0, 0);
      c.lineTo(0, -s);
      c.moveTo(-s * 0.26, -s * 0.7);
      c.lineTo(0, -s * 0.46);
      c.lineTo(s * 0.26, -s * 0.7);
      c.rotate(Math.PI / 3);
    }
    c.stroke();
    c.restore();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function gift(size: number, bodyColor: string, cube: T.BoxGeometry, bodyShell: T.BoxGeometry, lidShell: T.BoxGeometry) {
  const group = new T.Group(),
    body = new T.MeshStandardMaterial({
      map: wrappingPaper(bodyColor),
      metalness: 0.26,
      roughness: 0.43,
    });
  const ribbon = new T.MeshStandardMaterial({
    color: '#e7bf7f',
    metalness: 0.56,
    roughness: 0.29,
    side: T.DoubleSide,
  });
  const shade = new T.MeshStandardMaterial({ color: '#b39568', metalness: 0.4, roughness: 0.36 });
  const lid = new T.Group();
  lid.name = 'lid';
  group.add(lid);
  const box = (w: number, h: number, d: number, y: number, mat: T.Material, parent = group) => {
    const m = new T.Mesh(cube, mat);
    m.scale.set(w, h, d);
    m.position.y = y;
    parent.add(m);
    return m;
  };
  const lining = new T.MeshStandardMaterial({ color: '#382936', roughness: 0.8 });
  const parcel = new T.Mesh(bodyShell, [body, ribbon, lining]);
  parcel.scale.set(.96, .87, .96);
  group.add(parcel);
  const cover = new T.Mesh(lidShell, [body, ribbon]);
  cover.scale.set(1.02, .16, 1.02);
  cover.position.y = .4;
  lid.add(cover);
  for (const sign of [-1, 1]) {
    const v: number[] = [],
      idx: number[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2,
        x = sign * (0.23 - 0.23 * Math.cos(a)),
        y = 0.51 + 0.17 * Math.sin(a) + 0.14 * (1 - Math.cos(a));
      const z = (0.07 * Math.sin(a) + 0.11 * (1 - Math.cos(a))) * sign;
      v.push(x, y, z - 0.085, x, y + 0.025, z + 0.085);
      if (i < 24) {
        const n = i * 2;
        idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    lid.add(new T.Mesh(g, ribbon));
  }
  box(0.14, 0.11, 0.14, 0.53, shade, lid);
  const motif = northStar(0.13);
  motif.position.set(0.28, -0.15, 0.484);
  group.add(motif);
  group.scale.setScalar(size);
  return group;
}

export class Decorations {
  group = new T.Group();
  gifts: T.Group[] = [];
  private homes: T.Vector3[] = [];
  private sizes: number[] = [];
  focus = -1;
  opened = false;
  private lids: T.Object3D[] = [];
  private lidWeights: DampedValue[] = [];
  private dest = new T.Vector3();
  private center = new T.Vector3();
  private focusWeights: DampedValue[] = [];
  private euler = new T.Euler();
  private face = new T.Quaternion();
  private cameraFacing = new T.Quaternion().setFromEuler(new T.Euler(0.18, -0.4, -0.045));
  private ballHomes: T.Vector3[] = [];
  private ballTargets: T.Vector3[] = [];
  readonly balls: T.InstancedMesh;
  readonly ballTops: T.InstancedMesh;
  readonly pickables: T.Object3D[];
  private ballSizes: number[] = [];
  private ballWeights: DampedValue[] = [];
  private ballLifts: DampedValue[] = [];
  private ballTransform = new T.Object3D();
  private matrix = new T.Matrix4();
  private ballPosition = new T.Vector3();
  private ballBlend = -1;
  private previousHead = -1;
  private accents = new T.Group();
  constructor() {
    const specs: [number, number, number, number, string][] = [
      [-2.22, -1.46, 0.65, 0.42, '#77333b'],
      [2.14, -1.54, 1.14, 0.54, '#103d57'],
      [1.85, 0.51, -0.22, 0.32, '#973e47'],
      [-1.73, 0.15, -0.28, 0.32, '#dfd6bf'],
      [0.85, -1.34, 1.56, 0.32, '#10636a'],
      [-1.04, -2.05, 1.3, 0.29, '#bca77a'],
      [0.93, 1.56, -0.4, 0.21, '#375b76'],
    ];
    const cube = new T.BoxGeometry(), bodyShell = giftShell(true), lidShell = giftShell(false);
    specs.forEach(([x, y, z, s, col], i) => {
      const g = gift(s, col, cube, bodyShell, lidShell);
      g.position.set(x, y, z);
      g.rotation.set(0.17 + i * 0.04, 0.41 + i * 0.57, Math.sin(i * 3 + 1) * 0.23);
      this.gifts.push(g);
      this.lids.push(g.getObjectByName('lid')!);
      this.lidWeights.push(new DampedValue());
      this.focusWeights.push(new DampedValue());
      this.homes.push(g.position.clone());
      this.sizes.push(s);
      this.group.add(g);
    });
    const r = seeded(95),
      sphere = new T.SphereGeometry(1, 24, 9, 0, 2 * Math.PI, Math.PI / 2, Math.PI / 2),
      balls = new T.InstancedMesh(
        sphere,
        new T.MeshStandardMaterial({ metalness: 0.5, roughness: 0.28, side: T.DoubleSide }),
        60,
      );
    const obj = new T.Object3D(),
      colors = ['#ce984c', '#a74746', '#7bbbcf', '#d6d3c4'];
    for (let i = 0; i < balls.count; i++) {
      const t = r(),
        a = r() * 6.283,
        rad = 1.78 * (1 - t) ** 0.85;
      obj.position.set(Math.cos(a) * rad, -2.29 + 4.72 * t, Math.sin(a) * rad);
      obj.scale.setScalar(0.033 + r() * 0.06);
      obj.updateMatrix();
      balls.setMatrixAt(i, obj.matrix);
      balls.setColorAt(i, new T.Color(colors[i % 4]));
    }
    // Fine gilded engraving across the baubles. Derivative-based filtering preserves the enamel at a distance.
    (balls.material as T.MeshStandardMaterial).onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 globe;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nglobe=position;',
        );
      shader.fragmentShader =
        'varying vec3 globe;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        float latitude=normalize(globe).y;
        float motif=abs(abs(latitude+.08)-.16);
        float line=1.-smoothstep(.008,.015+fwidth(latitude)*1.25,motif);
        float loom=cos(atan(globe.z,globe.x)*10.);
        float diamond=abs(abs(latitude+.08)*8.+abs(loom)-.83);
        float foil=max(.75*line,.65*(1.-smoothstep(.035,.08+fwidth(diamond),diamond)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.62,.27),foil*.78);`,
        );
    };
    this.balls = balls;
    const caps = new T.InstancedMesh(
      new T.SphereGeometry(1, 24, 9, 0, 2 * Math.PI, 0, Math.PI / 2),
      balls.material, balls.count,
    );
    this.ballTops = caps;
    caps.instanceColor = balls.instanceColor;
    this.group.add(balls, caps);
    this.pickables = [...this.gifts, balls, caps];
    for (let i = 0; i < balls.count; i++) {
      balls.getMatrixAt(i, this.matrix);
      caps.setMatrixAt(i, this.matrix);
      this.ballSizes.push(this.matrix.getMaxScaleOnAxis());
      this.ballWeights.push(new DampedValue());
      this.ballLifts.push(new DampedValue());
      this.ballHomes.push(new T.Vector3().setFromMatrixPosition(this.matrix));
      this.ballTargets.push(new T.Vector3((r() - 0.5) * 8, (r() - 0.5) * 5, (r() - 0.5) * 5));
    }
    // Raycasting also checks these bounds. Include both the scattered and
    // focused positions rather than caching the first pose's bounding sphere.
    for (const half of [balls, caps]) {
      half.frustumCulled = false;
      half.boundingSphere = new T.Sphere(new T.Vector3(), 12);
    }
    const crystals = new T.InstancedMesh(
      new T.OctahedronGeometry(1),
      new T.MeshPhysicalMaterial({
        color: '#b9e6f8',
        roughness: 0.17,
        metalness: 0.38,
        clearcoat: 1,
        flatShading: true,
      }),
      12,
    );
    for (let i = 0; i < crystals.count; i++) {
      const h = r(),
        a = i * 2.4,
        rad = (1 - h) * 1.72 + 0.22;
      obj.position.set(Math.cos(a) * rad, -2.1 + h * 4.6, Math.sin(a) * rad);
      obj.scale.set(0.048, 0.106, 0.048);
      obj.rotation.set(0.16, a, 0.2);
      obj.updateMatrix();
      crystals.setMatrixAt(i, obj.matrix);
    }
    this.accents.add(crystals);
    this.group.add(this.accents);
    const flakes: T.BufferGeometry[] = [];
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4,
        t = r(),
        rad = (1 - t) * 1.65 + 0.55 + r() * 0.45;
      const origin = new T.Vector3(Math.cos(a) * rad, -2 + 4.25 * t, Math.sin(a) * rad);
      if (i % 3 !== 0) {
        const m = northStar(0.065 + r() * 0.07);
        m.position.copy(origin);
        m.rotation.z = r() * 0.4;
        this.accents.add(m);
        continue;
      }
      const pts: number[] = [],
        s = 0.08 + r() * 0.1;
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + 0.19,
          dx = Math.cos(a),
          dy = Math.sin(a);
        pts.push(0, 0, 0, s * dx, s * dy, 0);
        for (const q of [-1, 1])
          pts.push(
            s * 0.52 * dx,
            s * 0.52 * dy,
            0,
            s * (0.79 * dx + q * 0.24 * dy),
            s * (0.79 * dy - q * 0.24 * dx),
            0,
          );
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
      g.translate(origin.x, origin.y, origin.z);
      flakes.push(g);
    }
    const merged = mergeGeometries(flakes);
    flakes.forEach((g) => g.dispose());
    this.accents.add(new T.LineSegments(merged, new T.LineBasicMaterial({ color: '#c9edff' })));
  }
  update(time: number, dt: number, mix: number, root: T.Group, reduced: boolean, head: number) {
    root.updateWorldMatrix(true, false);
    this.center.set(0, 0.08, 3.15);
    root.worldToLocal(this.center);
    this.face.copy(root.quaternion).invert();
    const moving = Math.abs(mix - this.ballBlend) > .001 || this.previousHead !== head;
    if (this.previousHead !== head) {
      const arrival = ornamentArrival(head, .67);
      this.accents.visible = arrival > .001;
      this.accents.scale.setScalar(arrival);
      this.accents.position.y = -2.36 * (1 - arrival);
      this.previousHead = head;
    }
    let changed = moving;
    if (moving) this.ballBlend = mix;
    this.ballHomes.forEach((home, i) => {
      const active = this.focus === this.gifts.length + i;
      const spring = this.ballWeights[i];
      if (!moving && !active && spring.value === 0) return;
      let weight = spring.step(+active, reduced ? 29 : 10, dt);
      if (!active && weight < .0001) spring.value = spring.velocity = weight = 0;
      const lift = this.ballLifts[i].step(+(active && this.opened), reduced ? 36 : 14, dt);
      const obj = this.ballTransform;
      this.ballPosition.lerpVectors(home, this.ballTargets[i], mix);
      obj.position.lerpVectors(this.ballPosition, this.center, weight);
      const arrival = active ? 1 : ornamentArrival(head, (home.y + 2.36) / 5);
      obj.position.y += .24 * (1 - arrival);
      obj.scale.setScalar(Math.max(.0001, arrival) * T.MathUtils.lerp(this.ballSizes[i], .43, weight));
      obj.quaternion.identity().slerp(this.face, weight);
      obj.updateMatrix();
      this.balls.setMatrixAt(i, obj.matrix);
      obj.translateY(.52 * weight * lift);
      obj.translateX(.13 * weight * lift);
      obj.rotateZ(-.26 * weight * lift);
      obj.updateMatrix();
      this.ballTops.setMatrixAt(i, obj.matrix);
      changed = true;
    });
    if (changed) this.balls.instanceMatrix.needsUpdate = this.ballTops.instanceMatrix.needsUpdate = true;
    this.face.multiply(this.cameraFacing);
    this.gifts.forEach((g, i) => {
      const active = i === this.focus;
      const lift = this.lidWeights[i].step(+(active && this.opened), reduced ? 36 : 14, dt);
      const lid = this.lids[i];
      lid.position.set(0.64 * lift, 0.86 * lift, -0.22 * lift);
      lid.rotation.z = -0.42 * lift;
      lid.rotation.x = -0.2 * lift;
      const weight = this.focusWeights[i].step(+active, reduced ? 29 : active ? 9.8 : 8.6, dt);
      this.dest.copy(this.homes[i]).multiplyScalar(1 + mix * 0.55);
      this.dest.y += Math.sin(time * 0.56 + i) * 0.066;
      const arc = reduced ? 0 : 4 * weight * (1 - weight);
      g.position.lerpVectors(this.dest, this.center, weight);
      g.position.y += arc * 0.23;
      g.position.z += arc * 0.19;
      const arrival = active ? 1 : ornamentArrival(head, (this.homes[i].y + 2.36) / 5);
      g.visible = arrival > .001;
      g.position.y += .34 * (1 - arrival);
      g.scale.setScalar(Math.max(.0001, arrival) * T.MathUtils.lerp(this.sizes[i], 0.93, weight));
      this.euler.set(
        0.17 + i * 0.04 + 0.033 * Math.sin(time * 0.38 + i),
        0.48 + i * 0.57 + Math.sin(time * 0.32 + i) * 0.25,
        Math.sin(i * 3 + 1) * 0.23 + 0.037 * Math.sin(time * 0.46 + i),
      );
      g.quaternion.setFromEuler(this.euler).slerp(this.face, weight);
    });
  }
}

export function snowField() {
  const r = seeded(11),
    dots: Dot[] = [];
  for (let i = 0; i < MAX_SNOW; i++) {
    // Interleave depths so reducing the draw range retains all three layers.
    const layer = i % 12;
    const z = layer < 6 ? -6 + 4 * r() : layer < 11 ? -2 + 5 * r() : 3 + 3.5 * r();
    dots.push([
      r(),
      r(),
      z,
      new T.Color('#d8eafa').multiplyScalar(.36 + .32 * r()),
      .022 + .040 * r() ** 2 + (layer === 11 ? .018 : 0),
    ]);
  }
  return cloud(dots, r, 'snow');
}

export function starHalo() {
  const canvas = document.createElement('canvas');
  const size = 256;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!,
    img = ctx.createImageData(size, size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (2 * i + 1) / size - 1,
        y = (2 * j + 1) / size - 1,
        r = Math.hypot(x, y);
      const core = Math.exp(-r * 16),
        halo = Math.exp(-r * r * 18);
      const cross = Math.exp(-Math.min(Math.abs(x), Math.abs(y)) * 68) * Math.exp(-r * 3.9);
      const diagonal =
        Math.exp(-Math.min(Math.abs(x - y), Math.abs(x + y)) * 84) * Math.exp(-r * 7);
      const k = (j * size + i) * 4;
      img.data[k] = 255;
      img.data[k + 1] = 202 + 49 * core;
      img.data[k + 2] = 134 + 96 * core;
      img.data[k + 3] =
        255 *
        Math.min(1, 1.4 * core + 0.14 * halo + 0.5 * cross + 0.29 * diagonal) *
        Math.max(0, 1 - r);
    }
  ctx.putImageData(img, 0, 0);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return new T.Sprite(
    new T.SpriteMaterial({ map: tex, depthWrite: false, blending: T.AdditiveBlending }),
  );
}

export function silkRibbons() {
  const group = new T.Group();
  for (let j = 0; j < 4; j++) {
    const path: T.Vector3[] = [];
    for (let i = 0; i <= 300; i++) path.push(orbit(i / 300, j));
    const blue = j >= 2,
      material = new T.MeshBasicMaterial({
        color: blue ? (j === 2 ? '#86dbff' : '#529ac2') : j === 0 ? '#ffe6b7' : '#e2ad68',
        transparent: true,
        opacity: 0.6,
        blending: T.AdditiveBlending,
        depthWrite: false,
      });
    const geometry = new T.TubeGeometry(
      new T.CatmullRomCurve3(path),
      300,
      j % 2 === 0 ? 0.0065 : 0.0035,
      5,
      false,
    );
    group.add(new T.Mesh(geometry, material));
  }
  return group;
}
export function groundGlow() {
  const mat = new T.ShaderMaterial({
    uniforms: { fade: { value: 1 }, entrance: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader:
      'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform float fade,entrance;void main(){
      vec2 p=(v-.5)*2.;float r=length(p),a=atan(p.y,p.x);
      float ring=0.;for(int i=0;i<3;i++){float n=float(i);float d=abs(r-(.61+n*.071+.022*sin(a*2.+n)+.014*cos(a*3.)));
        float core=1.-smoothstep(.0015,.0015+max(fwidth(r),.001),d);
        ring+=(exp(-d*126.)+.38*core)*(.40+.24*sin(a*3.+n));}
      float glow=exp(-pow((r-.68)/.19,2.))*.125+exp(-r*r*6.)*.09;
      if(entrance<.4){
        float arc=fract(a/6.283185+.52);
        float edge=entrance*3.5-arc+.018;
        ring*=smoothstep(-.055,.045,edge)*(1.+1.8*exp(-22.*abs(edge)));
        glow*=smoothstep(0.,.24,entrance);
      }
      gl_FragColor=vec4(vec3(1.,.60,.25)*(ring+glow),fade);
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(6.0, 6.0), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -2.49;
  return mesh;
}
