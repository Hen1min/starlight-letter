import { setText, cameraReason, setWish } from './locale';
import { Scene } from './scene/Scene';
import { Fallback } from './scene/Fallback';
import type { View } from './scene/view';
import { bindInput } from './ui/input';
import { drawUI, $ } from './ui/interface';
import { bindCameraSync } from './ui/cameraSync';
import { bindMusic } from './ui/music';
import { GestureController } from './gestures/GestureController';
import type { CameraState } from './gestures/HandTracker';
import { WishDeck } from './ui/wishes';
import wishSource from '../code_artifact.md?raw';
import { gift } from './personalization';
const cleanupUI = drawUI(),
  host = $('#stage');
let scene!: View;
function boot() {
  try {
    scene = new Scene(host);
    host.dataset.renderer = 'webgl';
  } catch {
    host.replaceChildren();
    scene = new Fallback(host);
    host.dataset.renderer = 'canvas2d';
    message('当前设备使用轻量画面，仍可触控或开启手势');
  }
}

let toastTimer = 0;
function message(text: string) {
  setText($('#toast'), text);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => setText($('#toast'), ''), 4200);
}
const ui = $('#ui');
function alignOverlay() {
  scene.motion.uiHidden = document.body.classList.contains('clean');
  scene.motion.onCenter = x => ui.style.setProperty('--parcel-x', x * 100 + '%');
}
let storage: Storage | undefined;
try {
  storage = window.localStorage;
} catch {
  /* The deck also works in memory. */
}
const wishes = new WishDeck(wishSource, storage, gift.firstWish);
function sync() {
  document.body.dataset.gift = scene.opened ? 'open' : scene.focused ? 'focused' : 'idle';
  $('#gift-open').hidden = !scene.focused || scene.opened;
  setText($('#gift-open b'), scene.focusedBall ? '打开彩球' : '拆开礼物');
  $('#wish-slip').hidden = !scene.opened;
  document.body.dataset.scene = scene.focused ? 'FOCUS' : scene.scatter ? 'SCATTER' : 'TREE';
  setText($('#mode span'), scene.scatter ? '聚合星树' : '散开星树');
  $('#snow').setAttribute('aria-pressed', String(scene.snow));
  $('#orbit').setAttribute('aria-pressed', String(scene.auto));
}
function shape(scatter: boolean) {
  scene.scatter = scatter;
  scene.blur();
  sync();
}
function turn(yaw: number, pitch: number) {
  scene.motion.turn(scene, yaw, pitch);
}
function blur() {
  scene.blur();
  sync();
}
function openGift() {
  if (!scene.focused || scene.opened) return;
  setWish($('#wish-body'), wishes.draw());
  scene.opened = true;
  sync();
}
function focus(x: number, y: number, nearest = false) {
  if (scene.opened) {
    blur();
    return false;
  }
  const same = scene.focusAt(x, y, nearest);
  if (same && !nearest) openGift();
  else sync();
  return scene.focused;
}
$('#gift-open').onclick = () => {
  openGift();
  $('#wish-accept').focus({ preventScroll: true });
};
$('#wish-accept').onclick = () => {
  blur();
  $('#mode').focus({ preventScroll: true });
};
const cameraLabels: Record<CameraState, [string, string]> = {
  OFF: ['开启手势控制', '摄像头画面仅在本机处理'],
  REQUESTING: ['取消开启', '正在连接摄像头与本地模型…'],
  LOADING_MODEL: ['取消开启', '摄像头已授权，正在加载本地手势模型…'],
  INITIALIZING: ['取消开启', '正在初始化手势模型…'],
  READY: ['关闭手势控制', '摄像头已连接'],
  TRACKING: ['关闭手势控制', '已识别手部 · 手势控制中'],
  NO_HAND: ['关闭手势控制', '请将一只手放入摄像头画面'],
  DENIED: ['重新开启手势', '摄像头权限未开启'],
  ERROR: ['重试手势控制', '摄像头连接失败'],
};
function zoom(factor: number) {
  scene.zoom = Math.max(0.68, Math.min(1.48, scene.zoom * factor));
  return scene.zoom;
}
function snow() {
  scene.snow = !scene.snow;
  sync();
}
function reset() {
  scene.reset();
  sync();
  message('视角已重置');
}
const updateCameraSync = bindCameraSync(() => gestures.tracker.stop());
const gestures = new GestureController(
  {
    shape: (scatter) => {
      if (!scene.opened) shape(scatter);
    },
    turn: (yaw, pitch) => {
      if (!scene.opened) scene.motion.turnHand(scene, yaw, pitch);
    },
    blur: () => {
      if (!scene.opened) blur();
    },
    open: openGift,
    reading: () => scene.opened,
    dismiss: blur,
    focus: (x, y) => focus(x, y, true),
    tracking: (active, palmOpen = false) => {
      scene.tracking = active;
      scene.motion.palmOpen = palmOpen;
    },
    zoom: (factor) => (scene.opened ? scene.zoom : zoom(factor)),
    snow,
    reset,
    feedback: (gesture, text) => {
      const note = $('#camera-note');
      setText(note, text);
      if (document.body.dataset.gesture !== gesture) document.body.dataset.gesture = gesture;
    },
  },
  (state, reason) => {
    if (scene instanceof Scene) {
      scene.loadingCamera = state === 'LOADING_MODEL' || state === 'INITIALIZING';
      scene.setCameraActive(['READY', 'TRACKING', 'NO_HAND'].includes(state));
    }
    document.body.dataset.camera = state;
    delete document.body.dataset.gesture;
    setText($('#camera span'), cameraLabels[state][0]);
    setText($('#camera-note'), reason ? cameraReason(reason) : cameraLabels[state][1]);
    $('#camera').setAttribute(
      'aria-pressed',
      String(['READY', 'TRACKING', 'NO_HAND'].includes(state)),
    );
    updateCameraSync(state, reason && cameraReason(reason));
    if (reason && $('#camera-sync').hidden) message(cameraReason(reason));
  },
);
document.body.dataset.camera = 'OFF';
$('#camera').setAttribute('aria-pressed', 'false');
$('#camera-note').setAttribute('aria-live', 'polite');
$('#camera').onclick = () => {
  if (['OFF', 'DENIED', 'ERROR'].includes(gestures.tracker.state)) void gestures.tracker.start();
  else gestures.tracker.stop();
};
$('#mode').onclick = () => shape(!scene.scatter);
$('#snow').onclick = snow;
$('#orbit').onclick = () => {
  scene.auto = !scene.auto;
  sync();
};
$('#reset').onclick = reset;

