import * as T from 'three';
import { northStar, cloud, seeded, type Dot } from './particles';

import { makeFir, fairyLights, TREE_PARTICLES } from './Frost';
import { spiralLights } from './SpiralLights';
import { spiralHeight, crownFlare } from './spiral';
import { sceneDetail } from './detail';
import { SceneMotion, DampedValue, crownArrival } from './motion';
import studioUrl from '../media/studio-reflections.png';
import { makeSky, mountainBackdrop } from './Landscape';
import {
  Decorations,
  trails,
  snowField,
  starHalo,
  silkRibbons,
  groundGlow,
  TRAIL_PARTICLES,
} from './Decor';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// The opaque canvas needs HDR highlights but no destination alpha. Check the
// compact RGB format on the device before using it for native-size mobile frames.
function sceneComposer(renderer: T.WebGLRenderer) {
  if (matchMedia('(pointer: coarse)').matches && renderer.extensions.has('EXT_color_buffer_float')) {
    const target = new T.WebGLRenderTarget(1, 1, { format: T.RGBFormat, type: T.UnsignedInt101111Type });
    const gl = renderer.getContext();
    renderer.setRenderTarget(target);
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    renderer.setRenderTarget(null);
    if (complete) return new EffectComposer(renderer, target);
    target.dispose();
  }
  return new EffectComposer(renderer);
}

