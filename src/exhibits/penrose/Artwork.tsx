import { WorkAction } from '../../ui/WorkAction';
import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionZone, onCompositionChange } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { screenToPlane, type PlaneView } from '../../gl/view';
import { useFrameLoop } from '../../hooks/useFrameLoop';
import { usePanZoom } from '../../hooks/usePanZoom';
import { boolCodec, intCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Localized } from '../../i18n/lang';
import { themes } from '../../theme/halls';
import { ActionButton, Group, Slider, Toggle } from '../../ui/controls';
import { LiveNumber } from '../../ui/LiveNumber';
import type { ArtworkProps } from '../types';
import { countTypes, generate, matchingArcs, pointInTri, type Tri } from './math';

const WALL = themes.harmony.wall;
const BRASS = themes.harmony.materials.brass;
const MILK = themes.harmony.materials.milk;
const INDIGO = themes.harmony.line;
const UI = themes.harmony.ui;

const MAX_LEVEL = 7;
const HOME: PlaneView = { cx: 0, cy: 0, scale: 1.15 };

const levelCodec = intCodec(0, MAX_LEVEL);

const L: Record<string, Localized> = {
  aria: {
    ru: 'Мозаика Пенроуза, уровень подразделения {n}. Тяните для перемещения, колесо меняет масштаб, клик выделяет группу потомков.',
    en: 'Penrose tiling, subdivision level {n}. Drag to pan, wheel zooms, click highlights a tile family.',
  },
  hintOff: {
    ru: 'Включите «Показать правило» — разрозненные ромбы свяжутся в непрерывные кривые.',
    en: 'Turn on "Show rule" — separate rhombuses link into continuous curves.',
  },
  hintOn: {
    ru: 'Дуги Конвея: кривые проходят сквозь стыки без разрывов. Конечный фрагмент апериодической мозаики.',
    en: 'Conway arcs: curves cross every seam without breaking. A finite patch of an aperiodic tiling.',
  },
  levelLabel: { ru: 'Уровень подразделения', en: 'Subdivision level' },
  nextLevel: { ru: 'Ещё уровень', en: 'Next level' },
  showRule: { ru: 'Показать правило', en: 'Show rule' },
  more: { ru: 'Подробнее', en: 'More' },
  tiling: { ru: 'Мозаика', en: 'Tiling' },
  levelSlider: { ru: 'Уровень', en: 'Level' },
  resetView: { ru: 'Сбросить вид', en: 'Reset view' },
  clearHighlight: { ru: 'Снять выделение', en: 'Clear selection' },
  counts: {
    ru: 'Толстых половинок: {thick}, тонких: {thin}. Отношение: {ratio} (предел φ ≈ 1,6180).',
    en: 'Thick halves: {thick}, thin: {thin}. Ratio: {ratio} (limit φ ≈ 1.6180).',
  },
  finiteNote: {
    ru: 'Показан конечный фрагмент из 10 начальных треугольников; настоящая мозаика Пенроуза бесконечна и нигде не повторяется периодически.',
    en: 'This is a finite patch grown from 10 starting triangles; the true Penrose tiling extends forever without periodic repetition.',
  },
};

/** Subtle directional sheen on marquetry tiles so adjacent rhombuses read as distinct pieces. */
function tileColor(tri: Tri, highlighted: boolean): string {
  const ang = Math.atan2(tri.C[1] - tri.B[1], tri.C[0] - tri.B[0]);
  const sheen = Math.cos(ang * 2 - 0.6) * 7;
  if (tri.type === 1) {
    // Brass #C9A35E
    const boost = highlighted ? 24 : 0;
    const r = Math.min(255, Math.max(0, Math.round(201 + sheen + boost)));
    const g = Math.min(255, Math.max(0, Math.round(163 + sheen * 0.8 + boost)));
    const b = Math.min(255, Math.max(0, Math.round(94 + sheen * 0.5 + boost * 0.6)));
    return `rgb(${r},${g},${b})`;
  }
  // Raised indigo #2B3576
  const boost = highlighted ? 26 : 0;
  const r = Math.min(255, Math.max(0, Math.round(43 + sheen * 0.6 + boost)));
  const g = Math.min(255, Math.max(0, Math.round(53 + sheen * 0.7 + boost)));
  const b = Math.min(255, Math.max(0, Math.round(118 + sheen * 1.1 + boost)));
  return `rgb(${r},${g},${b})`;
}

