/**
 * The composition zone (spec v2 §3.5): the part of the full-bleed canvas that interface never covers.
 * Starting compositions are framed inside it. Values are CSS pixels relative to the canvas.
 */
export interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const SIDE_PANEL_WIDTH = 384;

export function isPhoneLayout(width: number, height: number): boolean {
  return width <= 900 || height <= 560;
}

// All renderers share one stage. Cache the measured space in fractions so
// drawing and hit testing agree for both CSS and device pixel coordinates.
let portraitBounds: { top: number; bottom: number } | undefined;

export function observeComposition(label: HTMLElement) {
  const room = label.closest('.room')!;
  const measure = () => {
    const height = room.clientHeight;
    if (!height) return;
    const dock = room.querySelector('.control-dock[data-open="false"]');
    const top = dock?.getBoundingClientRect().bottom ?? (portraitBounds?.top ?? 0.15) * height;
    const bottom = label.getBoundingClientRect().top;
    if (bottom > top) portraitBounds = { top: top / height, bottom: bottom / height };
  };
  const observer = new ResizeObserver(measure);
  observer.observe(room);
  observer.observe(label);
  measure();
  return () => {
    observer.disconnect();
    portraitBounds = undefined;
  };
}

export function compositionZone(width: number, height: number, sidePanelOpen = false): Zone {
  // Full-frame centered framing when scripts/thumbs.mjs renders catalog thumbnails (no hidden UI chrome).
  if (
    typeof window !== 'undefined' &&
    ((window as unknown as { __THUMB__?: boolean }).__THUMB__ === true ||
      document.documentElement?.dataset.thumb === '1')
  ) {
    return { x: width * 0.03, y: height * 0.03, w: width * 0.94, h: height * 0.94 };
  }
  if (isPhoneLayout(width, height)) {
    if (width > height) {
      // Landscape phone: label and console sit in the right column.
      return { x: width * 0.04, y: height * 0.12, w: width * 0.62, h: height * 0.8 };
    }
    const { top, bottom } = portraitBounds ?? { top: 0.15, bottom: 0.79 };
    const h = Math.max(0.1, bottom - top - 0.04) * height;
    return { x: width * 0.04, y: ((top + bottom) * height - h) / 2, w: width * 0.92, h };
  }
  // About and Controls float above the hall. The figure stays centered either way.
  void sidePanelOpen;
  const w = width * 0.7;
  return { x: (width - w) / 2, y: height * 0.1, w, h: height * 0.64 };
}
