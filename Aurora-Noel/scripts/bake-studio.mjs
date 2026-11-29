// Rebuild the static reflection atlas after changing Three.js or the studio lighting.
import { writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';

const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
await server.listen();
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  const page = await browser.newPage();
  const origin = server.resolvedUrls.local[0];
  await page.route(origin, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto(origin);
  const png = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js');
    const { RoomEnvironment } = await import('/node_modules/three/examples/jsm/environments/RoomEnvironment.js');
    const renderer = new T.WebGLRenderer();
    const generator = new T.PMREMGenerator(renderer);
    const target = generator.fromScene(new RoomEnvironment(), .045, .1, 100, { size: 128 });
    const { width, height } = target;
    const rgba = new Uint16Array(width * height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, rgba);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(width, height);
    let peak = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      // Encode neutral HDR radiance in sRGB at 1/128 exposure for native GPU sampling.
      const radiance = T.DataUtils.fromHalfFloat(rgba[i]);
      peak = Math.max(peak, radiance);
      const value = radiance / 128;
      const srgb = value <= .0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - .055;
      image.data.fill(Math.round(255 * srgb), i, i + 3);
      image.data[i + 3] = 255;
    }
    if (!(peak > 1 && peak <= 128)) throw Error('Unexpected studio radiance: ' + peak);
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await writeFile(new URL('../src/media/studio-reflections.png', import.meta.url), Buffer.from(png, 'base64'));
} finally {
  await browser?.close();
  await server.close();
}