export class Scene {
  readonly motion = new SceneMotion();
  private motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  private snowFade = new DampedValue(1);
  readonly world = new T.Scene();
  readonly camera = new T.PerspectiveCamera(38, 1, 0.1, 100);
  readonly renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  readonly root = new T.Group();
  private fir = makeFir();
  readonly tree = this.fir.particles;
  readonly star = northStar(0.39);
  readonly stars;
  readonly sky = makeSky();
  readonly decor = new Decorations();
  readonly ribbons = trails();
  private leaders = spiralLights();
  readonly silk = silkRibbons();
  readonly ground = groundGlow();
  private terrain: ReturnType<typeof mountainBackdrop>;
  readonly flakes = snowField();
  readonly halo = starHalo();
  readonly needles = this.fir.foliage;
  readonly lights = fairyLights();
  private environment: T.Texture;
  readonly composer = sceneComposer(this.renderer);
  readonly bloom = new UnrealBloomPass(new T.Vector2(320, 200), 0.22, 0.24, 0.98);
  tracking = false;
  onSlow?: () => void;
  private tier = 0;
  private tierBeforeCamera = 0;
  private cameraActive = false;
  private touch = matchMedia('(pointer: coarse)');
  setCameraActive(active: boolean) {
    if (this.cameraActive === active) return;
    const previous = this.tier;
    this.cameraActive = active;
    if (active) this.tierBeforeCamera = this.tier;
    else this.tier = Math.min(this.tier, this.tierBeforeCamera);
    this.samples = this.sampleTime = this.stableWindows = 0;
    if (previous !== this.tier || this.tier === 1) this.resize();
  }
  private sampleTime = 0;
  private samples = 0;
  private stableWindows = 0;
  private lastTierChange = 0;
  private dpr = 0;
  private ray = new T.Raycaster();
  private ndc = new T.Vector2();
  private projected = new T.Vector3();
  private ballMatrix = new T.Matrix4();
  get opened() {
    return this.decor.opened;
  }
  set opened(value: boolean) {
    this.decor.opened = value;
  }
  get focused() {
    return this.decor.focus >= 0;
  }
  get focusedBall() {
    return this.decor.focus >= this.decor.gifts.length;
  }
  focusAt(x: number, y: number, nearest = false) {
    this.ndc.set(x * 2 - 1, 1 - y * 2);
    this.ray.setFromCamera(this.ndc, this.camera);
    const { balls, gifts } = this.decor;
    const [hit] = this.ray.intersectObjects(this.decor.pickables, true);
    let index = -1;
    if (hit) index = hit.instanceId === undefined
      ? gifts.findIndex(g => !!g.getObjectById(hit.object.id))
      : gifts.length + hit.instanceId;
    if (index < 0) {
      // Allow a small screen-space margin for tiny baubles on touch displays.
      let best = nearest ? Infinity : (10 / this.host.clientHeight) ** 2;
      for (let i = nearest ? 0 : gifts.length; i < gifts.length + balls.count; i++) {
        if (i < gifts.length) gifts[i].getWorldPosition(this.projected);
        else {
          balls.getMatrixAt(i - gifts.length, this.ballMatrix);
          this.projected.setFromMatrixPosition(this.ballMatrix).applyMatrix4(balls.matrixWorld);
        }
        this.projected.project(this.camera);
        if (Math.abs(this.projected.x) > 1 || Math.abs(this.projected.y) > 1 || Math.abs(this.projected.z) > 1) continue;
        const d =
          ((this.projected.x - this.ndc.x) * this.camera.aspect) ** 2 +
          (this.projected.y - this.ndc.y) ** 2;
        if (d < best) {
          best = d;
          index = i;
        }
      }
    }
    const same = index >= 0 && index === this.decor.focus;
    this.decor.focus = index;
    return same;
  }
  blur() {
    this.decor.focus = -1;
    this.opened = false;
  }
  scatter = false;
  auto = !this.motionPreference.matches;
  snow = true;
  yaw = 0;
  pitch = 0;
  zoom = 1;
  private blend = 0;
  private raf = 0;
  private last = 0;
  private disposed = false;
  private studioReady: Promise<void>;
  loadingCamera = false;
  time = 0;
  constructor(readonly host: HTMLElement) {
    host.append(this.renderer.domElement);
    this.world.background = this.sky.texture;
    this.world.add(this.root);
    this.root.add(this.tree, this.star);
    this.star.position.y = 2.68;
    const r = seeded(74),
      dots: Dot[] = [];
    for (let i = 0; i < 1650; i++)
      dots.push([
        r() * 2 - 1,
        r() * 2 - 1,
        0,
        new T.Color().setRGB(0.3 + r() * 0.45, 0.45 + r() * 0.45, 0.7 + r() * 0.3),
        0.7 + r() ** 5 * 3.1,
      ]);
    this.stars = cloud(dots, r, 'stars');
    this.stars.renderOrder = -80;
    this.world.add(this.stars);
    this.world.add(new T.HemisphereLight('#def4ff', '#5c7399', 2));
    const key = new T.DirectionalLight('#fff0cf', 3.5);
    key.position.set(-3, 6, 7);
    this.world.add(key);
    // The atlas already contains the studio reflections at every roughness.
    // Its dimensions are also the CubeUV shader layout while the preload finishes.
    const studio = new Image(384, 512);
    this.environment = new T.Texture(studio);
    this.environment.mapping = T.CubeUVReflectionMapping;
    this.environment.colorSpace = T.SRGBColorSpace;
    this.environment.flipY = false;
    this.environment.generateMipmaps = false;
    this.environment.minFilter = T.LinearFilter;
    this.studioReady = new Promise<void>((resolve, reject) => {
      studio.onload = () => { this.environment.needsUpdate = true; resolve(); };
      studio.onerror = () => reject(new Error('Studio reflection atlas unavailable'));
      studio.src = studioUrl;
    });
    this.world.environment = this.environment;
    this.world.environmentIntensity = 128 * .79;
    const mountain = mountainBackdrop(this.renderer);
    this.terrain = mountain;
    this.world.add(mountain.mesh, this.flakes);
    this.root.add(
      this.ribbons,
      this.leaders,
      this.decor.group,
      this.halo,
      this.needles,
      this.lights,
      this.silk,
      this.ground,
    );
    this.halo.position.copy(this.star.position);
    this.halo.scale.setScalar(1.53);
    this.composer.addPass(new RenderPass(this.world, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.onMotionPreference();
    this.motionPreference.addEventListener('change', this.onMotionPreference);
    this.resize();
    window.addEventListener('resize', this.resize);
  }
  async prepare() {
    await this.studioReady;
    if (this.disposed) return;
    // Warm both material sets, texture uploads and postprocessing behind the loading screen.
    // Draw the actual opening frame last so uncovering the canvas cannot flash the finished tree.
    const reduced = this.motionPreference.matches;
    const initial = this.motion.entrance;
    this.motion.entrance = 1;
    this.renderScene(0, reduced);
    this.motion.entrance = reduced ? 1 : initial;
    this.renderScene(0, reduced);
    const gl = this.renderer.getContext();
    gl.finish();
    if (gl.isContextLost()) throw new Error('WebGL context lost during warm-up');
  }
  start() {
    this.raf = requestAnimationFrame(this.frame);
  }
  private onMotionPreference = () => {
    for (const p of [this.tree, this.lights, this.ribbons])
      p.material.uniforms.travel.value = +!this.motionPreference.matches;
    if (this.motionPreference.matches) this.auto = false;
  };
  resize = () => {
    const w = this.host.clientWidth || innerWidth,
      h = this.host.clientHeight || innerHeight;
    this.camera.aspect = w / h;
    const mobile = w <= 1050 && h > w;
    this.camera.position.set(0, 0, mobile ? Math.max(11.6, 5.65 / ((0.68 * w) / h)) : 10.9);
    this.camera.setViewOffset(w, h, w * (0.5 - this.motion.centerFraction(w, h)), h * (mobile ? -0.045 : 0), w, h);
    this.camera.updateProjectionMatrix();
    this.dpr = devicePixelRatio;
    const compact =
      mobile ||
      Math.min(w, h) < 560 ||
      (this.touch.matches && Math.min(w, h) <= 1100);
    const detail = sceneDetail(w, h, this.dpr, this.tier, compact, this.cameraActive);
    this.renderer.setDrawingBufferSize(w, h, detail.ratio);
    this.bloom.enabled = detail.bloom > 0;
    // The composer stays at pixel ratio 1. Size its targets directly to avoid
    // a second resize when orientation and the display scale change together.
    this.composer.setSize(this.renderer.domElement.width, this.renderer.domElement.height);
    this.bloom.setSize(Math.max(32, w * detail.bloom), Math.max(32, h * detail.bloom));
    for (const p of [this.tree, this.stars, this.flakes, this.ribbons, this.lights]) {
      p.material.uniforms.pixels.value = h * detail.ratio;
      p.material.uniforms.pixelRatio.value = detail.ratio;
    }
    this.leaders.material.uniforms.pixels.value = h * detail.ratio;
    this.leaders.geometry.setDrawRange(0, Math.round(this.leaders.geometry.attributes.position.count * detail.trail));
    this.sky.resize(w, h, mobile);
    this.terrain.mesh.material.uniforms.aspect.value = w / h;
    this.flakes.geometry.setDrawRange(0, detail.snow);
    this.tree.geometry.setDrawRange(0, Math.round(TREE_PARTICLES * detail.tree));
    this.ribbons.geometry.setDrawRange(0, Math.round(TRAIL_PARTICLES * detail.trail));
    this.needles.geometry.setDrawRange(
      0,
      3 * Math.floor((this.needles.geometry.attributes.position.count * detail.foliage) / 3),
    );
  };
  reset() {
    this.motion.reset(this, performance.now());
    this.blur();
  }
  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const elapsed = now - this.last;
    // Leave drawing time for WebKit to compile the vision model and open its GL context.
    if (this.loadingCamera && elapsed < 120) return;
    this.last = now;
    if (document.hidden) {
      this.samples = this.sampleTime = 0;
      return;
    }
    const dt = Math.min(0.12, Math.max(0, elapsed / 1000));
    if (this.dpr !== devicePixelRatio) this.resize();
    if (this.motion.entrance === 1 && !this.loadingCamera && elapsed > 0 && elapsed < 1800) {
      this.sampleTime += elapsed;
      this.samples++;
      // A touch device shares its GPU with hand inference. Leave headroom
      // before tracking lags, keeping the native foreground on fast devices.
      const shareGPU = this.cameraActive && this.touch.matches;
      const sceneLimit = Math.min(innerWidth, innerHeight) < 720 ? 43 : 34;
      const trackingLimit = this.tier === 0 ? 19.5 : 27;
      const slow = shareGPU ? trackingLimit : sceneLimit;
      const overloaded =
        this.cameraActive &&
        this.samples >= 8 &&
        this.sampleTime > 950 &&
        this.sampleTime / this.samples > slow;
      if (overloaded || (this.samples >= 28 && this.sampleTime > 3300)) {
        const average = this.sampleTime / this.samples;
        this.stableWindows = average < (shareGPU ? 17 : 20) ? this.stableWindows + 1 : 0;
        const lower = average > slow && this.tier < 2;
        const raise = this.stableWindows >= 4 && this.tier > 0 && now - this.lastTierChange > 30000;
        if (lower || raise) {
          this.tier += lower ? 1 : -1;
          this.stableWindows = 0;
          this.lastTierChange = now;
          this.resize();
          if (lower) this.onSlow?.();
        }
        this.sampleTime = this.samples = 0;
      }
    }
    const reduced = this.motionPreference.matches;
    if (!reduced) this.time += dt;
    this.motion.advance(this, dt, now, reduced);
    this.renderScene(dt, reduced);
    this.motion.presented();
  };
  private renderScene(dt: number, reduced: boolean) {
    const view = this.camera.view!;
    const left = view.fullWidth * (0.5 - this.motion.centerFraction(view.fullWidth, view.fullHeight));
    if (left !== view.offsetX) {
      view.offsetX = left;
      this.camera.updateProjectionMatrix();
    }
    this.root.rotation.set(this.motion.tilt.value, this.motion.angle.value, 0, 'XYZ');
    this.root.scale.setScalar(this.motion.scale.value);
    this.blend = this.motion.shape.value;
    const entrance = this.motion.entrance;
    const head = spiralHeight(entrance), flare = crownFlare(entrance);
    this.fir.head.value = head;
    for (const points of [this.tree, this.lights, this.ribbons]) {
      points.material.uniforms.entrance.value = entrance;
      points.material.uniforms.head.value = head;
      points.material.uniforms.flare.value = flare;
    }
    this.leaders.visible = entrance < 1 && !reduced;
    this.leaders.material.uniforms.head.value = head;
    this.leaders.material.uniforms.progress.value = entrance;
    this.leaders.material.uniforms.opacity.value = 1 - this.blend;
    this.ground.material.uniforms.entrance.value = entrance;
    this.fir.windTime.value = this.time;
    this.tree.material.uniforms.mixFactor.value = this.blend;
    this.fir.opening.value = this.blend;
    this.needles.visible = this.blend < 0.76;
    this.lights.material.uniforms.mixFactor.value = this.blend;
    this.lights.material.uniforms.time.value = this.time;
    this.tree.material.uniforms.time.value = this.stars.material.uniforms.time.value = this.time;
    this.star.quaternion.copy(this.root.quaternion).invert();
    const crown = crownArrival(entrance);
    this.star.visible = crown > .001;
    this.star.scale.setScalar(crown * (1 - this.blend * 0.7));
    this.sky.update(this.renderer, this.time);
    this.flakes.material.uniforms.time.value = this.time;
    const snowAlpha = this.snowFade.step(+this.snow, reduced ? 35 : 13, dt);
    this.flakes.visible = snowAlpha > 0.002;
    this.flakes.material.uniforms.alpha.value = snowAlpha;
    this.ribbons.material.uniforms.time.value = this.time;
    this.ribbons.material.uniforms.mixFactor.value = this.blend;
    this.ribbons.material.uniforms.alpha.value = 1 - this.blend * 0.67;
    this.halo.material.opacity = crown * (1 + .55 * flare) * (1 - this.blend * 0.85);
    this.halo.scale.setScalar(1.53 * (1 + .83 * flare));
    this.ground.material.uniforms.fade.value = 1 - this.blend * 0.82;
    for (const ribbon of this.silk.children as T.Mesh<T.TubeGeometry, T.MeshBasicMaterial>[]) {
      ribbon.material.opacity = 0.66 * (1 - this.blend);
      const blue = ribbon === this.silk.children[2] || ribbon === this.silk.children[3];
      const length = T.MathUtils.clamp(head - (blue ? .058 * (1 - T.MathUtils.smoothstep(head, .74, 1)) : 0), 0, 1);
      const { tubularSegments, radialSegments } = ribbon.geometry.parameters;
      ribbon.geometry.setDrawRange(0, Math.floor(tubularSegments * length) * radialSegments * 6);
    }
    this.silk.visible = this.blend < 0.995;
    this.decor.update(this.time, dt, this.blend, this.root, reduced, head);
    this.composer.render();
  }
  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.motionPreference.removeEventListener('change', this.onMotionPreference);
    window.removeEventListener('resize', this.resize);
    const materials = new Set<T.Material>(),
      geometries = new Set<T.BufferGeometry>();
    this.world.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line) {
        if (o instanceof T.InstancedMesh) o.dispose();
        geometries.add(o.geometry);
        for (const m of [o.material].flat()) materials.add(m);
      }
    });
    this.terrain.target.dispose();
    this.sky.dispose();
    this.environment.dispose();
    this.halo.material.map?.dispose();
    this.halo.material.dispose();
    for (const pass of this.composer.passes) pass.dispose();
    this.composer.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => {
      if (m instanceof T.MeshStandardMaterial) m.map?.dispose();
      m.dispose();
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
