import { bindStaticText, setText, onLanguage, number } from '../locale';
import { icon } from './icons';
import { bindDialog } from './dialog';
import { bindLanguagePicker, languagePanel, languageTrigger } from './languagePicker';
import { christmas } from './countdown';
import goldFir from '../media/gold-fir.webp';
import { gift } from '../personalization';
const brand = '<span class="brand-name">Aurora <em>Noël</em></span>';
const touchInstructions = [
  ['orbit', '拖动旋转', '左右环顾'],
  ['expand', '双指缩放', '拉近看星树'],
  ['spread', '点击礼盒', '打开祝福签'],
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
  </main>
  <nav class="rail chrome" aria-label="场景控制">${control('snow', 'snow', '飘雪')}${control('orbit', 'orbit', '自动旋转')}${control('reset', 'reset', '重置视角')}<hr>${control('full', 'expand', '全屏')}${control('hide', 'eye', '隐藏界面')}</nav>
  <button class="restore" id="restore" aria-label="显示界面" hidden>${icon('eye')}</button>
  <footer class="bottom chrome"><button id="guide2" class="gesture-title">触控指南</button><div class="gestures">${touchInstructions.map(([sym, a, b]) => `<div>${icon(sym)}<span>${a}<small>${b}</small></span></div>`).join('')}</div><button id="mode">${icon('spread')}<span>散开星树</span></button></footer>
  <button id="gift-open" hidden><b>拆开礼物</b> <span aria-hidden="true">↗</span></button>
  <section id="wish-slip" aria-label="圣诞祝福签" hidden><div class="wish-paper">
    <div class="wish-letterhead">${brand}<i aria-hidden="true">✦</i></div>
    <p id="wish-body" aria-live="polite"></p><button id="wish-accept">收下这张签 <span aria-hidden="true">✓</span></button>
  </div></section>
  <div id="toast" role="status" aria-live="polite"></div>
  ${languagePanel(brand)}
  <div id="dialog-shade" hidden></div>
  <dialog id="help" aria-labelledby="help-title"><div class="dialog-head">${brand}<button aria-label="关闭指南" id="close" type="button" data-dismiss>${icon('close')}</button></div><h2 id="help-title">触控指南</h2><p>用手指或鼠标就能玩这棵星树，不需要任何额外设置。</p><div class="guide-gestures"><div>${icon('orbit')} <b>单指拖动</b> · <span>旋转与俯仰</span></div><div>${icon('expand')} <b>双指捏合</b> · <span>拉近或拉远</span></div><div>${icon('spread')} <b>点击礼盒或彩球</b> · <span>拆开一张祝福签</span></div><div>${icon('orbit')} <b>「散开星树」</b> · <span>让星光铺成星海</span></div></div><p>左右拖动可绕树转满一圈，上下拖动可俯仰约 20°。松开后再拖，就能接着转。点选礼盒或彩球后，再点「拆开礼物」即可抽签；读完点「收下这张签」或点空白处返回。</p><div class="keys"><kbd>← →</kbd> 旋转　<kbd>↑ ↓</kbd> 俯仰　<kbd>＋ / －</kbd> 缩放<br><kbd>Space</kbd> 聚合 / 散开　<kbd>R</kbd> 重置<br><kbd>H</kbd> 隐藏界面　<kbd>F</kbd> 全屏　<kbd>Esc</kbd> 返回</div>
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