export default function PenroseArtwork({ reducedMotion }: ArtworkProps) {
  const lang = useLang();
  const t = useT();
  const room = useRoom();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [level, setLevel] = useUrlState('level', 5, levelCodec);
  const [showArcs, setShowArcs] = useUrlState('rule', false, boolCodec);
  const [selectedParent, setSelectedParent] = useState<number | null>(null);
  const view = useRef<PlaneView>({ ...HOME });
  const dirty = useRef(true);
  useEffect(() => onCompositionChange(() => { dirty.current = true; }), []);
  const anim = useRef<{ start: number; from: Tri[] } | null>(null);

  const tris = useMemo(() => generate(level, 1), [level]);
  const prevTris = useMemo(() => (level > 0 ? generate(level - 1, 1) : null), [level]);
  const counts = useMemo(() => countTypes(tris), [tris]);

  const live = useRef({ tris, prevTris, showArcs, selectedParent, sheet: room.sheet });
  useEffect(() => {
    live.current = { tris, prevTris, showArcs, selectedParent, sheet: room.sheet };
    dirty.current = true;
  }, [tris, prevTris, showArcs, selectedParent, room.sheet]);

  const changeLevel = (next: number) => {
    const clamped = Math.max(0, Math.min(MAX_LEVEL, Math.round(next)));
    if (clamped === level) return;
    if (clamped === level + 1 && !reducedMotion) {
      anim.current = { start: performance.now(), from: tris };
    } else {
      anim.current = null;
    }
    setSelectedParent(null);
    setLevel(clamped);
  };

  usePanZoom(canvasRef, view, {
    minScale: 0.04,
    maxScale: 2.6,
    onChange: () => {
      dirty.current = true;
    },
  });

  // Tap (without dragging) highlights a tile's sibling group from its parent triangle.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    let downPt: [number, number] | null = null;
    const onDown = (e: PointerEvent) => {
      downPt = [e.clientX, e.clientY];
    };
    const onUp = (e: PointerEvent) => {
      if (!downPt) return;
      if (Math.hypot(e.clientX - downPt[0], e.clientY - downPt[1]) > 6) {
        downPt = null;
        return;
      }
      downPt = null;
      const r = el.getBoundingClientRect();
      const z = compositionZone(r.width, r.height, live.current.sheet !== null);
      const sx = e.clientX - r.left - (z.x + z.w * 0.5 - r.width * 0.5);
      const sy = e.clientY - r.top - (z.y + z.h * 0.5 - r.height * 0.5);
      const scaleAdjust = Math.min(z.w, z.h) / Math.min(r.width, r.height);
      const p = screenToPlane({ cx: view.current.cx, cy: view.current.cy, scale: view.current.scale / scaleAdjust }, sx, sy, r.width, r.height);
      const hit = live.current.tris.find((tri) => pointInTri(p, tri));
      setSelectedParent((cur) => (hit ? (cur === hit.parent ? null : hit.parent) : null));
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
    };
  }, []);

  useFrameLoop(canvasRef, () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resized = fitCanvas(canvas, 2);
    let progress = 1;
    if (anim.current) {
      progress = Math.min(1, (performance.now() - anim.current.start) / 600);
      dirty.current = true;
      if (progress >= 1) anim.current = null;
    }
    if (!dirty.current && !resized) return;
    dirty.current = false;
    draw(canvas, live.current.tris, anim.current?.from ?? null, progress, view.current, live.current.showArcs, live.current.selectedParent, live.current.sheet !== null);
  });

  const ratio = counts.thin > 0 ? counts.thick / counts.thin : 0;

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" tabIndex={0} aria-label={t(L.aria).replace('{n}', String(level))} />

      <RoomSlot slot="rule">
        <span>n = </span>
        <LiveNumber
          value={level}
          min={0}
          max={MAX_LEVEL}
          onChange={changeLevel}
          format={(v) => String(Math.round(v))}
          valueText={(v) => String(Math.round(v))}
          label={t(L.levelLabel)}
          step={(v, dir) => Math.round(v) + dir}
        />
        {counts.thin > 0 && counts.thick > 0 ? (
          <span style={{ fontStyle: 'normal', fontSize: '0.58em', marginLeft: '0.65em', color: 'var(--ink-soft)' }}>
            {counts.thick} / {counts.thin} ≈ {formatNumber(ratio, 3, lang)}
          </span>
        ) : null}
      </RoomSlot>

      <RoomSlot slot="hint">{t(showArcs ? L.hintOn : L.hintOff)}</RoomSlot>

      <RoomSlot slot="action">
      <div className="console" role="toolbar" aria-label={t(L.tiling)}>
        <WorkAction aria-pressed={showArcs} onClick={() => setShowArcs(!showArcs)}>
          {t(L.showRule)}
        </WorkAction>
      </div>
      </RoomSlot>

      <RoomSlot slot="understand">
        <div className="panel__status">
          <div>
            {t(L.counts)
              .replace('{thick}', String(counts.thick))
              .replace('{thin}', String(counts.thin))
              .replace('{ratio}', counts.thin > 0 ? formatNumber(ratio, 4, lang) : '—')}
          </div>
          <div>{t(L.finiteNote)}</div>
        </div>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.tiling)}>
          <div className="stage-chip-row">
            <button type="button" className="stage-chip" disabled={level >= MAX_LEVEL} onClick={() => changeLevel(level + 1)}>
              {t(L.nextLevel)}
            </button>
          </div>
          <Toggle label={t(L.showRule)} checked={showArcs} onChange={setShowArcs} />
          <Slider label={t(L.levelSlider)} value={level} min={0} max={MAX_LEVEL} step={1} onChange={changeLevel} />
          <div className="actions">
            <ActionButton
              onClick={() => {
                view.current = { ...HOME };
                dirty.current = true;
              }}
            >
              {t(L.resetView)}
            </ActionButton>
            {selectedParent !== null ? <ActionButton onClick={() => setSelectedParent(null)}>{t(L.clearHighlight)}</ActionButton> : null}
          </div>
        </Group>
      </RoomSlot>
    </div>
  );
}

