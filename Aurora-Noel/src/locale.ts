import originalWishes from '../code_artifact.md?raw';
import sources from './locales/source.json';

export const languageNames: Record<string, string> = {
  en: 'English', 'zh-CN': '简体中文', 'zh-TW': '繁體中文', ja: '日本語', ko: '한국어',
  ru: 'Русский', es: 'Español', th: 'ไทย', vi: 'Tiếng Việt', km: 'ភាសាខ្មែរ', lo: 'ລາວ',
  pt: 'Português', ar: 'العربية', fr: 'Français', it: 'Italiano', de: 'Deutsch', tr: 'Türkçe',
  bn: 'বাংলা', tl: 'Filipino', id: 'Bahasa Indonesia', ms: 'Bahasa Melayu', my: 'မြန်မာ',
  tet: 'Tetun', bo: 'བོད་ཡིག',
};
type Pack = { messages: Record<string,string>; wishes: string[] };
const loaders = import.meta.glob<{default: Pack}>('./locales/packs/*.json');
const wishIndices = new Map([...new Set(originalWishes.split(/\r?\n/).map(line => line.trim()).filter(Boolean))].map((wish, i) => [wish, i]));
const storageKey = 'aurora-noel-language';
const sourceKeys = new Map(Object.entries(sources).map(([id, source]) => [source, id]));
const listeners = new Set<() => void>();
let locale = 'zh-CN', pack: Pack | undefined, revision = 0;
let digits = new Intl.NumberFormat(locale), twoDigits = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 });

function resolve(code: string) {
  const [base, ...parts] = code.trim().toLowerCase().replace(/_/g, '-').split('-');
  if (base === 'zh') {
    if (parts.includes('hans')) return 'zh-CN';
    return parts.some(p => ['hant', 'tw', 'hk', 'mo'].includes(p)) ? 'zh-TW' : 'zh-CN';
  }
  const alias = base === 'fil' ? 'tl' : base === 'in' ? 'id' : base;
  return Object.prototype.hasOwnProperty.call(languageNames, alias) ? alias : undefined;
}
export async function initializeLocale() {
  let saved = '';
  try { saved = localStorage.getItem(storageKey) || ''; } catch {}
  // This edition is a Chinese gift. Start in Chinese even when the browser is
  // set to English; the globe control still lets the reader choose any of the
  // bundled languages and remembers that explicit choice.
  const chosen = resolve(saved) || 'zh-CN';
  try { await selectLocale(chosen); }
  catch { await selectLocale('zh-CN'); }
}
export async function selectLocale(value: string, persist = false, signal?: AbortSignal) {
  const version = ++revision;
  const next = value === 'zh-CN' ? undefined : (await loaders['./locales/packs/' + value + '.json']()).default;
  if (version !== revision || signal?.aborted) return;
  locale = value; pack = next;
  digits = new Intl.NumberFormat(value);
  twoDigits = new Intl.NumberFormat(value, { minimumIntegerDigits: 2 });
  document.documentElement.lang = value;
  document.documentElement.dir = value === 'ar' ? 'rtl' : 'ltr';
  if (persist) try { localStorage.setItem(storageKey, value); } catch {}
  for (const fn of listeners) fn();
}
export function onLanguage(callback: () => void) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
export const number = (n: number, width = 1) => (width === 2 ? twoDigits : digits).format(n);
export function tr(source: string, params: Record<string,string> = {}): string {
  const id = sourceKeys.get(source);
  const value = (id !== undefined && pack?.messages[id]) || source;
  return value.replace(/\{(\w+)\}/g, (token, key: string) => params[key] ?? token);
}
export const cameraReason = (source: string) => sourceKeys.has(source) ? source : '摄像头连接失败';
export const currentLocale = () => locale;
function message(source: string): string {
  if (source.startsWith('近距 · ')) return tr('近距 · {gesture}', { gesture: message(source.slice(5)) });
  const zoom = /^双手缩放 · (\d+)%$/.exec(source);
  return zoom ? tr('双手缩放 · {percent}%', { percent: number(Number(zoom[1])) }) : tr(source);
}
// Track current text so a language switch can redraw in place without replaying an interaction.
const dynamic = new Map<Element, { source: string; mode: 'text' | 'label' | 'wish' }>();
function paint(el: Element, source: string, mode: 'text' | 'label' | 'wish') {
  const idx = mode === 'wish' ? wishIndices.get(source) : undefined;
  const value = idx !== undefined ? (pack?.wishes[idx] || source) : message(source);
  if (mode === 'label') el.setAttribute('aria-label', value);
  else if (el.textContent !== value) el.textContent = value;
}
function track(el: Element, source: string, mode: 'text' | 'label' | 'wish') {
  const last = dynamic.get(el);
  if (last?.source === source && last.mode === mode) return;
  dynamic.set(el, { source, mode }); paint(el, source, mode);
}
export const setText = (el: Element, source: string) => track(el, source, 'text');
export const setLabel = (el: Element, source: string) => track(el, source, 'label');
export const setWish = (el: Element, source: string) => track(el, source, 'wish');
export function bindStaticText(root: Element) {
  const redraw: (() => void)[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const original = node.data, source = original.trim();
    if (sourceKeys.has(source)) redraw.push(() => {
      if (node.isConnected && !dynamic.has(node.parentElement!)) node.data = original.replace(source, () => tr(source));
    });
  }
  for (const el of root.querySelectorAll('[aria-label], [title]')) {
    for (const attr of ['aria-label', 'title']) {
      const source = el.getAttribute(attr);
      if (source && sourceKeys.has(source)) redraw.push(() => {
        if (!dynamic.has(el)) el.setAttribute(attr, tr(source));
      });
    }
  }
  const refresh = () => {
    for (const fn of redraw) fn();
    for (const [el, binding] of dynamic) {
      if (el.isConnected) paint(el, binding.source, binding.mode);
      else dynamic.delete(el);
    }
  };
  refresh();
  onLanguage(refresh);
}
