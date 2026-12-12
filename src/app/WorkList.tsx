import { Link } from 'react-router';
import type { Exhibit } from '../exhibits/types';
import { useT } from '../i18n/lang';

/** Open works hang on the hall wall; the first is larger. Upcoming ones are a quiet list without links. */
export function WorkList({ works, large = false }: { works: Exhibit[]; large?: boolean }) {
  const t = useT();
  const open = works.filter((w) => w.status === 'open');
  const soon = works.filter((w) => w.status === 'soon');
  return (
    <>
      {open.length > 0 ? (
        <ul className="works" data-large={large} data-count={open.length}>
          {open.map((w) => (
            <li key={w.id}>
              <Link to={`/work/${w.id}`} className="work">
                <span className="work__window">
                  <img src={`/thumbs/${w.id}.jpg`} alt="" loading="lazy" width={800} height={600} onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
                </span>
                <span className="work__title">{t(w.title)}</span>
                <span className="work__gist">{t(w.gist)}</span>
                {w.status === 'open' ? (
                  <span className="work__author">
                    {t(w.author)}
                    {w.year ? `, ${w.year}` : ''}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {soon.length > 0 ? (
        <div className="soon">
          <h3 className="soon__title">{t({ ru: 'Готовится', en: 'In preparation' })}</h3>
          <ul className="soon__list">
            {soon.map((w) => (
              <li key={w.id}>
                <span className="soon__name">{t(w.title)}</span>
                <span className="soon__gist">{t(w.gist)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
