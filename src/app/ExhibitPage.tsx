import { Component, lazy, Suspense, useEffect, useRef, useState, type ComponentType, type LazyExoticComponent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { getHall, getOpenExhibit, neighbours, retiredExhibits } from '../exhibits/registry';
import type { ArtworkProps, Hall, OpenExhibit } from '../exhibits/types';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useT } from '../i18n/lang';
import { S } from '../i18n/strings';
import { ArtworkError } from '../ui/controls';
import { ExhibitGuideOverlay, GuideButton } from '../ui/ExhibitGuide';
import { observeComposition } from './composition';
import { LangSwitch } from '../ui/LangSwitch';
import { NotFound } from './NotFound';
import { RoomContext, type SheetTab } from './room';
import { usePageMeta } from './usePageMeta';

const DESKTOP_MQ = '(min-width: 901px) and (min-height: 561px)';

const lazyCache = new Map<string, LazyExoticComponent<ComponentType<ArtworkProps>>>();
function artworkFor(exhibit: OpenExhibit) {
  let c = lazyCache.get(exhibit.id);
  if (!c) {
    c = lazy(exhibit.load);
    lazyCache.set(exhibit.id, c);
  }
  return c;
}

class ArtworkBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: unknown) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  render() {
    return this.state.error ? <ArtworkError message={this.state.error} /> : this.props.children;
  }
}

export function ExhibitPage() {
  const { workId } = useParams();
  const exhibit = getOpenExhibit(workId);
  if (!exhibit) {
    const hall = workId ? retiredExhibits[workId] : undefined;
    return hall ? <Retired hall={getHall(hall)!} /> : <NotFound />;
  }
  return <HallRoom key={exhibit.id} exhibit={exhibit} />;
}

function Retired({ hall }: { hall: Hall }) {
  const t = useT();
  usePageMeta(S.retiredTitle, hall.id);
  return (
    <main id="content" className="not-found">
      <h1>{t(S.retiredTitle)}</h1>
      <p>
        <Link className="text-link" to={`/hall/${hall.id}`}>
          {t(S.retiredLink)} {hall.numeral}. {t(hall.title)}
        </Link>
      </p>
    </main>
  );
}

function RoomBar({
  exhibit,
  hall,
  guideOpen,
  onToggleGuide,
}: {
  exhibit: OpenExhibit;
  hall: Hall;
  guideOpen: boolean;
  onToggleGuide: () => void;
}) {
  const t = useT();
  const { prev, next } = neighbours(exhibit.id);
  return (
    <header className="room__bar">
      <nav aria-label={t(S.youAreHere)} className="room__where">
        <Link to="/" className="room__home">
          {t(S.site)}
        </Link>
        <Link to={`/hall/${hall.id}`} className="room__hall">
          {hall.numeral}. {t(hall.title)}
        </Link>
      </nav>
      <nav aria-label={t(S.route)} className="room__route">
        {prev ? (
          <Link to={`/work/${prev.id}`} className="room__step" rel="prev">
            <span className="room__step-dir">{t(S.back)}</span>
            <span className="room__step-title">{t(prev.title)}</span>
          </Link>
        ) : null}
        {next ? (
          <Link to={`/work/${next.id}`} className="room__step" rel="next">
            <span className="room__step-dir">{t(S.next)}</span>
            <span className="room__step-title">{t(next.title)}</span>
          </Link>
        ) : (
          <Link to="/" className="room__step" rel="next">
            <span className="room__step-dir">{t(S.toLobby)}</span>
            <span className="room__step-title">{t(S.endOfRoute)}</span>
          </Link>
        )}
        <GuideButton open={guideOpen} onToggle={onToggleGuide} />
        <LangSwitch className="room__lang" />
      </nav>
    </header>
  );
}

