import { useEffect, useState } from 'react';
import { exhibitGuides, type GuideDemoKind } from '../exhibits/guides';
import { useT } from '../i18n/lang';
import { S } from '../i18n/strings';

const SEEN_KEY = 'easy-rule:guide-seen';

/** Button placed in the top room bar to toggle the interactive glass guide + animated gesture demo. */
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
      // Ignore storage restrictions
    }
  }, []);

  const handleClick = () => {
    setPulse(false);
    try {
      window.sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      // Ignore storage restrictions
    }
    onToggle();
  };

  return (
    <button
      type="button"
      className="guide-btn"
      data-pulse={pulse ? 'true' : undefined}
      aria-expanded={open}
      aria-label={t(S.guideAria)}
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
  align: 'left' | 'right' | 'center';
  arrow: 'down' | 'right' | 'left' | 'none';
}

interface DemoAnchor {
  x: number;
  y: number;
}

function measureCallouts(
  guide: (typeof exhibitGuides)[string],
  t: ReturnType<typeof useT>,
): CalloutPos[] {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const out: CalloutPos[] = [];

  // 1. Live formula callout (above .hlabel__rule)
  const ruleEl = document.querySelector('.hlabel__rule');
  if (guide.formula && ruleEl) {
    const r = ruleEl.getBoundingClientRect();
    if (r.width > 10 && r.height > 8) {
      out.push({
        key: 'formula',
        text: t(guide.formula),
        x: Math.round(Math.max(16, Math.min(vw - 260, r.left))),
        y: Math.round(Math.max(150, r.top - 18)),
        align: 'left',
        arrow: 'down',
      });
    }
  }

  // 2. Controls dock callout (left of .control-dock on desktop)
  const dockEl = document.querySelector('.control-dock');
  if (dockEl) {
    const r = dockEl.getBoundingClientRect();
    if (r.width > 10 && r.height > 10) {
      out.push({
        key: 'controls',
        text: t(guide.controls),
        x: Math.round(Math.max(240, r.left - 14)),
        y: Math.round(Math.max(88, Math.min(vh - 200, r.top + Math.min(82, r.height * 0.35)))),
        align: 'right',
        arrow: 'right',
      });
    }
  }

  // 3. Single primary action callout (above .console)
  const actionEl = document.querySelector('.console .hbtn--primary') ?? document.querySelector('.console');
  if (actionEl) {
    const r = actionEl.getBoundingClientRect();
    if (r.width > 10 && r.height > 10) {
      const targetX = Math.min(vw - 20, r.right);
      out.push({
        key: 'action',
        text: t(guide.action),
        x: Math.round(Math.max(240, targetX)),
        y: Math.round(Math.max(140, r.top - 16)),
        align: 'right',
        arrow: 'down',
      });
    }
  }

  return out;
}

/** Finds a real interactive handle (.handle or .chladni__stud) if present, else center-left of stage. */
function measureDemoAnchor(kind: GuideDemoKind): DemoAnchor {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (kind === 'drag-handle') {
    const handle = document.querySelector('.handle, .chladni__stud');
    if (handle) {
      const r = handle.getBoundingClientRect();
      if (r.width > 4 && r.height > 4) {
        return { x: Math.round(r.left + r.width * 0.5), y: Math.round(r.top + r.height * 0.5) };
      }
    }
  }
  const compact = vw <= 900;
  return {
    x: Math.round(compact ? vw * 0.5 : vw * 0.43),
    y: Math.round(compact ? vh * 0.36 : vh * 0.44),
  };
}

/**
 * Animated drawn ghost cursor in accent cobalt blue showing the exact physical gesture on the canvas
 * (drawing a closed loop, grabbing a root/pin handle, painting a trail, orbiting, zooming, or scrubbing).
 */
