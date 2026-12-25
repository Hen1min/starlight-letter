/**
 * 这份礼物专属的文字都在这里。
 * 想换称呼、署名或悄悄话，只改下面几行，再运行 `npm run build` 即可。
 */
const recipient = 'Niko';
const sender = 'Min'; // 想换署名时改这里；留空就用「送你这棵星树的我」
const signature = sender ? `—— ${sender}` : '—— 送你这棵星树的我';

export const gift = {
  recipient,
  salutation: `Dear ${recipient},`,
  kicker: 'A gift of starlight, just for you',
  message: '这棵圣诞星树，是我送给你的。愿今夜的每一束星光，都替我落在你身旁。',
  shortMessage: '这棵圣诞星树，是我送给你的。',
  signature,
  /** 她拆开的第一份礼物 / 彩球，会先看到这张专属祝福签。 */
  firstWish:
    `Dear ${recipient}，圣诞快乐。愿这棵为你亮起的星树，替我把新一年的好运和温柔，都送到你身边。` +
    `\n${signature}`,
  shareTitle: `Dear ${recipient} · 有一棵圣诞星树想送给你`,
  shareDescription: '这棵星树，是我为你点亮的。愿今夜的每一束星光，都替我落在你身旁。',
} as const;
