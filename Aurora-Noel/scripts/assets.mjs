import { createHash } from 'node:crypto';
import { cp, mkdir, readFile } from 'node:fs/promises';

const model = await readFile('public/models/hand_landmarker.task');
const checksum = createHash('sha256').update(model).digest('hex');
if (checksum !== 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1') {
  throw new Error('手势模型校验失败，请从 README 中的官方来源恢复 float16 v1。');
}
await mkdir('public/wasm', { recursive: true });
await cp('node_modules/@mediapipe/tasks-vision/wasm', 'public/wasm', { recursive: true });
await cp('node_modules/@mediapipe/tasks-vision/vision_bundle.cjs', 'public/wasm/vision-bundle.js');
