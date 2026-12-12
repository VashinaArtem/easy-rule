import { setLang, useLang, tr } from '../i18n/lang';
import { S } from '../i18n/strings';

const NAMES = { ru: 'RU', en: 'EN' } as const;
const FULL = { ru: 'Русский', en: 'English' } as const;

export function LangSwitch({ className = '' }: { className?: string }) {
  const lang = useLang();
  const next = lang === 'ru' ? 'en' : 'ru';
  return (
    <div className={`lang-switch ${className}`} role="group" aria-label={tr(S.language, lang)}>
      <button type="button" lang={next} aria-label={FULL[next]} onClick={() => setLang(next)}>
        {NAMES[lang]}
      </button>
    </div>
  );
}
