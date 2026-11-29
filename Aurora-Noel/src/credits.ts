import { bindStaticText, initializeLocale, tr } from './locale';

void initializeLocale().then(() => {
  document.title = tr('作品与署名') + ' · Aurora Noël';
  bindStaticText(document.querySelector('main')!);
  document.documentElement.classList.remove('loading-language');
});
