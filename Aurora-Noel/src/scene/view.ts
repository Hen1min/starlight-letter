import type { SceneMotion } from './motion';
export interface View {
  readonly motion: SceneMotion;
  scatter: boolean;
  auto: boolean;
  snow: boolean;
  tracking: boolean;
  yaw: number;
  pitch: number;
  zoom: number;
  opened: boolean;
  readonly focused: boolean;
  readonly focusedBall: boolean;
  focusAt(x: number, y: number, nearest?: boolean): boolean;
  blur(): void;
  reset(): void;
  prepare?(): Promise<void>;
  start(): void;
  dispose(): void;
}
