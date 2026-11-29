import * as T from 'three';
import { seeded } from './particles';

// The sky is an independently moving pair of curtains in viewport coordinates.
export function makeSky() {
  const material = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { time: { value: 0 }, aspect: { value: 1 }, portrait: { value: 0 } },
    vertexShader: 'varying vec2 uv0; void main(){uv0=uv;gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `
    varying vec2 uv0; uniform float time,aspect,portrait;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.545);}
    float noise(vec2 p){vec2 t=floor(p), f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(t),hash(t+vec2(1,0)),f.x),mix(hash(t+vec2(0,1)),hash(t+1.),f.x),f.y);}
    float curtain(vec2 uv,float line,float w,float drift){
      float d=uv.y-line;
      float fold=1.8*sin(uv.x*13.+drift*.8);
      float fil=.34+.66*noise(vec2(uv.x*155.+d*7.+fold,drift))*(.4+.6*noise(vec2(uv.x*47.+d*4.,2.)));
      return exp(-max(d,0.)/w+min(d,0.)*140.)*fil;
    }
    void main(){
      vec2 uv=uv0; float t=time*.32;
      vec3 c=mix(vec3(.002,.006,.018),vec3(.010,.032,.066),1.-uv.y);
      float v=(uv.x-.5)*min(1.12,aspect/1.65)+.5, line=.70+.14*sin(v*6.1+1.85+t*.13)+.095*sin(v*10.7+t*.15)+.023*sin(v*23.+t*.25)+.006*noise(vec2(v*43.,t));
      // Lift the middle folds over the star, leaving the curtains deeper at the sides.
      float crown=1.-smoothstep(.10,.48,abs(uv.x-.5));
      line=mix(line,.84+.40*(line-.70)+.095*crown,portrait);
      float intensity=.26+.74*smoothstep(.23,.85,v);
      intensity*=1.-portrait*(.10+.21*crown);
      float ripple=smoothstep(-.85,.92,sin(v*13.-time*1.35+.72*sin(v*8.+t)));
      float shimmer=.78+.91*ripple;
      c+=intensity*shimmer*vec3(.006,.225,.208)*curtain(uv,line,mix(.089,.068,portrait),t);
      c+=intensity*(.7+1.1*ripple)*vec3(.028,.078,.15)*curtain(uv,line-.021,.037,t+3.);
      float l2=.83+.18*sin(v*6.7+1.5-t*.12)+.047*sin(v*17.+t*.2);
      l2=mix(l2,.93+.29*(l2-.83)+.038*crown,portrait);
      float crest=.92+.35*sin(v*9.+time*.85);
      c+=crest*vec3(.016,.105,.168)*curtain(uv,l2,.075,8.+t);
      float n=noise(vec2(uv.x*6.,uv.y*13.+4.))*.64+noise(uv*29.)*.36;
      float mist=exp(-pow((uv.y-.23-.033*sin(v*13.))/.13,2.))*n;
      c+=vec3(.035,.075,.144)*mist*(1.-.22*portrait);
      float center=exp(-dot((uv-vec2(.65,.44))*vec2(aspect,1.),(uv-vec2(.65,.44))*vec2(aspect,1.))*9.);
      c+=vec3(.006,.016,.029)*center;
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;
  const scene = new T.Scene();
  scene.add(mesh);
  const camera = new T.Camera();
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthBuffer: false,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
  });
  let lastUpdate = -Infinity;
  return {
    texture: target.texture,
    resize(w: number, h: number, portrait: boolean) {
      const scale = Math.min(1, 1600 / w, 1024 / h);
      target.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
      material.uniforms.aspect.value = w / h;
      material.uniforms.portrait.value = +portrait;
      lastUpdate = -Infinity;
    },
    update(renderer: T.WebGLRenderer, time: number) {
      // Only the slow curtains and haze are cached. Stars, snowfall and the
      // interactive foreground are drawn in the native-resolution scene each frame.
      if (time - lastUpdate < 1 / 12) return;
      const previous = renderer.getRenderTarget();
      material.uniforms.time.value = time;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(previous);
      lastUpdate = time;
    },
    dispose() {
      target.dispose();
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

function hash(x: number, z: number) {
  let n = Math.sin(x * 153.9 + z * 329.2) * 43758.545;
  return n - Math.floor(n);
}
function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z);
  let u = x - i,
    v = z - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  return T.MathUtils.lerp(
    T.MathUtils.lerp(hash(i, j), hash(i + 1, j), u),
    T.MathUtils.lerp(hash(i, j + 1), hash(i + 1, j + 1), u),
    v,
  );
}
// Several projected alpine ridges, each with a jagged crest, lit triangular facets and haze.
export function mountains() {
  const verts: number[] = [],
    colors: number[] = [];
  const rock = new T.Color('#172b42'),
    slate = new T.Color('#425c77'),
    ice = new T.Color('#cbdbe7'),
    haze = new T.Color('#37516d'),
    col = new T.Color();
  // Perspective projection of a 2D height field. Side spurs descend from the
  // crest towards the viewer, with snow settling according to altitude and slope.
  for (let k = 0; k < 2; k++) {
    const nx = 510,
      nz = 42;
    const peaks =
      k === 0
        ? [
            [-48, 45, 12],
            [-37, 51, 15],
            [-29, 45, 8],
            [-13, 49, 8],
            [5, 50, 6],
            [25, 47, 10],
            [36, 49, 15],
            [48, 49, 11],
          ]
        : [
            [-49, 40, 6],
            [-31, 40, 7],
            [-18, 42, 5],
            [1, 45, 3],
            [29, 40, 7],
            [42, 38, 9],
          ];
    const alt = (x: number, z: number) => {
      const warp = noise(x * 0.18 + 3, z * 0.17) * 2.5 - 0.9,
        spine = noise(x * 0.37, z * 0.27) * 1.4;
      let h = 0;
      for (const [px, pz, top] of peaks) {
        const dx = x + warp - px,
          dz = z - pz;
        const bend = dx + dz * 0.37 * Math.sin(px);
        const dist = Math.sqrt((bend * 0.88) ** 2 + (dz * 0.88) ** 2);
        h = Math.max(h, top - dist * 0.84 - Math.abs(bend + dz * 0.65) * 0.15);
      }
      return (
        h +
        spine +
        noise(x * 0.83, z * 0.7) * 0.85 +
        noise(x * 2.3, z * 1.8) * 0.38 +
        noise(x * 5.3, z * 4.7) * 0.16
      );
    };
    const grid: { x: number; y: number; c: T.Color }[] = [];
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const z = 55 - j * 0.6,
          x = (i / nx - 0.5) * z * 2.65,
          y = alt(x, z);
        const dx = (alt(x + 0.12, z) - alt(x - 0.12, z)) / 0.24,
          dz = (alt(x, z + 0.12) - alt(x, z - 0.12)) / 0.24;
        const light = T.MathUtils.clamp((-0.7 * dx + 0.42 * dz + 0.72) / Math.hypot(dx, 1, dz), 0, 1);
        const crag = noise(x * 1.8, z * 1.3) * 0.5 + noise(x * 5, z * 4) * 0.32 + hash(i, j) * 0.18;
        const snow = T.MathUtils.clamp(
          (y - (k ? 3.6 : 5.5)) * 0.23 + (crag - 0.54) * 1.35 - Math.hypot(dx, dz) * 0.27,
          0,
          1,
        );
        col
          .copy(rock)
          .lerp(slate, light * 0.53 + crag * 0.13)
          .lerp(ice, snow * (0.24 + 0.7 * light))
          .lerp(haze, (k ? 0.06 : 0.24) + (55 - z) * 0.0025);
        grid.push({
          x: (i / nx) * 2 - 1,
          y: (0.139 + ((y - (k ? 4.8 : 3.0)) / z) * 0.66 - (55 - z) * 0.0027) * 2 - 1,
          c: col.clone(),
        });
      }
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i,
          b = a + 1,
          c = a + nx + 1,
          d = c + 1;
        for (const n of [a, b, c, b, d, c]) {
          const v = grid[n];
          verts.push(v.x, v.y, 0);
          colors.push(v.c.r, v.c.g, v.c.b);
        }
      }
    // Fill the silhouette below the near boundary down to the bottom of the view.
    for (let i = 0; i < nx; i++) {
      const a = grid[nz * (nx + 1) + i],
        b = grid[nz * (nx + 1) + i + 1];
      for (const [v, y] of [
        [a, a.y],
        [b, b.y],
        [a, -1],
        [b, b.y],
        [b, -1],
        [a, -1],
      ] as const) {
        verts.push(v.x, y, 0);
        colors.push(v.c.r, v.c.g, v.c.b);
      }
    }
  }
  // Near forest silhouettes rise through the mist at the foot of the mountains.
  const rand = seeded(1112);
  for (let i = 0; i < 480; i++) {
    const x = rand(),
      y = 0.055 + 0.036 * Math.sin(x * 15 + 1) + 0.013 * Math.sin(x * 46),
      h = 0.008 + rand() ** 3 * 0.024;
    const c = new T.Color('#10263a').multiplyScalar(0.7 + rand() * 0.4);
    for (let j = 0; j < 3; j++) {
      const w = h * (0.2 - j * 0.045),
        cy = y + h * j * 0.23;
      verts.push(
        x * 2 - 1 - w,
        cy * 2 - 1,
        0,
        x * 2 - 1,
        (cy + h * 0.59) * 2 - 1,
        0,
        x * 2 - 1 + w,
        cy * 2 - 1,
        0,
      );
      for (let t = 0; t < 3; t++) colors.push(c.r, c.g, c.b);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const mat = new T.ShaderMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec3 tint;void main(){tint=color;gl_Position=vec4(position,1.);}',
    fragmentShader:
      'varying vec3 tint; void main(){ gl_FragColor=vec4(tint,1.);\n#include <colorspace_fragment>\n}',
  });
  const mesh = new T.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -70;
  return mesh;
}

