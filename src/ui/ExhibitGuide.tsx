import { useEffect, useState } from 'react';
import { exhibitGuides } from '../exhibits/guides';
import { useT } from '../i18n/lang';
import { S } from '../i18n/strings';

const SEEN_KEY = 'easy-rule:guide-seen';

/** Button placed in the top room bar to toggle the glass callout guide. */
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
      // Ignore storage access errors.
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

interface CalloutPos {
  key: string;
  text: string;
  x: number;
  y: number;
  align: 'center' | 'left' | 'right';
  arrow: 'down' | 'up' | 'right' | 'none';
}

function measureCallouts(
  guide: (typeof exhibitGuides)[string],
  t: ReturnType<typeof useT>,
): CalloutPos[] {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const out: CalloutPos[] = [];

  // 1. Canvas gesture callout (upper-left center, clear of top bar and right dock callout)
  out.push({
    key: 'canvas',
    text: t(guide.canvas),
    x: Math.round(vw * 0.34),
    y: Math.round(Math.max(100, vh * 0.24)),
    align: 'center',
    arrow: 'down',
  });

  // 2. Live formula callout (above .hlabel__rule)
  const ruleEl = document.querySelector('.hlabel__rule');
  if (guide.formula && ruleEl) {
    const r = ruleEl.getBoundingClientRect();
    if (r.width > 10 && r.height > 8) {
      out.push({
        key: 'formula',
        text: t(guide.formula),
        x: Math.round(Math.max(16, Math.min(vw - 260, r.left))),
        y: Math.round(Math.max(150, r.top - 16)),
        align: 'left',
        arrow: 'down',
      });
    }
  }

  // 3. Controls dock callout (left of .control-dock on desktop)
  const dockEl = document.querySelector('.control-dock');
  if (dockEl) {
    const r = dockEl.getBoundingClientRect();
    if (r.width > 10 && r.height > 10) {
      out.push({
        key: 'controls',
        text: t(guide.controls),
        x: Math.round(Math.max(240, r.left - 14)),
        y: Math.round(Math.max(84, Math.min(vh - 200, r.top + Math.min(80, r.height * 0.35)))),
        align: 'right',
        arrow: 'right',
      });
    }
  }

  // 4. Primary / bottom action callout (above .hbtn--primary or .console)
  const actionEl = document.querySelector('.console .hbtn--primary') ?? document.querySelector('.console');
  if (actionEl) {
    const r = actionEl.getBoundingClientRect();
    if (r.width > 10 && r.height > 10) {
      out.push({
        key: 'action',
        text: t(guide.action),
        x: Math.round(Math.min(vw - 16, Math.max(240, r.right))),
        y: Math.round(Math.max(220, r.top - 16)),
        align: 'right',
        arrow: 'down',
      });
    }
  }

  return out;
}

/**
 * Translucent glass callouts pointing directly at the live controls on desktop,
 * and a clean compact stack of glass chips on phones.
 * Click anywhere or press Escape to dismiss.
 */
export function ExhibitGuideOverlay({
  exhibitId,
  open,
  onClose,
}: {
  exhibitId: string;
  open: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const guide = exhibitGuides[exhibitId];
  const [desktop, setDesktop] = useState(() => (typeof window !== 'undefined' ? window.innerWidth > 900 && window.innerHeight > 560 : true));
  const [callouts, setCallouts] = useState<CalloutPos[]>([]);

  useEffect(() => {
    if (!open || !guide) return;
    const sync = () => {
      const isDesk = window.innerWidth > 900 && window.innerHeight > 560;
      setDesktop(isDesk);
      if (isDesk) setCallouts(measureCallouts(guide, t));
    };
    const raf = requestAnimationFrame(sync);
    window.addEventListener('resize', sync);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', sync);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, guide, t, onClose]);

  if (!open || !guide) return null;

  return (
    <div
      className="guide-overlay"
      role="dialog"
      aria-label={t(S.guideAria)}
      onClick={onClose}
    >
      {desktop ? (
        <>
          {callouts.map((c) => (
            <div
              key={c.key}
              className="glass-callout"
              data-align={c.align}
              data-arrow={c.arrow}
              style={{ left: c.x, top: c.y }}
            >
              <span className="glass-callout__dot" aria-hidden="true" />
              <span>{c.text}</span>
            </div>
          ))}
        </>
      ) : (
        <div className="guide-mobile-stack" onClick={(e) => e.stopPropagation()}>
          <div className="glass-callout glass-callout--mobile">
            <span className="glass-callout__dot" aria-hidden="true" />
            <span>{t(guide.canvas)}</span>
          </div>
          {guide.formula ? (
            <div className="glass-callout glass-callout--mobile">
              <span className="glass-callout__dot" aria-hidden="true" />
              <span>{t(guide.formula)}</span>
            </div>
          ) : null}
          <div className="glass-callout glass-callout--mobile">
            <span className="glass-callout__dot" aria-hidden="true" />
            <span>{t(guide.controls)}</span>
          </div>
          <div className="glass-callout glass-callout--mobile">
            <span className="glass-callout__dot" aria-hidden="true" />
            <span>{t(guide.action)}</span>
          </div>
        </div>
      )}
      <p className="guide-overlay__dismiss">{t(S.guideCloseHint)}</p>
    </div>
  );
}
