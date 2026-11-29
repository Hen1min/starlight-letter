import { tr, onLanguage } from '../locale';
import opus from '../media/christmas.ogg?url';
import mp3 from '../media/christmas.mp3?url';
import { icon } from './icons';

export function bindMusic(
  button: HTMLButtonElement,
  audio: HTMLAudioElement,
  report: (text: string) => void,
) {
  const formats = audio.canPlayType('audio/ogg; codecs="opus"') ? [opus, mp3] : [mp3];
  const preference = 'aurora-music-muted';
  let state: 'off' | 'waiting' | 'playing' = 'waiting';
  let format = -1;
  let attempt = 0;
  try {
    if (localStorage.getItem(preference) === '1') state = 'off';
  } catch { /* Private browsing can restrict storage. */ }

  function sync() {
    const enabled = state !== 'off';
    button.setAttribute('aria-pressed', String(enabled));
    button.title = tr(state === 'waiting' ? '轻点页面后播放，点此静音' : enabled ? '静音' : '播放背景音乐');
    button.setAttribute('aria-label', tr('背景音乐'));
    button.innerHTML = icon(enabled ? 'sound' : 'silent') +
      '<span></span>';
    button.querySelector('span')!.textContent = tr(enabled ? '静音' : '开启音乐');
  }
  function pause() {
    ++attempt;
    state = 'off';
    audio.pause();
    sync();
  }
  function play(changeSource = false) {
    const current = ++attempt;
    state = 'playing';
    if (format < 0 || changeSource) {
      if (format < 0) format = 0;
      audio.preload = 'auto';
      audio.src = formats[format];
      audio.load();
    }
    sync();
    void audio.play().catch((error: DOMException) => {
      if (current !== attempt || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') {
        state = 'waiting';
        sync();
      } else if (error.name === 'NotSupportedError') tryNext();
      else unavailable();
    });
  }
  function unavailable() {
    format = -1;
    pause();
    report('音乐暂时无法播放，可再点一次重试');
  }
  function tryNext() {
    if (state === 'off') return;
    if (format + 1 < formats.length) {
      ++format;
      play(true);
    } else unavailable();
  }
  button.onclick = () => {
    if (state !== 'off') pause();
    else play(!!audio.error);
    try {
      localStorage.setItem(preference, state === 'off' ? '1' : '0');
    } catch { /* The current page still honors the choice. */ }
  };
  const unlock = (event: Event) => {
    if (event.isTrusted && !button.contains(event.target as Node) && state === 'waiting') play();
  };
  for (const event of ['click', 'keydown', 'touchend']) document.addEventListener(event, unlock, true);
  audio.onerror = () => { if (audio.error) tryNext(); };
  audio.onpause = () => {
    if (state === 'playing' && audio.paused && !audio.error) pause();
  };
  const autoStart = () => {
    if (state === 'waiting' && !document.hidden) play();
  };
  // Give the first scene frame priority over the audio download.
  requestAnimationFrame(() => requestAnimationFrame(autoStart));
  document.addEventListener('visibilitychange', autoStart);
  window.addEventListener('pagehide', () => {
    if (state !== 'off') {
      ++attempt;
      state = 'waiting';
      audio.pause();
      sync();
    }
  });
  onLanguage(sync);
  window.addEventListener('pageshow', e => { if (e.persisted) autoStart(); });
  sync();
}
