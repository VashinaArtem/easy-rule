import { useEffect, useState, type ReactNode } from 'react';
import { useRoom } from '../app/room';
import { useT } from '../i18n/lang';
import { S } from '../i18n/strings';

interface StageWidgetProps {
  /** Short title shown on the widget header and collapsed chip. */
  title: string;
  /** Optional even shorter label for the collapsed mobile chip. */
  chipLabel?: string;
  /** Optional subtle caption under the widget content. */
  caption?: ReactNode;
  children: ReactNode;
}

const DESKTOP_MQ = '(min-width: 901px) and (min-height: 561px)';

/**
 * Floating on-stage interactive mini-tool (e.g. Mandelbrot map, F–k map, Ebru palette, 4D w-slider).
 * Desktop: open by default in the top-right corner, collapsible with one click.
 * Mobile / narrow viewports: starts collapsed as a prominent chip at top-right so the canvas stays open.
 */
export function StageWidget({ title, chipLabel, caption, children }: StageWidgetProps) {
  const t = useT();
  const room = useRoom();
  const [open, setOpen] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(DESKTOP_MQ).matches : true));

  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_MQ);
    const onChange = (e: MediaQueryListEvent) => setOpen(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isThumb = typeof window !== 'undefined' && Boolean((window as unknown as { __THUMB__?: boolean }).__THUMB__);
  // Hide while the side sheet or guide card is open (or during clean thumbnail capture).
  if (isThumb || room.sheet !== null || room.guideOpen) return null;

  if (!open) {
    return (
      <div className="stage-widget stage-widget--collapsed">
        <button type="button" className="stage-widget__chip" onClick={() => setOpen(true)} aria-expanded="false">
          <span className="stage-widget__chip-dot" aria-hidden="true" />
          <span>{chipLabel ?? title}</span>
        </button>
      </div>
    );
  }

  return (
    <section className="stage-widget" aria-label={title}>
      <div className="stage-widget__head">
        <span className="stage-widget__title">{title}</span>
        <button
          type="button"
          className="stage-widget__min"
          onClick={() => setOpen(false)}
          aria-label={t(S.minimize)}
          title={t(S.minimize)}
        >
          −
        </button>
      </div>
      <div className="stage-widget__body">{children}</div>
      {caption ? <div className="stage-widget__caption">{caption}</div> : null}
    </section>
  );
}
