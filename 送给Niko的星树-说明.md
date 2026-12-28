# 给 Niko 的圣诞星树

这是一份基于 [65kun/Aurora Noël](https://github.com/65kun/gesture-controlled-christmas-tree) 改做的个人礼物版。原作的版权与许可说明完整保留在仓库和页面的「作品与署名」里。

## 在线地址

**https://hen1min.github.io/starlight-letter/**

链接走 HTTPS，可以直接发微信。页面标题是「Dear Niko · 有一棵圣诞星树想送给你」。

## 本地打开

双击项目根目录的 **`打开给Niko的星树.bat`**，会打开 `http://127.0.0.1:8099/`。本地也需要用这个 HTTP 地址，不能直接双击 `index.html`，因为浏览器会在 `file://` 下拦截 ES 模块。

> 注意：不要在工作区里直接双击 `Niko的星树-Cloudflare上传包.zip`，更不要点开压缩包里的 `index.html`。那是给 Cloudflare 上传用的压缩包，Windows 会把里面的网页当成 `file://` 打开，主程序不会启动。想先在电脑上看，请双击下面这个脚本（保持弹出的黑色窗口不要关）：

```text
C:\Users\Admin（无密码）\Documents\deepseek-harness\default-workspace\点我本地预览.bat
```

也可以手动运行：

```powershell
cd Aurora-Noel
npm run preview -- --host 127.0.0.1 --port 8099
```

## 自己上传到 Cloudflare Pages

构建好的纯静态成品有两份等价的上传入口，已经放在工作区根目录：

- 文件夹：`Niko的星树-Cloudflare上传`
- 压缩包：`Niko的星树-Cloudflare上传包.zip`（约 9.0 MB，`index.html` 就在压缩包最外层）

在 Cloudflare 控制台进入 **Workers & Pages → Create → Pages → Upload assets（直接上传）**，给项目起个名字，例如 `niko-starlight`，然后把上面的 zip 或文件夹拖进去，点部署即可。完成后 Cloudflare 会给出一个 `https://项目名.pages.dev` 的 HTTPS 地址，直接发微信。

命令行也可以（第一次会让你在浏览器登录 Cloudflare）：

```powershell
npx wrangler pages deploy "Niko的星树-Cloudflare上传" --project-name niko-starlight
```

不要上传 `Aurora-Noel-Niko` 源码目录或其中的 `dist` 子目录本身；`dist` 里面的**内容**才是网站。上面的上传文件夹和 zip 已经从 `dist` 整理好。以后改了文案，在 `Aurora-Noel` 目录 `npm run build`，再把新的 `dist` 内容重新打进上传包即可。

## 给她加的心意

- 首屏左上加入 **A GIFT OF STARLIGHT, JUST FOR YOU** 和手写感的 **Dear Niko,**
- 主文案改成「这棵圣诞星树，是我送给你的。愿今夜的每一束星光，都替我落在你身旁。」
- 落款是「—— Min」，下方还留着原来的倒计时、触控入口与所有互动
- 她拆开的**第一份礼物 / 第一颗彩球**，会先出现一张专属祝福签：「Dear Niko，圣诞快乐。愿这棵为你亮起的星树，替我把新一年的好运和温柔，都送到你身边。—— Min」
- 浏览器标题、分享描述与 `share-cover.jpg` 分享封面也换成了这一封礼物的内容
- 小屏手机会把第一屏收成更紧凑的版本，保留 `Dear Niko` 和「这棵圣诞星树，是我送给你的。」，不会挡住树

## 想改称呼、署名或悄悄话

只需要改这一个文件：`Aurora-Noel/src/personalization.ts`。

- 现在的落款已经设为 **Min**；想换署名或昵称，改 `sender`，两处落款会自动替换。
- 想换祝福、专属祝福签或分享标题：在同一份文件里改对应的中文。
- 改完后在 `Aurora-Noel` 目录运行 `npm run build`。
- 如果把 `recipient` 从 Niko 换成别人，也请顺手改 `index.html` 里的静态 `<title>` 和 `og:*` 标签；它们是给微信和搜索爬虫看的。

## 纯触控版

- 页面已经没有任何摄像头入口、权限提示、手势教学或摄像头调用，也不需要加载识别模型。
- 去掉了原版所有手势识别代码、MediaPipe 依赖、手部模型、WASM 与 worker；成品从约 37 MB 瘦身到约 11 MB，zip 也小了一大截。
- 单指或鼠标左右拖动旋转、上下拖动俯仰；双指捏合或滚轮缩放；点礼盒或彩球再点「拆开礼物」；底部「散开星树」可切换星海。
- 原来的键盘快捷键仍然保留，操作说明已全部改为「触控指南」。
- 默认界面固定为中文（仍保留右上角语言切换）；浏览器是英文时也不会把礼物界面变成英文。

## 微信里怎么玩

- 拖动旋转、双指缩放、点礼盒拆祝福签：微信内置浏览器里可以直接用，不用授权任何权限，也不依赖摄像头。
- 默认就是中文，页面里不再有关于摄像头或手势的提示，打开就能玩。

## 验证记录

- `npm test`：全部通过（包含专属祝福签只出现一次、刷新后不重复，以及“成品与界面不含摄像头 API / 模型 / 手势引擎”的检查）
- `npm run build`：类型检查与生产构建通过
- Playwright 实测 390×844、375×667、844×390、1366×768、1536×960 等视口；没有横向滚动或脚本错误
- 实测点开第一份礼物，祝福签正确显示 `Dear Niko，圣诞快乐……`
- 浏览器运行时监控确认：整个过程中没有调用 `getUserMedia`，没有摄像头权限请求，也没有请求任何模型或 WASM 文件

## 许可

- 程序与原创技术文档：MIT，见仓库根目录 `LICENSE` 与页面内许可。
- 祝福签、原创视觉、音乐等：沿用原作 CC BY 4.0 署名，详见页面底部「作品与署名」。
- 本版新增的个性化文案与版式修改仅用于这份礼物页面。
