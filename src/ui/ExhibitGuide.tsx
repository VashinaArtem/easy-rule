import { useEffect, useState } from 'react';
import { exhibitGuides } from '../exhibits/guides';
import { useT } from '../i18n/lang';
import { S } from '../i18n/strings';

const SEEN_KEY = 'easy-rule:guide-seen';

interface ExhibitGuideProps {
  exhibitId: string;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}

/** Button placed in the top room bar to toggle the non-intrusive exhibit guide. */
export function GuideButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const t = useT();
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && !window.sessionStorage.getItem(SEEN_KEY)) {
        setPulse(true);
        const id = window.setTimeout(() => setPulse(false), 5500);
        return () => window.clearTimeout(id);
      }
    } catch {
      // Ignore storage access errors in restricted browsers.
    }
  }, []);

  const handleClick = () => {
    setPulse(false);
    try {
      window.sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      // Ignore storage errors.
    }
    onToggle();
  };

  return (
    <button
      type="button"
      className="guide-btn"
      aria-expanded={open}
      aria-label={t(S.guideAria)}
      data-pulse={pulse || undefined}
      onClick={handleClick}
    >
      <span className="guide-btn__mark" aria-hidden="true">
        ?
      </span>
      <span className="guide-btn__label">{t(S.guideBtn)}</span>
    </button>
  );
}

/** Compact non-blocking guide card: plain summary, 3 hands-on steps, control glossary. */
export function ExhibitGuideCard({ exhibitId, open, onClose }: Omit<ExhibitGuideProps, 'onToggle'>) {
  const t = useT();
  const guide = exhibitGuides[exhibitId];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !guide) return null;

  return (
    <aside className="guide-card" role="region" aria-label={t(S.guideAria)}>
      <div className="guide-card__head">
        <h2 className="guide-card__title">{t(S.guideAria)}</h2>
        <button type="button" className="guide-card__close" onClick={onClose} aria-label={t(S.close)}>
          ×
        </button>
      </div>
      <div className="guide-card__body">
        <p className="guide-card__summary">{t(guide.summary)}</p>

        <h3 className="guide-card__section">{t(S.guideTry)}</h3>
        <ol className="guide-card__steps">
          {guide.steps.map((step, i) => (
            <li key={i}>{t(step)}</li>
          ))}
        </ol>

        {guide.controls.length > 0 ? (
          <>
            <h3 className="guide-card__section">{t(S.guideControls)}</h3>
            <dl className="guide-card__controls">
              {guide.controls.map((c, i) => (
                <div key={i} className="guide-card__control">
                  <dt>{t(c.label)}</dt>
                  <dd>{t(c.desc)}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : null}
      </div>
    </aside>
  );
}
