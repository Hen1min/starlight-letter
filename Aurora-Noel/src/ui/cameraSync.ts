import { setText, setLabel } from '../locale';
import type { CameraState } from '../gestures/HandTracker';
import { $ } from './interface';

// Milestones measure startup, including a successful inference on an empty frame.
const milestones = {
  REQUESTING: [0, '请允许使用摄像头'],
  LOADING_MODEL: [35, '摄像头已连接，正在加载识别引擎'],
  INITIALIZING: [65, '正在初始化手势模型'],
  READY: [90, '正在读取首帧画面'],
} as const;

export function bindCameraSync(stop: () => void) {
  const panel = $('#camera-sync'), meter = $('#sync-meter'), value = $('#sync-value');
  const detail = $('#sync-detail'), close = $('#sync-close');
  let timer = 0;
  function hide() {
    clearTimeout(timer);
    const restoreFocus = panel.contains(document.activeElement);
    panel.hidden = true;
    if (restoreFocus) $(document.body.classList.contains('clean') ? '#restore' : '#camera').focus({ preventScroll: true });
  }
  function showValue(percent: number, text: string) {
    meter.style.setProperty('--sync-progress', String(percent / 100));
    meter.setAttribute('aria-valuenow', String(percent));
    value.textContent = percent + '%';
    setText(detail, text);
  }
  close.onclick = () => {
    if (panel.dataset.state === 'pending') stop();
    else hide();
  };
  return (state: CameraState, reason?: string) => {
    if (state === 'OFF') return hide();
    if (state === 'REQUESTING') {
      clearTimeout(timer);
      panel.dataset.state = 'pending';
      setLabel(close, '取消开启手势控制');
      panel.hidden = false;
    }
    if (panel.hidden) return;
    if (panel.dataset.state !== 'pending' && state !== 'ERROR' && state !== 'DENIED') return;
    if (state === 'TRACKING' || state === 'NO_HAND') {
      showValue(100, '同步完成，手势控制已就绪');
      panel.dataset.state = 'complete';
      setLabel(close, '关闭同步提示');
      timer = window.setTimeout(hide, 650);
    } else if (state === 'DENIED' || state === 'ERROR') {
      clearTimeout(timer);
      panel.dataset.state = 'error';
      setText(detail, reason || '未能开启手势控制，请重试');
      setLabel(close, '关闭同步提示');
    } else {
      const [percent, hint] = milestones[state];
      showValue(percent, hint);
    }
  };
}
