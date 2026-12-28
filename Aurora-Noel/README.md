# Aurora Noël · 给 Niko 的纯触控礼物版

这个工程是 [65kun/Aurora Noël](https://github.com/65kun/gesture-controlled-christmas-tree) 的个人化改版。**摄像头、手势识别、MediaPipe 依赖、手部模型与 WASM 均已移除；页面仅使用触控、鼠标与键盘。**

## 开发

需要 Node.js 22.13 或更新的 22.x。

```powershell
npm ci
npm run dev
npm run check
npm test
npm run build
```

- 页面文案（Dear Niko、Min 的落款、第一张祝福签等）：`src/personalization.ts`
- 触控版界面的操作指南：`src/ui/interface.ts`
- 触控 / 鼠标交互：`src/ui/input.ts`
- 3D 场景与粒子：`src/scene/`

构建产物在 `dist/`，是可直接上传 Cloudflare Pages 的纯静态站点。构建体积约 11 MB，远小于原版带模型的 37 MB。

## 改版说明

- 去掉了摄像头按钮、隐私提示、手势教学、同步进度、手势识别控制器和 Video 采集。
- 去掉了 `@mediapipe/tasks-vision`、`hand-worker.js`、`hand_landmarker.task` 与 WASM 资源。
- 底部操作提示与「触控指南」改写为拖动、双指缩放、点击礼盒与星海切换。
- 视觉、音乐、祝福签内容、触控旋转 / 缩放 / 拆礼物逻辑均保留；默认语言为简体中文。
- 新增专属献礼文案与原作要求的 CC BY / MIT 署名保留不变。

详细说明、部署与修改方式见上一级目录的 [`送给Niko的星树-说明.md`](../送给Niko的星树-说明.md)。
