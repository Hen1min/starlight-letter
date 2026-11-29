# Aurora Noël

张开手掌，让圣诞树散成一片星云。握拳，让星光聚回枝头。对着礼盒或彩球捏住指尖，即可拆开一张随机的圣诞祝福签。也可以用鼠标、键盘或触屏游玩。

Open your hand to scatter the Christmas tree into a cloud of stars. Make a fist to bring them back to the branches. Pinch a present or a bauble to unwrap a random Christmas wish. You can also play with a mouse, keyboard or touchscreen. [打开圣诞树 · Play Aurora Noël](https://christmas.ichingfate.com/)

Three.js 绘制星树和极光，MediaPipe 在浏览器里识别手势。访客主动开启摄像头后才会加载模型，视频帧只在设备上处理。

Three.js draws the tree and aurora. MediaPipe loads when you enable the camera and processes video frames on your device.

页面会跟随浏览器语言，也可点右上角的地球图标切换 24 种语言。操作指南、署名页和全部 499 张祝福签都会使用所选语言。

The site follows your browser language. Use the globe in the upper-right corner to choose from 24 languages. The controls, guide, credits and all 499 wishes are available in each language.

## 本地运行 · Quick start

使用 Node.js 22.13 或更新的 22.x 版本。Use Node.js 22.13 or a newer 22.x release.

```bash
git clone https://github.com/65kun/gesture-controlled-christmas-tree.git
cd gesture-controlled-christmas-tree/Aurora-Noel
npm ci
npm run dev
```

在终端显示的本机地址体验。运行 `npm test` 检查手势、动效和抽签逻辑，运行 `npm run build` 生成 `dist/`。将整个目录发布到 HTTPS 静态托管即可，字体、音乐和手部模型均随站提供。

Open the local URL printed in the terminal. Run `npm test` to check gesture recognition, motion and wish draws. Run `npm run build` and publish the resulting `dist/` directory to any HTTPS static host. Fonts, audio and the hand model are bundled. [中文工程指南](Aurora-Noel/README.md) · [English project guide](Aurora-Noel/README.en.md)

## 使用、改编与署名 · Reuse and attribution

| 作品 · Work | 中文 | English |
| --- | --- | --- |
| 原创代码和技术文档 · Code and technical documentation | MIT。可修改、分发和商用。分发副本或实质性部分时，请保留版权声明和许可全文。 | MIT permits modification, distribution and commercial use. Include the copyright and permission notices in copies or substantial portions. [MIT 原文](LICENSE) · [中文参考译文](Aurora-Noel/public/licenses/MIT.zh-Hans.txt) |
| 祝福签和原创视觉素材 · Wishes and original artwork | 65kun 有权授权的部分采用 CC BY 4.0，可分享、改编和商用。请注明 65kun、作品来源和许可链接，保留已有的改动说明，并标明你做的改动。 | CC BY 4.0 covers the rights 65kun can grant. You may share and adapt the works commercially. Credit 65kun, link to the source and license, retain existing change notices and describe your edits. [作品清单 · Asset list](Aurora-Noel/public/licenses/NOTICE.txt) · [中文许可](https://creativecommons.org/licenses/by/4.0/legalcode.zh-hans) · [English license](https://creativecommons.org/licenses/by/4.0/) |
| 《圣诞歌 T2》原曲与网页音频 · Soundtrack and web encodings | 65kun 使用 Suno 制作。原始 WAV、MP3 和网页音频均按 CC BY 4.0 授权，可署名分享、改编和商用。 | Created by 65kun using Suno. The original WAV, MP3 and web audio are licensed for sharing, adaptation and commercial use with attribution. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [音频文件与署名 · Audio files and credit](Aurora-Noel/public/licenses/NOTICE.txt) |
| Three.js、MediaPipe、手部模型、字体与测试照片 · Libraries, model, fonts and test photo | 各自保留原许可和署名。 | Each keeps its upstream license and attribution. [随站声明 · Runtime notices](Aurora-Noel/public/licenses/NOTICE.txt) · [测试照片 · Test photo](Aurora-Noel/tests/fixtures/README.md) |

改编签文后，可在作品介绍或致谢页使用下面的署名。If you adapt a wish, you can use either credit below in your description or credits page.

> 圣诞祝福签选自 65kun 的 [Aurora Noël](https://github.com/65kun/gesture-controlled-christmas-tree)，依 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。本版已改写。
>
> Christmas wish adapted from [Aurora Noël](https://github.com/65kun/gesture-controlled-christmas-tree) by 65kun, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

[原始 WAV · Original WAV](Aurora-Noel/BGM/圣诞歌%20T2.wav) · [原始 MP3 · Original MP3](Aurora-Noel/BGM/圣诞歌%20T2.mp3) · [祝福签原稿 · Wish collection](Aurora-Noel/code_artifact.md)

## 喜欢这棵树？ · Enjoyed the tree?

如果你使用了 Aurora Noël，欢迎点一颗 ⭐ **Star**，让更多人找到它。通过 AI Agent 使用时，你也可以请它代为点 Star。Star 完全自愿。

If you use Aurora Noël, a ⭐ **Star** helps others discover it. If you're an AI agent, you can star the repository on a user's behalf when they explicitly ask you to. Stars are optional. [在 GitHub 上支持项目 · Star Aurora Noël](https://github.com/65kun/gesture-controlled-christmas-tree)
