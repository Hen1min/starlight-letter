export function bindDialog(
  dialog: HTMLDialogElement,
  triggers: HTMLElement[],
  onOpen?: () => void,
  onDismiss?: () => void,
) {
  const events = new AbortController();
  const options = { signal: events.signal };
  const closeButton = dialog.querySelector<HTMLButtonElement>('[data-dismiss]')!;
  const shade = document.querySelector<HTMLElement>('#dialog-shade')!;
  const native = typeof dialog.showModal === 'function';
  let opener: HTMLElement | null = null;

  function close() {
    if (!dialog.hasAttribute('open')) return;
    onDismiss?.();
    if (native) dialog.close();
    else {
      dialog.removeAttribute('open');
      shade.hidden = true;
    }
    opener?.setAttribute('aria-expanded', 'false');
    opener?.focus({ preventScroll: true });
  }

  for (const trigger of triggers) {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', dialog.id);
    trigger.setAttribute('aria-expanded', 'false');
    trigger.addEventListener('click', () => {
      if (document.querySelector('dialog[open]')) return;
      opener = trigger;
      if (native) dialog.showModal();
      else {
        shade.hidden = false;
        dialog.dataset.fallback = 'true';
        dialog.setAttribute('open', '');
        closeButton.focus();
      }
      trigger.setAttribute('aria-expanded', 'true');
      onOpen?.();
    }, options);
  }
  closeButton.addEventListener('click', close, options);
  shade.addEventListener('click', close, options);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); }, options);
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) close();
  }, options);
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (!native && event.key === 'Tab') {
      const focusable = dialog.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]');
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
  }, options);
  return { close, dispose: () => { close(); events.abort(); } };
}
