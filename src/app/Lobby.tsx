import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { exhibitsInHall, halls, openExhibits } from '../exhibits/registry';
import { useLang, useT, type Lang } from '../i18n/lang';
import { S } from '../i18n/strings';
import { creatorEmail, creatorName } from '../site/creator';
import { themes, type ThemeId } from '../theme/halls';
import { LangSwitch } from '../ui/LangSwitch';
import { Hero } from './Hero';
import { WorkList } from './WorkList';
import { usePageMeta } from './usePageMeta';

function worksCount(n: number, lang: Lang): string {
  if (lang === 'en') return `${n} ${n === 1 ? 'work' : 'works'} open`;
  const m10 = n % 10;
  const m100 = n % 100;
  const word =
    m10 === 1 && m100 !== 11
      ? 'работа открыта'
      : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)
        ? 'работы открыто'
        : 'работ открыто';
  return `${n} ${word}`;
}

function hallVars(id: ThemeId): CSSProperties {
  const th = themes[id];
  return {
    '--wall': th.wall,
    '--surface': th.surface,
    '--line': th.line,
    '--ink': th.ink,
    '--ink-soft': th.inkSoft,
    '--ui': th.ui,
    colorScheme: th.scheme,
  } as CSSProperties;
}

export function Lobby() {
  usePageMeta(null, 'lobby');
  const lang = useLang();
  const t = useT();
  return (
    <>
      <LangSwitch className="lobby__lang" />
      <Hero />
      <main id="content" className="lobby">
        <section className="statement" aria-labelledby="statement-title">
          <h2 id="statement-title" className="visually-hidden">
            {t({ ru: 'О выставке', en: 'About the exhibition' })}
          </h2>
          <p className="statement__lead">
            {t({
              ru: 'Каждая работа здесь — одно короткое правило. Повторите его тысячу раз, и из него вырастет бесконечная граница, непредсказуемая траектория или узор из песка, собранный звуком.',
              en: 'Each work here is one short rule. Repeat it a thousand times and an infinite boundary, an unpredictable trajectory, or a pattern of sand gathered by sound may grow from it.',
            })}
          </p>
          <p className="statement__text">
            {t({
              ru: 'Изображения не нарисованы заранее: ваш браузер вычисляет их прямо сейчас по настоящим формулам. Поэтому их можно трогать: приближать, поворачивать, менять числа в правиле и смотреть, что из этого выйдет. Знать математику не нужно, достаточно любопытства.',
              en: 'Images are not pre-drawn: your browser computes them right now from real formulas. So you can touch them: zoom in, rotate, change numbers in the rule, and see what happens. You do not need to know mathematics, only curiosity.',
            })}
          </p>
        </section>

        <section className="route" aria-labelledby="route-title">
          <h2 id="route-title" className="route__title">
            {t({ ru: 'Маршрут', en: 'Route' })}
          </h2>
          <p className="route__meta">
            {t({ ru: 'Пять залов', en: 'Five halls' })}, {worksCount(openExhibits.length, lang)}
          </p>
          <ol className="halls">
            {halls.map((hall) => (
              <li key={hall.id} className="hall-row" data-hall={hall.id} style={hallVars(hall.id)}>
                <div className="hall-row__head">
                  <span className="hall-row__numeral" aria-hidden="true">
                    {hall.numeral}
                  </span>
                  <h3 className="hall-row__title">
                    <Link to={`/hall/${hall.id}`}>
                      <span className="visually-hidden">
                        {t(S.hall)} {hall.numeral}.{' '}
                      </span>
                      {t(hall.title)}
                    </Link>
                  </h3>
                  <p className="hall-row__lead">{t(hall.lead)}</p>
                </div>
                <WorkList works={exhibitsInHall(hall.id)} />
              </li>
            ))}
          </ol>
        </section>
      </main>
      <Colophon />
    </>
  );
}

export function Colophon() {
  const t = useT();
  return (
    <footer className="colophon">
      <div className="colophon__inner">
        <div className="colophon__mast">
          <p className="colophon__name">{t(S.site)}</p>
          <p className="colophon__creator">
            <span className="colophon__creator-name">{t(creatorName)}</span>
            {creatorEmail ? (
              <a className="colophon__email" href={`mailto:${creatorEmail}`}>
                {creatorEmail}
              </a>
            ) : null}
          </p>
        </div>
        <p>
          {t({
            ru: 'Онлайн-выставка о красоте математики. Все изображения вычисляются в браузере через WebGL2 по описанным на этикетках формулам; приближения и ограничения точности указаны в документации проекта.',
            en: 'An online exhibition on the beauty of mathematics. All images are computed in the browser with WebGL2 from the formulas on the labels; approximations and precision limits are noted in the project documentation.',
          })}
        </p>
        <p>{t({ ru: 'Шрифты: Literata (TypeTogether) и Inter (Rasmus Andersson).', en: 'Fonts: Literata (TypeTogether) and Inter (Rasmus Andersson).' })}</p>
      </div>
    </footer>
  );
}