function ArtworkStage({ exhibit }: { exhibit: OpenExhibit }) {
  const t = useT();
  const reducedMotion = useReducedMotion();
  const Artwork = artworkFor(exhibit);
  return (
    <main id="content" className="room__stage">
      <ArtworkBoundary>
        <Suspense fallback={<p className="room__loading">{t(S.loading)}</p>}>
          <Artwork reducedMotion={reducedMotion} />
        </Suspense>
      </ArtworkBoundary>
    </main>
  );
}

/**
 * Unified museum room:
 * - Bottom-left: Title + live interactive formula + "About" button (opens left museum sheet).
 * - Bottom-center (optional): Live dynamic status caption right under the sculpture/figure.
 * - Bottom-right: One primary "wow" action button per exhibit (zero clutter, zero horizontal scrolling).
 * - Right (desktop) / compact bottom drawer (mobile): Collapsible "Controls" dock with all settings & presets.
 */
function HallRoom({ exhibit }: { exhibit: OpenExhibit }) {
  const hall = getHall(exhibit.hall)!;
  usePageMeta(exhibit.title, hall.id);
  const t = useT();
  const [rule, setRule] = useState<HTMLElement | null>(null);
  const [hint, setHint] = useState<HTMLElement | null>(null);
  const [action, setAction] = useState<HTMLElement | null>(null);
  const [caption, setCaption] = useState<HTMLElement | null>(null);
  const [understand, setUnderstand] = useState<HTMLElement | null>(null);
  const [explore, setExplore] = useState<HTMLElement | null>(null);
  const [dock, setDock] = useState<HTMLElement | null>(null);
  const [sheet, setSheetState] = useState<SheetTab | null>(null);
  const [guideOpen, setGuideOpenState] = useState(false);
  const [dockOpen, setDockOpenState] = useState(false);
  const label = useRef<HTMLElement>(null);

  useEffect(() => observeComposition(label.current!), []);

  useEffect(() => {
    if (!dockOpen || guideOpen || sheet) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDockOpenState(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [dockOpen, guideOpen, sheet]);

  const setSheet = (tab: SheetTab | null) => {
    setSheetState(tab);
    if (tab !== null) {
      setGuideOpenState(false);
      // On small screens, close Controls drawer so About drawer has clean space
      if (typeof window !== 'undefined' && !window.matchMedia(DESKTOP_MQ).matches) {
        setDockOpenState(false);
      }
    }
  };
  const setGuideOpen = (open: boolean) => {
    setGuideOpenState(open);
    if (open) setSheetState(null);
  };
  const setDockOpen = (open: boolean) => {
    setDockOpenState(open);
    if (open && typeof window !== 'undefined' && !window.matchMedia(DESKTOP_MQ).matches) {
      setSheetState(null);
    }
  };

  const about = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!sheet) return;
    const dialog = about.current!;
    const mq = window.matchMedia(DESKTOP_MQ);
    const show = () => {
      if (dialog.open) dialog.close();
      if (mq.matches) dialog.show();
      else dialog.showModal();
    };
    show();
    dialog.querySelector('.sheet__body')?.scrollTo(0, 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheetState(null);
    };
    mq.addEventListener('change', show);
    window.addEventListener('keydown', onKey);
    return () => {
      dialog.close();
      mq.removeEventListener('change', show);
      window.removeEventListener('keydown', onKey);
    };
  }, [sheet]);

  const isThumb = typeof window !== 'undefined' && Boolean((window as unknown as { __THUMB__?: boolean }).__THUMB__);

  return (
    <RoomContext.Provider
      value={{
        exhibit,
        rule,
        hint,
        action,
        caption,
        understand,
        explore,
        dock,
        sheet,
        setSheet,
        guideOpen,
        setGuideOpen,
        dockOpen,
        setDockOpen,
      }}
    >
      <div
        className="room"
        data-room="hall"
        data-work={exhibit.id}
        data-sheet={sheet ?? 'none'}
        data-guide={guideOpen ? 'open' : 'closed'}
        data-dock={dockOpen ? 'open' : 'closed'}
      >
        <RoomBar exhibit={exhibit} hall={hall} guideOpen={guideOpen} onToggleGuide={() => setGuideOpen(!guideOpen)} />
        <ArtworkStage exhibit={exhibit} />

        {/* Dynamic live status centered right under the artwork figure (e.g. Boy's surface normal loop) */}
        <div className="stage-caption" ref={setCaption} aria-live="polite" />

        {/* Bottom-left wall label: title, live formula, and "About" button directly underneath */}
        <section ref={label} className="hlabel" aria-labelledby="label-title">
          <h1 id="label-title" className="hlabel__title">
            {t(exhibit.title)}
          </h1>
          <p className="hlabel__rule formula" translate="no" ref={setRule} />
          <p className="hlabel__hint" ref={setHint} aria-live="polite" />
          <div className="hlabel__actions">
            {!isThumb ? (
              <button
                type="button"
                className="hlabel__about"
                aria-label={t(S.aboutWork)}
                title={t(S.aboutWork)}
                aria-expanded={sheet !== null}
                onClick={() => setSheet(sheet ? null : 'understand')}
              >
                <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14" />
                </svg>
              </button>
            ) : null}
            <div className="hlabel__action" ref={setAction} />
          </div>
        </section>

        {/* Unified collapsible Controls panel (top-right on desktop; compact bottom drawer on mobile) */}
        {!isThumb ? (
          <aside className="control-dock" data-open={dockOpen} aria-label={t(S.controlsBtn)}>
            {dockOpen ? (
              <div className="control-dock__panel">
                <div className="control-dock__head">
                  <span className="dock-guide">
                    <GuideButton open={guideOpen} onToggle={() => setGuideOpen(!guideOpen)} />
                  </span>
                  <span className="control-dock__title">{t(S.controlsBtn)}</span>
                  <button
                    type="button"
                    className="control-dock__min"
                    onClick={() => setDockOpen(false)}
                    aria-label={t(S.close)}
                    title={t(S.close)}
                  >
                    ×
                  </button>
                </div>
                <div className="control-dock__body">
                  <div className="control-dock__slot" ref={setDock} />
                  <div className="control-dock__slot" ref={setExplore} />
                </div>
              </div>
            ) : (
              <div className="control-dock__idle">
                <span className="dock-guide">
                  <GuideButton open={guideOpen} onToggle={() => setGuideOpen(!guideOpen)} />
                </span>
                <button
                  type="button"
                  className="control-dock__chip"
                  aria-label={t(S.controlsBtn)}
                  title={t(S.controlsBtn)}
                  onClick={() => setDockOpen(true)}
                  aria-expanded="false"
                >
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                    <path d="M2 6h3m5 0h8M2 14h8m5 0h3" />
                    <circle cx="7.5" cy="6" r="2.5" />
                    <circle cx="12.5" cy="14" r="2.5" />
                  </svg>
                </button>
              </div>
            )}
          </aside>
        ) : null}

        <dialog
          ref={about}
          className="sheet sheet--left"
          aria-labelledby="about-title"
          onCancel={() => setSheet(null)}
          onClick={(event) => {
            if (event.target === event.currentTarget) setSheet(null);
          }}
        >
          <div className="sheet__head">
            <h2 className="sheet__title" id="about-title">{t(exhibit.title)}</h2>
            <button type="button" className="sheet__close" onClick={() => setSheet(null)} aria-label={t(S.close)}>
              {t(S.close)} <span aria-hidden="true">×</span>
            </button>
          </div>
          <div className="sheet__body">
            <p className="sheet__author">
              {t(exhibit.author)}
              {exhibit.year ? `, ${exhibit.year}` : ''}
            </p>
            {exhibit.note.map((p, i) => (
              <p key={i}>{t(p)}</p>
            ))}
            <p className="sheet__howto">{t(exhibit.howTo)}</p>
            <div className="sheet__status" ref={setUnderstand} />
          </div>
        </dialog>

        <ExhibitGuideOverlay exhibitId={exhibit.id} open={guideOpen} onClose={() => setGuideOpen(false)} />
      </div>
    </RoomContext.Provider>
  );
}