function hide() {
  const clean = document.body.classList.toggle('clean');
  scene.motion.uiHidden = clean;
  document.querySelectorAll<HTMLElement>('.chrome').forEach((el) => {
    el.inert = clean;
  });
  $('#restore').hidden = !clean;
  if (clean) $('#restore').focus({ preventScroll: true });
  else $('#hide').focus({ preventScroll: true });
}
let simulatedFull = false;
async function fullscreen() {
  const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  const doc = document as Document & {
    webkitFullscreenElement?: Element;
    webkitExitFullscreen?: () => void;
  };
  try {
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      if (doc.exitFullscreen) await doc.exitFullscreen();
      else doc.webkitExitFullscreen?.();
    } else if (root.requestFullscreen) await root.requestFullscreen();
    else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
    else {
      simulatedFull = !simulatedFull;
      document.body.classList.toggle('immersive', simulatedFull);
      $('#full').setAttribute('aria-pressed', String(simulatedFull));
      message(simulatedFull ? '已进入沉浸视图' : '已退出沉浸视图');
    }
  } catch {
    message('当前浏览器限制了全屏显示');
  }
}
const onFullscreen = () =>
  $('#full').setAttribute(
    'aria-pressed',
    String(
      !!(
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement
      ),
    ),
  );
document.addEventListener('fullscreenchange', onFullscreen);
document.addEventListener('webkitfullscreenchange', onFullscreen);
$('#full').onclick = fullscreen;
$('#hide').onclick = $('#restore').onclick = hide;
const bindControls = () => bindInput(host, () => scene, {
  turn,
  zoom,
  focus,
  blur: () => {
    if (!$('#camera-sync').hidden) {
      $('#sync-close').click();
      return;
    }
    blur();
    if (
      simulatedFull ||
      document.fullscreenElement ||
      (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement
    )
      void fullscreen();
  },
  shape: () => shape(!scene.scatter),
  hide,
  full: fullscreen,
  reset: () => $('#reset').click(),
});
function useFallback(previous: Scene) {
  const { scatter, auto, snow, yaw, pitch, zoom } = previous;
  const entrance = previous.motion.entrance;
  previous.dispose();
  scene = new Fallback(host);
  scene.motion.entrance = entrance;
  scene.motion.angle.value = previous.motion.angle.value;
  scene.motion.angle.velocity = previous.motion.angle.velocity;
  scene.motion.tilt.value = previous.motion.tilt.value;
  scene.motion.tilt.velocity = previous.motion.tilt.velocity;
  Object.assign(scene, { scatter, auto, snow, yaw, pitch, zoom });
  host.dataset.renderer = 'canvas2d';
  message('当前设备使用轻量画面，仍可触控或开启手势');
  void present(scene);
}
host.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  if (!disposed && scene instanceof Scene) useFallback(scene);
}, true);
const motionSetting = matchMedia('(prefers-reduced-motion: reduce)');
const applyMotionSetting = () => {
  if (!scene) return;
  if (motionSetting.matches) scene.auto = false;
  sync();
};
motionSetting.addEventListener('change', applyMotionSetting);
let unbind: (() => void) | undefined;
let disposed = false;
const onVisibility = () => scene?.motion.pauseEntrance();
document.addEventListener('visibilitychange', onVisibility);

