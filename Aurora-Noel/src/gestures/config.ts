export const recognition = {
  poseSmoothingMs: 58,
  confirmMs: 250,
  cooldownMs: 270,
  pinchOn: 0.27,
  pinchOff: 0.42,
  foldedRatio: 1.09,
  extendedRatio: 1.2,
  lostMs: 450,
  fps: 30,
};

export const modelOptions = {
  numHands: 2,
  minHandDetectionConfidence: 0.48,
  minHandPresenceConfidence: 0.48,
  minTrackingConfidence: 0.52,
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