// Bake the static, procedurally generated ridges once; mobile frames only sample a quad.
export function mountainBackdrop(renderer: T.WebGLRenderer) {
  const terrain = mountains(),
    scene = new T.Scene();
  scene.add(terrain);
  const target = new T.WebGLRenderTarget(1800, 880, { depthBuffer: false });
  const prev = renderer.getRenderTarget(),
    color = renderer.getClearColor(new T.Color()),
    alpha = renderer.getClearAlpha();
  renderer.setClearColor(0, 0);
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.render(scene, new T.Camera());
  renderer.setRenderTarget(prev);
  renderer.setClearColor(color, alpha);
  terrain.geometry.computeBoundingBox();
  const top = Math.min(1, terrain.geometry.boundingBox!.max.y * .5 + .5 + 2 / target.height);
  terrain.geometry.dispose();
  terrain.material.dispose();
  const mat = new T.ShaderMaterial({
    uniforms: { map: { value: target.texture }, aspect: { value: 1.8 }, top: { value: top } },
    depthWrite: false,
    depthTest: false,
    vertexShader: 'uniform float top;varying vec2 v;void main(){v=vec2(uv.x,uv.y*top);gl_Position=vec4(position.x,2.*v.y-1.,1.,1.);}',
    fragmentShader: `uniform sampler2D map;uniform float aspect;varying vec2 v;void main(){vec4 c=texture2D(map,vec2((v.x-.5)*min(1.,aspect/1.85)+.5,v.y));if(c.a<.3)discard;
      float fog=exp(-pow((v.y-.092-.022*sin(v.x*13.))/.039,2.))*.52;
      gl_FragColor=vec4(mix(c.rgb,vec3(.048,.079,.13),fog),1.);
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  mesh.renderOrder = -70;
  mesh.frustumCulled = false;
  return { mesh, target };
}