async function present(view: View) {
  try {
    const logo = $<HTMLImageElement>('.wordmark img');
    await Promise.all([view.prepare?.(), document.fonts.ready, logo.decode().catch(() => {})]);
  } catch {
    if (view === scene && !disposed && view instanceof Scene) useFallback(view);
    return;
  }
  if (view !== scene || disposed) return;
  alignOverlay();
  if (view instanceof Scene) view.onSlow = () => gestures.tracker.lowerResolution();
  let firstFrame = true;
  view.motion.onEntranceFrame = progress => {
    if (firstFrame) {
      firstFrame = false;
      view.motion.resumeEntrance(performance.now());
      if (!document.body.classList.contains('scene-ready')) {
        document.body.classList.add('scene-ready');
        ui.inert = false;
        $('#boot').remove();
        bindMusic($<HTMLButtonElement>('#music'), $<HTMLAudioElement>('#bgm'), message);
      }
      sync();
    }
    const phase = progress === 1 ? 'complete' : 'playing';
    if (document.body.dataset.entrance !== phase) document.body.dataset.entrance = phase;
    if (progress === 1) unbind ??= bindControls();
  };
  view.start();
}

// Give the loading wordmark one paint before constructing geometry and GPU resources.
requestAnimationFrame(() => window.setTimeout(() => {
  if (disposed) return;
  boot();
  void present(scene);
}, 0));
window.addEventListener('pagehide', (e) => {
  gestures.tracker.stop();
  if (!e.persisted) {
    disposed = true;
    document.removeEventListener('visibilitychange', onVisibility);
    unbind?.();
    cleanupUI();
    motionSetting.removeEventListener('change', applyMotionSetting);
    clearTimeout(toastTimer);
    document.removeEventListener('fullscreenchange', onFullscreen);
    document.removeEventListener('webkitfullscreenchange', onFullscreen);
    scene?.dispose();
  }
});