function draw(
  canvas: HTMLCanvasElement,
  tris: Tri[],
  prevTris: Tri[] | null,
  progress: number,
  view: PlaneView,
  showArcs: boolean,
  selectedParent: number | null,
  sideOpen: boolean,
) {
  const ctx = canvas.getContext('2d')!;
  const dpr = canvas.width / canvas.clientWidth;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = WALL;
  ctx.fillRect(0, 0, W, H);

  const z = compositionZone(W, H, sideOpen);
  const cx = z.x + z.w * 0.5;
  const cy = z.y + z.h * 0.5;
  const pxPerUnit = (Math.min(z.w, z.h) * 0.5) / view.scale;
  const X = (x: number) => cx + (x - view.cx) * pxPerUnit;
  const Y = (y: number) => cy - (y - view.cy) * pxPerUnit;

  // Ease subdivision reveal.
  const ease = 1 - (1 - progress) ** 3;

  // If animating a subdivision, draw the parent layer first so new tiles fade smoothly on top.
  if (prevTris && ease < 1) {
    drawTiles(ctx, prevTris, X, Y, pxPerUnit, 1, false, null, W, H);
    ctx.globalAlpha = ease;
    drawTiles(ctx, tris, X, Y, pxPerUnit, ease, showArcs, selectedParent, W, H);
    ctx.globalAlpha = 1;
  } else {
    drawTiles(ctx, tris, X, Y, pxPerUnit, 1, showArcs, selectedParent, W, H);
  }
}

function drawTiles(
  ctx: CanvasRenderingContext2D,
  tris: Tri[],
  X: (x: number) => number,
  Y: (y: number) => number,
  pxPerUnit: number,
  edgeAlpha: number,
  showArcs: boolean,
  selectedParent: number | null,
  W: number,
  H: number,
) {
  const visible: Tri[] = [];
  for (const tri of tris) {
    const ax = X(tri.A[0]), ay = Y(tri.A[1]);
    const bx = X(tri.B[0]), by = Y(tri.B[1]);
    const cx = X(tri.C[0]), cy = Y(tri.C[1]);
    if (Math.max(ax, bx, cx) < -20 || Math.min(ax, bx, cx) > W + 20 || Math.max(ay, by, cy) < -20 || Math.min(ay, by, cy) > H + 20) continue;
    visible.push(tri);

    const hi = selectedParent !== null && tri.parent === selectedParent;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.fillStyle = tileColor(tri, hi);
    ctx.fill();
    // Tiny fill-colour stroke hides subpixel hairline gaps along the shared internal diagonal BC.
    ctx.strokeStyle = tileColor(tri, hi);
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }

  // Outer rhombus seams (AB and AC only, never the internal diagonal BC) in hairline milk.
  ctx.beginPath();
  for (const tri of visible) {
    const ax = X(tri.A[0]), ay = Y(tri.A[1]);
    ctx.moveTo(X(tri.B[0]), Y(tri.B[1]));
    ctx.lineTo(ax, ay);
    ctx.lineTo(X(tri.C[0]), Y(tri.C[1]));
  }
  ctx.strokeStyle = `rgba(240, 236, 227, ${(0.55 * edgeAlpha).toFixed(3)})`;
  ctx.lineWidth = Math.min(1.4, Math.max(0.55, pxPerUnit * 0.003));
  ctx.stroke();

  if (showArcs) {
    // Two families of Conway matching arcs: family 0 in crisp milk, family 1 in luminous cobalt.
    for (const fam of [0, 1] as const) {
      ctx.beginPath();
      for (const tri of visible) {
        const arc = matchingArcs(tri)[fam];
        const r = arc.r * pxPerUnit;
        if (r < 1.2) continue;
        // Canvas Y axis is inverted relative to math Y axis, so angles negate and ccw flips.
        const sx = X(arc.cx);
        const sy = Y(arc.cy);
        const a0 = -arc.a0;
        const a1 = -arc.a1;
        ctx.moveTo(sx + r * Math.cos(a0), sy + r * Math.sin(a0));
        ctx.arc(sx, sy, r, a0, a1, !arc.ccw);
      }
      ctx.strokeStyle = fam === 0 ? MILK : UI;
      ctx.lineWidth = fam === 0 ? Math.min(2.6, Math.max(1.1, pxPerUnit * 0.008)) : Math.min(2.0, Math.max(0.9, pxPerUnit * 0.006));
      ctx.stroke();
    }
  }
  void BRASS;
  void INDIGO;
}
