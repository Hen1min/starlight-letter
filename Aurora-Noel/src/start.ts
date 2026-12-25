import './ui/style.css';
import { initializeLocale, tr } from './locale';
import { gift } from './personalization';

void initializeLocale().then(() => {
  document.querySelector('#boot small')!.textContent = tr('正在点亮星光');
  document.title = gift.shareTitle;
  const description = document.querySelector<HTMLMetaElement>('meta[name="description"]')!;
  description.content = gift.shareDescription;
  document.querySelector<HTMLMetaElement>('meta[property="og:title"]')!.content = gift.shareTitle;
  document
    .querySelector<HTMLMetaElement>('meta[property="og:description"]')!
    .setAttribute('content', gift.shareDescription);
  return import('./main');
});
