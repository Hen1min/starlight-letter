export const recognition = {
  // The original values were deliberately conservative (58ms smoothing, 250ms
  // confirmation, 270ms cooldown). On a real webcam that reads as a noticeable
  // half-beat delay. Keep a little hysteresis, but react sooner.
  poseSmoothingMs: 36,
  confirmMs: 170,
  cooldownMs: 180,
  pinchOn: 0.27,
  pinchOff: 0.42,
  // Real hands are rarely perfectly straight or fully curled. A smaller dead
  // zone makes natural open palms and relaxed fists classify more reliably.
  foldedRatio: 1.11,
  extendedRatio: 1.16,
  lostMs: 450,
  fps: 30,
};

export const modelOptions = {
  numHands: 2,
  minHandDetectionConfidence: 0.42,
  minHandPresenceConfidence: 0.42,
  minTrackingConfidence: 0.46,
};

export type CameraPlatform = 'desktop' | 'ios' | 'android' | 'touch';

interface DeviceInfo {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  userAgentData?: { platform?: string; mobile?: boolean };
}

export function cameraPlatform(device: DeviceInfo, coarse: boolean): CameraPlatform {
  if (/iPhone|iPad|iPod/i.test(device.userAgent) ||
      (device.platform === 'MacIntel' && device.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(device.userAgent) || device.userAgentData?.platform === 'Android') return 'android';
  if (device.userAgentData?.mobile) return 'touch';
  if (/Windows|Macintosh|CrOS/i.test(device.userAgent)) return 'desktop';
  return coarse ? 'touch' : 'desktop';
}
