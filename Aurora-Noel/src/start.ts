import './ui/style.css';
import { initializeLocale, onLanguage, tr } from './locale';

void initializeLocale().then(() => {
  document.querySelector('#boot small')!.textContent = tr('正在点亮星光');
  const description = document.querySelector<HTMLMetaElement>('meta[name="description"]')!;
  const updateDescription = () => {
    description.content = tr('在极光与飘雪之间，用手势点亮属于你的圣诞星树。');
  };
  updateDescription();
  onLanguage(updateDescription);
  return import('./main');
});
