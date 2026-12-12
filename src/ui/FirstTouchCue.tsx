import { useEffect, useState } from 'react';
import { exhibitGuides } from '../exhibits/guides';
import { useT } from '../i18n/lang';

interface FirstTouchCueProps {
  exhibitId: string;
  /** Hide while side sheet or guide card is open. */
  hidden: boolean;
}

/**
 * Subtle one-shot gesture invitation near the top of the canvas.
 * Automatically dissolves on the very first pointer or wheel interaction on the stage.
 */
export function FirstTouchCue({ exhibitId, hidden }: FirstTouchCueProps) {
  const t = useT();
  const guide = exhibitGuides[exhibitId];
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setDismissed(false);
  }, [exhibitId]);

  useEffect(() => {
    if (dismissed || !guide?.cue) return;
    const stage = document.getElementById('content');
    if (!stage) return;
    const dismiss = () => setDismissed(true);
    stage.addEventListener('pointerdown', dismiss, { passive: true, once: true });
    stage.addEventListener('wheel', dismiss, { passive: true, once: true });
    return () => {
      stage.removeEventListener('pointerdown', dismiss);
      stage.removeEventListener('wheel', dismiss);
    };
  }, [exhibitId, dismissed, guide?.cue]);

  const isThumb = typeof window !== 'undefined' && Boolean((window as unknown as { __THUMB__?: boolean }).__THUMB__);
  if (!guide?.cue || dismissed || hidden || isThumb) return null;

  return (
    <div className="touch-cue" aria-hidden="true">
      <span className="touch-cue__dot" />
      <span>{t(guide.cue)}</span>
    </div>
  );
}
