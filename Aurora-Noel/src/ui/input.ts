import type { View } from '../scene/view';
interface Commands {
  turn(yaw: number, pitch: number): void;
  zoom(factor: number): number;
  focus(x: number, y: number): void;
  blur(): void;
  shape(): void;
  reset(): void;
  hide(): void;
  full(): void;
}
export function bindInput(host: HTMLElement, getView: () => View, actions: Commands) {
  const events = new AbortController(),
    signal = events.signal;
  const points = new Map<number, { x: number; y: number }>();
  let speed = 0,
    lastDrag = 0,
    canCoast = false;
  let downX = 0,
    downY = 0,
    drag = false,
    gap = 0;
  const distance = () => {
    const [a, b] = Array.from(points.values());
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  host.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return;
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      host.setPointerCapture(e.pointerId);
      if (points.size === 1) {
        getView().motion.hold();
        speed = 0;
        lastDrag = e.timeStamp;
        canCoast = true;
        downX = e.clientX;
        downY = e.clientY;
        drag = false;
      }
      if (points.size === 2) {
        canCoast = false;
        speed = 0;
        gap = distance();
        drag = true;
      }
    },
    { signal },
  );
  function move(e: PointerEvent) {
    const previous = points.get(e.pointerId);
    if (!previous || (e.clientX === previous.x && e.clientY === previous.y)) return;
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (points.size === 2) {
      const current = distance();
      if (gap > 4 && current > 4) actions.zoom(current / gap);
      gap = current;
      return;
    }
    if (points.size !== 1) return;
    if (!drag && Math.hypot(e.clientX - downX, e.clientY - downY) <= 5) return;
    const dx = e.clientX - (drag ? previous.x : downX);
    const dy = e.clientY - (drag ? previous.y : downY);
    drag = true;
    // Half a turn spans half the short side on phones, or 260 CSS pixels on larger screens.
    const halfTurn = Math.max(1, Math.min(260, host.clientWidth / 2, host.clientHeight / 2));
    const yaw = Math.PI * dx / halfTurn;
    const now = e.timeStamp, elapsed = Math.max(1, now - lastDrag);
    const sample = Math.max(-12, Math.min(12, yaw * 1000 / elapsed));
    if (sample * speed < 0) speed = 0;
    speed += (sample - speed) * (1 - Math.exp(-elapsed / 45));
    lastDrag = now;
    actions.turn(yaw, dy * 0.004);
  }
  host.addEventListener('pointermove', move, { signal });
  host.addEventListener(
    'pointerup',
    (e) => {
      if (!points.has(e.pointerId)) return;
      move(e);
      if (!drag && points.size === 1) {
        const box = host.getBoundingClientRect();
        actions.focus((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
      }
      points.delete(e.pointerId);
      if (!points.size) {
        getView().motion.release(
          drag && canCoast ? speed * Math.exp(-Math.max(0, e.timeStamp - lastDrag) / 75) : 0,
          performance.now(),
        );
      }
    },
    { signal },
  );
  for (const name of ['pointercancel', 'lostpointercapture'])
    host.addEventListener(
      name,
      (e) => {
        const existed = points.delete((e as PointerEvent).pointerId);
        if (existed && !points.size) getView().motion.release(0, performance.now());
        drag = true;
      },
      { signal },
    );
  host.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const scale = e.deltaMode === 1 ? 14 : e.deltaMode === 2 ? host.clientHeight : 1;
      if (!points.size) getView().motion.release(0, performance.now());
      actions.zoom(Math.exp(-e.deltaY * scale * 0.0011));
    },
    { passive: false, signal },
  );
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog[open]')) return;
      const el = e.target as HTMLElement;
      if (el.isContentEditable || el.closest('input,textarea,select,[role="textbox"]')) return;
      if (e.code === 'Space' && el.closest('button,a')) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        actions.turn((e.key === 'ArrowLeft' ? -1 : 1) * Math.PI / 12, 0);
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        actions.turn(0, e.key === 'ArrowUp' ? -0.045 : 0.045);
        return;
      }
      if (['+', '=', '-', '_'].includes(e.key)) {
        e.preventDefault();
        actions.zoom(['-', '_'].includes(e.key) ? 1 / 1.08 : 1.08);
        return;
      }
      if (e.repeat) return;
      const command = (
        {
          Space: actions.shape,
          KeyR: actions.reset,
          KeyH: actions.hide,
          KeyF: actions.full,
          Escape: actions.blur,
        } as Record<string, () => void>
      )[e.code];
      if (command) {
        e.preventDefault();
        command();
      }
    },
    { signal },
  );
  return () => events.abort();
}
