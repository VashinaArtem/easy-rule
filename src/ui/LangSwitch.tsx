import { LANGS, setLang, useLang, tr } from '../i18n/lang';
import { S } from '../i18n/strings';

const NAMES = { ru: 'RU', en: 'EN' } as const;
const FULL = { ru: 'Русский', en: 'English' } as const;

export function LangSwitch({ className = '' }: { className?: string }) {
  const lang = useLang();
  return (
    <div className={`lang-switch ${className}`} role="group" aria-label={tr(S.language, lang)}>
      {LANGS.map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={l === lang} aria-label={FULL[l]} onClick={() => setLang(l)}>
          {NAMES[l]}
        </button>
      ))}
    </div>
  );
}
