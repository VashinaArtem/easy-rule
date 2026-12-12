import { Link, Navigate, useParams } from 'react-router';
import { exhibitsInHall, getHall, hallAliases, halls } from '../exhibits/registry';
import { useT } from '../i18n/lang';
import { S } from '../i18n/strings';
import { LangSwitch } from '../ui/LangSwitch';
import { Colophon } from './Lobby';
import { NotFound } from './NotFound';
import { WorkList } from './WorkList';
import { usePageMeta } from './usePageMeta';

export function HallPage() {
  const { hallId } = useParams();
  const alias = hallId ? hallAliases[hallId] : undefined;
  if (alias) return <Navigate to={`/hall/${alias}`} replace />;
  const hall = getHall(hallId);
  return hall ? <HallView key={hall.id} hallId={hall.id} /> : <NotFound />;
}

function HallView({ hallId }: { hallId: string }) {
  const t = useT();
  const hall = getHall(hallId)!;
  usePageMeta({ ru: `Зал ${hall.numeral}. ${t(hall.title)}`, en: `Hall ${hall.numeral}. ${t(hall.title)}` }, hall.id);
  const i = halls.indexOf(hall);
  const prev = halls[i - 1];
  const next = halls[i + 1];

  return (
    <>
      <header className="hall-top">
        <Link to="/" className="hall-top__home">
          {t(S.site)}
        </Link>
        <LangSwitch />
      </header>
      <main id="content" className="hall-page">
        <div className="hall-page__head">
          <p className="hall-page__numeral" aria-hidden="true">
            {hall.numeral}
          </p>
          <h1 className="hall-page__title">
            <span className="visually-hidden">
              {t(S.hall)} {hall.numeral}.{' '}
            </span>
            {t(hall.title)}
          </h1>
          <p className="hall-page__lead">{t(hall.lead)}</p>
        </div>
        <WorkList works={exhibitsInHall(hall.id)} large />
        <nav className="hall-nav" aria-label={t({ ru: 'Другие залы', en: 'Other halls' })}>
          {prev ? (
            <Link to={`/hall/${prev.id}`} rel="prev">
              <span>{t({ ru: 'Предыдущий зал', en: 'Previous hall' })}</span>
              {prev.numeral}. {t(prev.title)}
            </Link>
          ) : (
            <Link to="/">
              <span>{t({ ru: 'Начало', en: 'Start' })}</span>
              {t({ ru: 'Фойе', en: 'Lobby' })}
            </Link>
          )}
          {next ? (
            <Link to={`/hall/${next.id}`} rel="next">
              <span>{t({ ru: 'Следующий зал', en: 'Next hall' })}</span>
              {next.numeral}. {t(next.title)}
            </Link>
          ) : null}
        </nav>
      </main>
      <Colophon />
    </>
  );
}
