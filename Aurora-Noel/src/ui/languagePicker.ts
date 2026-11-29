import { currentLocale, languageNames, onLanguage, selectLocale, tr } from '../locale';
import { bindDialog } from './dialog';
import { icon } from './icons';

export const languageTrigger = `<button id="language" type="button" aria-label="语言" title="语言">
  ${icon('globe')}
</button>`;

export function languagePanel(brand: string) {
  const choices = Object.entries(languageNames).map(([code, name]) =>
    `<button type="button" data-language="${code}" aria-pressed="false"><bdi lang="${code}">${name}</bdi><i aria-hidden="true">✓</i></button>`
  ).join('');
  return `<dialog id="language-panel" aria-modal="true" aria-labelledby="language-title">
    <div class="dialog-head">${brand}<button type="button" aria-label="返回" data-dismiss>${icon('close')}</button></div>
    <h2 id="language-title">语言</h2>
    <div class="language-list" role="group" aria-labelledby="language-title">${choices}</div>
    <p class="language-error" role="status"></p>
  </dialog>`;
}

export function bindLanguagePicker() {
  const trigger = document.querySelector<HTMLButtonElement>('#language')!;
  const panel = document.querySelector<HTMLDialogElement>('#language-panel')!;
  const list = panel.querySelector<HTMLElement>('.language-list')!;
  const error = panel.querySelector<HTMLElement>('.language-error')!;
  const choices = Array.from(list.querySelectorAll<HTMLButtonElement>('button'));
  let pending: AbortController | undefined;
  function sync() {
    const code = currentLocale();
    trigger.setAttribute('aria-label', tr('语言') + ' · ' + languageNames[code]);
    for (const choice of choices) choice.setAttribute('aria-pressed', String(choice.dataset.language === code));
  }
  sync();
  const unsubscribe = onLanguage(sync);
  const dialog = bindDialog(panel, [trigger], () => {
    error.textContent = '';
    list.querySelector<HTMLButtonElement>('[aria-pressed="true"]')!.focus();
  }, () => {
    pending?.abort();
    list.removeAttribute('aria-busy');
  });
  list.onclick = async event => {
    const choice = (event.target as Element).closest<HTMLButtonElement>('button[data-language]');
    if (!choice) return;
    pending?.abort();
    const selection = new AbortController();
    pending = selection;
    error.textContent = '';
    list.setAttribute('aria-busy', 'true');
    try {
      await selectLocale(choice.dataset.language!, true, selection.signal);
      if (!selection.signal.aborted) dialog.close();
    } catch {
      if (!selection.signal.aborted) error.textContent = tr('语言加载失败，请重试。');
    } finally {
      if (pending === selection) { pending = undefined; list.removeAttribute('aria-busy'); }
    }
  };
  list.onkeydown = event => {
    const index = choices.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length;
    const right = document.documentElement.dir === 'rtl' ? -1 : 1;
    const destinations: Record<string, number> = {
      ArrowDown: index + columns, ArrowUp: index - columns,
      ArrowRight: index + right, ArrowLeft: index - right, Home: 0, End: choices.length - 1,
    };
    if (!(event.key in destinations)) return;
    event.preventDefault();
    choices[Math.max(0, Math.min(choices.length - 1, destinations[event.key]))].focus();
  };
  return () => { unsubscribe(); dialog.dispose(); list.onclick = null; list.onkeydown = null; };
}
