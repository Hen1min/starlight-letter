import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
export const site = process.env.TEST_URL || 'http://127.0.0.1:4173/';
export const origin = new URL(site).origin;
export async function browser(extra = []) {
  await mkdir('output/playwright', { recursive: true });
  const args = ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', ...extra];
  return chromium.launch({ headless: true, executablePath: process.env.CHROME_BIN || undefined, args });
}