function GhostCursorDemo({
  kind,
  label,
  anchor,
}: {
  kind: GuideDemoKind;
  label: string;
  anchor: DemoAnchor;
}) {
  return (
    <div
      className="ghost-demo"
      data-kind={kind}
      style={{ left: anchor.x, top: anchor.y }}
      aria-hidden="true"
    >
      <svg className="ghost-demo__svg" viewBox="-120 -95 240 190" width="240" height="190">
        {kind === 'draw-loop' ? (
          <>
            <path
              className="ghost-demo__path ghost-demo__path--loop"
              d="M -52,0 C -52,-46 10,-62 46,-28 C 76,2 56,56 8,54 C -36,52 -52,32 -52,0 Z"
              fill="none"
            />
            <g className="ghost-demo__cursor ghost-demo__cursor--loop">
              <circle r="11" className="ghost-demo__ring" />
              <path className="ghost-demo__arrow" d="M 0,0 L 0,21 L 6,16 L 11,24 L 14,22 L 9,14 L 16,13 Z" />
            </g>
          </>
        ) : null}

        {kind === 'drag-handle' ? (
          <>
            <circle cx="0" cy="0" r="14" className="ghost-demo__grab-ring" />
            <path
              className="ghost-demo__path ghost-demo__path--drag"
              d="M 0,0 Q 48,-36 86,8"
              fill="none"
            />
            <circle cx="86" cy="8" r="5" className="ghost-demo__target-dot" />
            <g className="ghost-demo__cursor ghost-demo__cursor--drag">
              <circle r="10" className="ghost-demo__ring" />
              <path className="ghost-demo__arrow" d="M 0,0 L 0,21 L 6,16 L 11,24 L 14,22 L 9,14 L 16,13 Z" />
            </g>
          </>
        ) : null}

        {kind === 'paint-trail' ? (
          <>
            <path
              className="ghost-demo__path ghost-demo__path--paint"
              d="M -82,22 C -46,-36 -4,38 36,-18 C 58,-46 76,-10 88,8"
              fill="none"
            />
            <g className="ghost-demo__cursor ghost-demo__cursor--paint">
              <circle r="11" className="ghost-demo__ring" />
              <path className="ghost-demo__arrow" d="M 0,0 L 0,21 L 6,16 L 11,24 L 14,22 L 9,14 L 16,13 Z" />
            </g>
          </>
        ) : null}

        {kind === 'drag-orbit' ? (
          <>
            <path
              className="ghost-demo__path ghost-demo__path--orbit"
              d="M -72,10 Q 0,-36 72,10"
              fill="none"
            />
            <g className="ghost-demo__cursor ghost-demo__cursor--orbit">
              <circle r="10" className="ghost-demo__ring" />
              <path className="ghost-demo__arrow" d="M 0,0 L 0,21 L 6,16 L 11,24 L 14,22 L 9,14 L 16,13 Z" />
            </g>
          </>
        ) : null}

        {kind === 'scrub-x' ? (
          <>
            <path className="ghost-demo__path ghost-demo__path--scrub" d="M -74,0 L 74,0" fill="none" />
            <g className="ghost-demo__cursor ghost-demo__cursor--scrub">
              <circle r="10" className="ghost-demo__ring" />
              <path className="ghost-demo__arrow" d="M 0,0 L 0,21 L 6,16 L 11,24 L 14,22 L 9,14 L 16,13 Z" />
            </g>
          </>
        ) : null}

        {kind === 'pinch-zoom' ? (
          <>
            <circle cx="0" cy="0" r="14" className="ghost-demo__zoom-wave ghost-demo__zoom-wave--1" />
            <circle cx="0" cy="0" r="28" className="ghost-demo__zoom-wave ghost-demo__zoom-wave--2" />
            <g className="ghost-demo__cursor ghost-demo__cursor--zoom">
              <circle r="10" className="ghost-demo__ring" />
              <path className="ghost-demo__arrow" d="M 0,0 L 0,21 L 6,16 L 11,24 L 14,22 L 9,14 L 16,13 Z" />
            </g>
          </>
        ) : null}
      </svg>
      <span className="ghost-demo__label">{label}</span>
    </div>
  );
}

/** Floating translucent glass callouts + animated ghost cursor demo on `? Гид`. */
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
  const [callouts, setCallouts] = useState<CalloutPos[]>([]);
  const [anchor, setAnchor] = useState<DemoAnchor>({ x: 520, y: 340 });
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (!open || !guide) return;
    const update = () => {
      const compact = window.innerWidth <= 900 || window.innerHeight <= 560;
      setIsMobile(compact);
      setAnchor(measureDemoAnchor(guide.demo));
      if (!compact) setCallouts(measureCallouts(guide, t));
    };
    const raf = requestAnimationFrame(update);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('resize', update);
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', update);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, guide, t, onClose]);

  if (!open || !guide) return null;

  return (
    <div
      className="guide-overlay"
      role="dialog"
      aria-label={t(S.guideTitle)}
      onClick={onClose}
    >
      {/* Live animated drawn ghost cursor showing exactly what to touch/drag/draw */}
      <GhostCursorDemo kind={guide.demo} label={t(guide.demoLabel)} anchor={anchor} />

      {isMobile ? (
        <div className="guide-mobile-stack" aria-live="polite">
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
      ) : (
        callouts.map((c) => (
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
        ))
      )}

      <div className="guide-overlay__dismiss">{t(S.guideCloseHint)}</div>
    </div>
  );
}
