import type { Lang } from '../../i18n/lang';

const MINUS = '−';

function fmt(x: number, digits: number, lang: Lang) {
  const s = Math.abs(x).toFixed(digits);
  return lang === 'ru' ? s.replace('.', ',') : s;
}

/** Complex number formatted for the active locale, e.g. "−0,745 + 0,113i". */
export function formatComplex(re: number, im: number, digits = 4, lang: Lang = 'ru'): string {
  const sRe = (re < 0 ? MINUS : '') + fmt(re, digits, lang);
  return `${sRe} ${im < 0 ? MINUS : '+'} ${fmt(im, digits, lang)}i`;
}

export function formatNum(x: number, digits = 2, lang: Lang = 'ru'): string {
  return (x < 0 ? MINUS : '') + fmt(x, digits, lang);
}

export { formatNum as formatNumber };

/** Magnification relative to the initial view, e.g. "×1,2·10⁶". */
export function formatZoom(z: number, lang: Lang = 'ru'): string {
  const sep = (s: string) => (lang === 'ru' ? s.replace('.', ',') : s);
  if (z < 1000) return `×${sep(z.toFixed(z < 10 ? 1 : 0))}`;
  const e = Math.floor(Math.log10(z));
  const m = z / 10 ** e;
  const sup = String(e)
    .split('')
    .map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])
    .join('');
  return `×${sep(m.toFixed(1))}·10${sup}`;
}
