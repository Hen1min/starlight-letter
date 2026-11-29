// Keep the full-resolution beauty pass independent of bloom and secondary particle budgets.
export const MAX_SNOW = 1600;
const profiles = [
  {
    dpr: 3,
    phoneDpr: 3.5,
    desktopScale: 1.4,
    pixels: 8_300_000,
    phonePixels: 6_400_000,
    snow: MAX_SNOW,
    bloom: 0.48,
    tree: 1,
    trail: 1,
    foliage: 1,
  },
  {
    dpr: 2,
    phoneDpr: 3,
    desktopScale: 1.15,
    pixels: 5_200_000,
    phonePixels: 5_700_000,
    snow: 1160,
    bloom: 0.3,
    tree: 0.84,
    trail: 0.7,
    foliage: 0.8,
  },
  {
    dpr: 1.55,
    phoneDpr: 2.25,
    desktopScale: 1,
    pixels: 3_400_000,
    phonePixels: 2_900_000,
    snow: 800,
    bloom: 0,
    tree: 0.56,
    trail: 0.49,
    foliage: 0.6,
  },
] as const;

export function sceneDetail(
  w: number, h: number, dpr: number, tier: number, compact: boolean, cameraActive = false,
) {
  const p = profiles[tier];
  // A small supersample resolves subpixel needles on phones. Native-density
  // tablet buffers already cover several million pixels and need no enlargement.
  const sampleScale = compact && tier === 0 && w * h * dpr ** 2 < 3_500_000 ? 1.1 : 1;
  const preferred = compact
    ? Math.min(dpr * sampleScale, p.phoneDpr)
    : Math.min(Math.max(dpr, p.desktopScale), p.dpr);
  const mobileBudget = cameraActive && tier === 1 ? 4_400_000 : p.phonePixels;
  const budget = compact ? mobileBudget : p.pixels;
  const ratio = Math.min(preferred, Math.sqrt(budget / (w * h)));
  return {
    ratio,
    // Seeds fill the visible viewport. Use CSS area so a Retina phone keeps the same density.
    snow: Math.round(Math.min(MAX_SNOW, 150 + w * h / 1750) * p.snow / MAX_SNOW),
    bloom: p.bloom,
    tree: p.tree,
    trail: p.trail,
    foliage: p.foliage,
  };
}
