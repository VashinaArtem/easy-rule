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
let stageRoom: HTMLElement | null = null;
let mobile = false;
let labelBounds: { top: number; bottom: number; left: number } | undefined;

// A label can reflow after fonts or portal content arrive without resizing
// the canvas. Notify cached drawings after updating the shared bounds.
const redraws = new Set<() => void>();

export function onCompositionChange(redraw: () => void) {
  redraws.add(redraw);
  return () => { redraws.delete(redraw); };
}

export function observeCanvas(canvas: HTMLCanvasElement, sync: () => void) {
  const observer = new ResizeObserver(sync);
  observer.observe(canvas);
  const unsubscribe = onCompositionChange(sync);
  return () => {
    observer.disconnect();
    unsubscribe();
  };
}

export function observeComposition(label: HTMLElement) {
  const room = label.closest<HTMLElement>('.room')!;
  stageRoom = room;
  const header = room.querySelector('.room__bar');
  const measure = () => {
    const height = room.clientHeight;
    if (!height) return;
    mobile = isPhoneLayout(room.clientWidth, height);
    const top = header?.getBoundingClientRect().bottom ?? (labelBounds?.top ?? 0.15) * height;
    const { top: bottom, left } = label.getBoundingClientRect();
    room.style.setProperty('--label-height', (height - bottom) + 'px');
    if (bottom <= top) return;
    const next = { top: top / height, bottom: bottom / height, left: left / room.clientWidth };
    if (next.top === labelBounds?.top && next.bottom === labelBounds.bottom && next.left === labelBounds.left) return;
    labelBounds = next;
    redraws.forEach((draw) => draw());
  };
  const observer = new ResizeObserver(measure);
  observer.observe(room);
  observer.observe(label);
  if (header) observer.observe(header);
  measure();
  return () => {
    observer.disconnect();
    stageRoom = null;
    labelBounds = undefined;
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
  // The dock has its own area. The remaining canvas is the whole mobile stage.
  if (stageRoom?.dataset.dock === 'open' && mobile) {
    return { x: width * 0.04, y: height * 0.04, w: width * 0.92, h: height * 0.92 };
  }
  if (stageRoom?.dataset.dock === 'open') {
    // At desktop sizes the panel is to the right, and the label remains below.
    const bottom = Math.max(0.44, Math.min(0.76, labelBounds?.bottom ?? 0.74));
    return { x: width * 0.09, y: height * 0.1, w: width * 0.82, h: height * (bottom - 0.12) };
  }
  if (stageRoom ? mobile : isPhoneLayout(width, height)) {
    if (width > height && (labelBounds?.left ?? 1) > 0.4) {
      // Landscape phone: label and console sit in the right column.
      return { x: width * 0.04, y: height * 0.12, w: width * ((labelBounds?.left ?? 0.68) - 0.06), h: height * 0.8 };
    }
    const { top, bottom } = labelBounds ?? { top: 0.15, bottom: 0.79 };
    const h = Math.max(0.1, bottom - top - 0.04) * height;
    return { x: width * 0.04, y: ((top + bottom) * height - h) / 2, w: width * 0.92, h };
  }
  // About and Controls float above the hall. The figure stays centered either way.
  void sidePanelOpen;
  if (labelBounds && (stageRoom?.dataset.work === 'chladni' || stageRoom?.dataset.work === 'domain-coloring')) {
    const bottom = Math.max(0.44, Math.min(0.76, labelBounds.bottom));
    return { x: width * 0.15, y: height * 0.1, w: width * 0.7, h: height * (bottom - 0.12) };
  }
  const w = width * 0.7;
  return { x: (width - w) / 2, y: height * 0.1, w, h: height * 0.64 };
}
