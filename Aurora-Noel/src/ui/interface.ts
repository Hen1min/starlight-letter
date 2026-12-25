import { bindStaticText, setText, onLanguage, number } from '../locale';
import { icon } from './icons';
import { bindDialog } from './dialog';
import { bindLanguagePicker, languagePanel, languageTrigger } from './languagePicker';
import { christmas } from './countdown';
import goldFir from '../media/gold-fir.webp';
import { gift } from '../personalization';
const brand = '<span class="brand-name">Aurora <em>Noël</em></span>';
export const instructions = [
  ['fist', '握拳', '星光聚合'],
  ['hand', '张掌', '星云散开'],
  ['move', '移动手掌', '旋转与俯仰'],
  ['pinch', '捏合', '拆开礼物'],
];
const allGestures = [
  ...instructions,
  ['victory', 'V 字', '切换飘雪'],
  ['thumb', '点赞', '重置视角'],
  ['expand', '双掌', '拉开或靠拢缩放'],
];
export const $ = <E extends HTMLElement = HTMLElement>(q: string) => document.querySelector<E>(q)!;
function control(id: string, symbol: string, label: string) {
  return (
    '<button id="' +
    id +
    '" class="tool" aria-label="' +
    label +
    '" title="' +
    label +
    '">' +
    icon(symbol) +
    '<span>' +
    label +
    '</span></button>'
  );
}
export function drawUI() {
  $('#ui').innerHTML = `
  <header class="top chrome"><div class="wordmark"><img src="${goldFir}" width="34" height="34" alt="">${brand}</div><div class="top-actions"><button id="guide" aria-label="操作指南">${icon('help')}<span>操作指南</span></button><button id="music" type="button" aria-label="背景音乐" aria-pressed="false"></button>${languageTrigger}</div></header>
  <audio id="bgm" preload="none" loop></audio>
  <main class="hero chrome">
  <div class="dedication" lang="en" dir="ltr"><span class="dedication-kicker"><i aria-hidden="true">✦</i>${gift.kicker}<i aria-hidden="true">✦</i></span><p class="dedication-name">Dear <em>${gift.recipient}</em>,</p></div>
  <h1 lang="en" dir="ltr">Merry<br> <em>Christmas</em></h1><p class="wish"><span class="wish-long">${gift.message}</span><span class="wish-short">${gift.shortMessage}</span><span class="gift-signature">${gift.signature}</span></p>
  <div class="clock"><div class="clock-heading"><span></span><b id="count-label">距离圣诞</b><span></span></div><div class="digits">${['天', '小时', '分钟', '秒'].map((u, i) => `<div><strong id="d${i}">00</strong><small>${u}</small></div>`).join('')}</div></div>
  <button id="camera" class="camera">${icon('hand')}<span>开启手势控制</span>${icon('arrow')}</button><span class="privacy" id="camera-note">摄像头画面仅在本机处理</span></main>
  <nav class="rail chrome" aria-label="场景控制">${control('snow', 'snow', '飘雪')}${control('orbit', 'orbit', '自动旋转')}${control('reset', 'reset', '重置视角')}<hr>${control('full', 'expand', '全屏')}${control('hide', 'eye', '隐藏界面')}</nav>
  <button class="restore" id="restore" aria-label="显示界面" hidden>${icon('eye')}</button>
  <footer class="bottom chrome"><button id="guide2" class="gesture-title">手势指南</button><div class="gestures">${instructions.map(([sym, a, b]) => `<div>${icon(sym)}<span>${a}<small>${b}</small></span></div>`).join('')}</div><button id="mode">${icon('spread')}<span>散开星树</span></button></footer>
  <button id="gift-open" hidden><b>拆开礼物</b> <span aria-hidden="true">↗</span></button>
  <section id="wish-slip" aria-label="圣诞祝福签" hidden><div class="wish-paper">
    <div class="wish-letterhead">${brand}<i aria-hidden="true">✦</i></div>
    <p id="wish-body" aria-live="polite"></p><button id="wish-accept">收下这张签 <span aria-hidden="true">✓</span></button>
  </div></section>
  <section id="camera-sync" hidden aria-label="手势控制同步">
    <div class="sync-heading"><strong>同步率 <span id="sync-value">0%</span></strong><button type="button" id="sync-close" aria-label="取消开启手势控制">${icon('close')}</button></div>
    <div id="sync-meter" role="progressbar" aria-label="手势同步率" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>
    <p id="sync-detail" role="status"></p>
  </section>
  <div id="toast" role="status" aria-live="polite"></div>
  ${languagePanel(brand)}
  <div id="dialog-shade" hidden></div>
  <dialog id="help" aria-labelledby="help-title"><div class="dialog-head">${brand}<button aria-label="关闭指南" id="close" type="button" data-dismiss>${icon('close')}</button></div><h2 id="help-title">操作指南</h2><p>对准礼盒或彩球，把三指或五指的指尖聚在一起，稍停就会打开。也可以用拇指和食指轻捏。读完后张开手掌，或松指再捏一次，就能收签返回。近距离操作时请让指尖留在画面内。</p><div class="guide-gestures">${allGestures.map(([s, a, b]) => `<div>${icon(s)} <b>${a}</b> · <span>${b}</span></div>`).join('')}</div><p>左右拖动可绕树转满一圈，上下拖动可俯仰约 20°。抬手换个起点就能接着转。滚轮或双指可缩放。点选礼盒或彩球后，再点一次或按打开按钮即可抽签；点空白处返回。</p><div class="keys"><kbd>← →</kbd> 旋转　<kbd>↑ ↓</kbd> 俯仰　<kbd>＋ / －</kbd> 缩放<br><kbd>Space</kbd> 聚合 / 散开　<kbd>R</kbd> 重置<br><kbd>H</kbd> 隐藏界面　<kbd>F</kbd> 全屏　<kbd>Esc</kbd> 返回</div>
    <p class="credits"><a href="./licenses/credits.html" target="_blank" rel="noopener" aria-label="作品与署名（在新标签页打开）">作品与署名</a></p></dialog>`;
  bindStaticText($('#ui'));
  const cleanupLanguage = bindLanguagePicker();
  function tick() {
    const { holiday, values } = christmas();
    setText($('#count-label'), holiday ? '今日圣诞快乐' : '距离圣诞');
    values.forEach((v, i) => ($('#d' + i).textContent = number(v, 2)));
  }
  const stopTick = onLanguage(tick);
  tick();
  const interval = window.setInterval(tick, 1000);
  const guide = bindDialog($<HTMLDialogElement>('#help'), [$('#guide'), $('#guide2')]);
  return () => {
    clearInterval(interval);
    stopTick();
    cleanupLanguage();
    guide.dispose();
  };
}
