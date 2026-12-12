import { useEffect } from 'react';
import { tr, useLang, type Text } from '../i18n/lang';
import { applyTheme, type ThemeId } from '../theme/halls';

const SITE = { ru: 'Простое правило', en: 'Easy Rule' };
const TAGLINE = { ru: 'выставка о красоте математики', en: 'an exhibition on the beauty of mathematics' };

/** Sets the document title, language, and hall theme tokens. */
export function usePageMeta(title: Text | null, theme: ThemeId) {
  const lang = useLang();
  useEffect(() => {
    const site = tr(SITE, lang);
    document.title = title ? `${tr(title, lang)} — ${site}` : `${site} — ${tr(TAGLINE, lang)}`;
    document.documentElement.lang = lang;
    applyTheme(theme);
    document.documentElement.dataset.theme = theme === 'lobby' ? 'plaster' : `hall-${theme}`;
  }, [title, theme, lang]);
}
