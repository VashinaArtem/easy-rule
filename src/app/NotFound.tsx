import { Link } from 'react-router';
import { useT } from '../i18n/lang';
import { usePageMeta } from './usePageMeta';

const TITLE = { ru: 'Этой страницы нет', en: 'This page does not exist' };

export function NotFound() {
  const t = useT();
  usePageMeta(TITLE, 'lobby');
  return (
    <main id="content" className="not-found">
      <p className="formula not-found__rule">z → ∞</p>
      <h1>{t(TITLE)}</h1>
      <p>{t({ ru: 'Адрес ушёл в бесконечность. Вернитесь в фойе и выберите зал.', en: 'The address wandered off to infinity. Return to the lobby and pick a hall.' })}</p>
      <Link to="/" className="text-link">
        {t({ ru: 'Вернуться в фойе', en: 'Back to lobby' })}
      </Link>
    </main>
  );
}
