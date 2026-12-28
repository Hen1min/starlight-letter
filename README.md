# 给 Niko 的圣诞星树 · Min 的礼物

这是基于 [65kun/Aurora Noël](https://github.com/65kun/gesture-controlled-christmas-tree) 改做的个人礼物版。**本版是纯触控 / 鼠标页：已经删除全部摄像头、手势识别、MediaPipe 依赖、模型和 WASM 文件，页面不会请求摄像头权限。**

## 专属内容

- 首屏：**A GIFT OF STARLIGHT, JUST FOR YOU**、**Dear Niko,**
- 文案：「这棵圣诞星树，是我送给你的。愿今夜的每一束星光，都替我落在你身旁。」
- 落款：**—— Min**
- 她拆开的第一份礼物或第一颗彩球，会先出现一张由 Min 署名的专属祝福签
- 默认界面固定为中文，右上角地球仍可切换其他语言

## 触控怎么玩

- 单指 / 鼠标左右拖动：旋转星树；上下拖动：俯仰
- 双指捏合或鼠标滚轮：拉近 / 拉远
- 点礼盒或彩球，再点「拆开礼物」：拆开一张祝福签
- 点「散开星树」：让星光散成星海；再点「聚合星树」收回来
- 右侧圆钮：飘雪、自动旋转、重置视角、全屏、隐藏界面

## 本地运行

```powershell
cd Aurora-Noel
npm ci
npm run dev
# 或者直接使用已经构建好的版本
npm run preview -- --host 127.0.0.1 --port 8099
```

也可以双击仓库外侧工作区根目录的 `点我本地预览.bat`。不要直接双击 `index.html`（`file://` 下浏览器会拦截模块）；现在直接打开它时会显示明确的中文提示。

## 验证

```powershell
npm test
npm run build
```

测试会确认页面不含摄像头 API / 界面 / 模型资源，并验证触控版文案、祝福签与动效逻辑。完整部署说明、署名和修改入口见 [`送给Niko的星树-说明.md`](./送给Niko的星树-说明.md)。

## 许可与署名

原项目 Aurora Noël 由 65kun 发布。程序与原创技术文档采用 MIT；原创祝福签、视觉素材及音乐等采用 CC BY 4.0，原有署名与许可完整保留在 `LICENSE`、`Aurora-Noel/public/licenses/` 和页面「作品与署名」里。本版移除了摄像头相关代码与第三方模型，并新增了给 Niko 的个性化文案与触控版布局。
