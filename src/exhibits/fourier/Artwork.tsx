import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { useFrameLoop } from '../../hooks/useFrameLoop';
import { enumCodec, intCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Localized } from '../../i18n/lang';
import { S } from '../../i18n/strings';
import { themes } from '../../theme/halls';
import { Group, Slider, Toggle } from '../../ui/controls';
import { LiveNumber } from '../../ui/LiveNumber';
import type { ArtworkProps } from '../types';
import { contours, dft, evalSeries, meanSquareError, normalise, resample, SAMPLES, strongest, type Pt } from './math';

const ids = [...contours.map((c) => c.id), 'custom'] as const;
const contourCodec = enumCodec(ids);
const countCodec = intCodec(1, 256);
const PERIOD = 16;

const WALL = themes.harmony.wall;
const BRASS = themes.harmony.materials.brass;
const MILK = themes.harmony.materials.milk;
const UI = themes.harmony.ui;

const L: Record<string, Localized> = {
  aria: {
    ru: 'Эпициклы Фурье: {n} вращающихся кругов рисуют контур.',
    en: 'Fourier epicycles: {n} rotating circles draw the contour.',
  },
  drawAria: {
    ru: ' Режим рисования: проведите одну линию мышью или пальцем.',
    en: ' Drawing mode: drag one stroke with mouse or finger.',
  },
  drawHint: { ru: 'Нарисуйте замкнутую линию одним движением.', en: 'Draw a closed curve in one stroke.' },
  errHint: {
    ru: 'Отклонение от контура: {e}%. Тяните N в формуле.',
    en: 'Deviation from target: {e}%. Drag N in the formula.',
  },
  nLabel: { ru: 'Число кругов N', en: 'Number of circles N' },
  circlesUnit: { ru: 'кругов', en: 'circles' },
  shape: { ru: 'Фигура', en: 'Shape' },
  drawOwn: { ru: 'Нарисовать', en: 'Draw' },
  cancel: { ru: 'Отмена', en: 'Cancel' },
  pause: { ru: 'Пауза', en: 'Pause' },
  resume: { ru: 'Продолжить', en: 'Resume' },
  more: { ru: 'Подробнее', en: 'More' },
  circlesTitle: { ru: 'Круги', en: 'Circles' },
  circlesCount: { ru: 'Число кругов', en: 'Number of circles' },
  circlesHint: {
    ru: 'Первыми идут самые крупные круги. Острые углы сходятся медленно и требуют много кругов.',
    en: 'Largest circles are used first. Sharp corners converge slowly and need many circles.',
  },
  speed: { ru: 'Скорость', en: 'Speed' },
  showCircles: { ru: 'Показывать круги', en: 'Show circles' },
  showTarget: { ru: 'Показывать исходный контур', en: 'Show target curve' },
  statusCount: { ru: 'Кругов: {n} из {max}', en: 'Circles: {n} of {max}' },
  statusErr: { ru: 'Отклонение от контура: {e}% размера фигуры', en: 'Deviation from target curve: {e}% of figure size' },
};

function buildCurve(id: string): Pt[] {
  const c = contours.find((x) => x.id === id) ?? contours[0];
  return normalise(resample(c.points(), SAMPLES));
}

function layout(W: number, H: number, sideOpen: boolean) {
  const z = compositionZone(W, H, sideOpen);
  return { S: Math.min(z.w, z.h) * 0.44, cx: z.x + z.w * 0.5, cy: z.y + z.h * 0.5 };
}

interface Trail {
  t: number;
  x: number;
  y: number;
}

export default function FourierArtwork({ reducedMotion }: ArtworkProps) {
  const lang = useLang();
  const t = useT();
  const room = useRoom();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [contourId, setContourId] = useUrlState('shape', 'heart', contourCodec);
  const [count, setCount] = useUrlState('n', 30, countCodec);
  const [drawing, setDrawing] = useState(false);
  const [paused, setPaused] = useState(reducedMotion);
  const [showCircles, setShowCircles] = useState(true);
  const [showTarget, setShowTarget] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [custom, setCustom] = useState<Pt[] | null>(null);
  const [menu, setMenu] = useState(false);

  const curve = useMemo(() => (contourId === 'custom' && custom ? custom : buildCurve(contourId === 'custom' ? 'heart' : contourId)), [contourId, custom]);
  const coefs = useMemo(() => dft(curve), [curve]);
  const maxCount = coefs.length - 1;
  const n = Math.min(count, maxCount);
  const series = useMemo(() => strongest(coefs, n), [coefs, n]);
  const rmsPercent = useMemo(() => (Math.sqrt(meanSquareError(curve, coefs, n)) / 2) * 100, [curve, coefs, n]);

  const live = useRef({ series, curve, paused, showCircles, showTarget, speed, drawing, reducedMotion, sheet: room.sheet });
  const timeRef = useRef({ t: 0, unwrapped: 0 });
  const trail = useRef<Trail[]>([]);
  const dirty = useRef(true);
  const stroke = useRef<Pt[] | null>(null);
  const approx = useRef<Pt[]>([]);

  useEffect(() => {
    live.current = { series, curve, paused, showCircles, showTarget, speed, drawing, reducedMotion, sheet: room.sheet };
    dirty.current = true;
  }, [series, curve, paused, showCircles, showTarget, speed, drawing, reducedMotion, room.sheet]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as HTMLElement)?.closest('.menu')) setMenu(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [menu]);

  useEffect(() => {
    trail.current = [];
    approx.current = Array.from({ length: 720 }, (_, i) => evalSeries(series.centre, series.circles, i / 720));
    dirty.current = true;
  }, [series]);

  useFrameLoop(canvasRef, (dt) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resized = fitCanvas(canvas, 2);
    const lv = live.current;
    if (!lv.paused && !lv.drawing) {
      const step = (dt * lv.speed) / PERIOD;
      timeRef.current.t = (timeRef.current.t + step) % 1;
      timeRef.current.unwrapped += step;
      dirty.current = true;
    }
    if (!dirty.current && !resized) return;
    dirty.current = false;
    draw(canvas, lv, timeRef.current, trail.current, approx.current, stroke.current);
  });

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const toMath = (e: PointerEvent): Pt => {
      const r = el.getBoundingClientRect();
      const { S, cx, cy } = layout(r.width, r.height, live.current.sheet !== null);
      return [(e.clientX - r.left - cx) / S, -(e.clientY - r.top - cy) / S];
    };
    const down = (e: PointerEvent) => {
      if (!live.current.drawing) return;
      el.setPointerCapture(e.pointerId);
      stroke.current = [toMath(e)];
      dirty.current = true;
    };
    const move = (e: PointerEvent) => {
      const s = stroke.current;
      if (!s) return;
      const p = toMath(e);
      const last = s[s.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.004) {
        s.push(p);
        dirty.current = true;
      }
    };
    const up = () => {
      const s = stroke.current;
      stroke.current = null;
      dirty.current = true;
      if (!s || s.length < 8) return;
      const r = resample(s, SAMPLES);
      if (r.length === 0) return;
      setCustom(normalise(r));
      setContourId('custom');
      setDrawing(false);
      timeRef.current = { t: 0, unwrapped: 0 };
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
  }, [setContourId]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const lv = live.current;
      if (lv.paused || lv.drawing) return;
      const [x, y] = evalSeries(lv.series.centre, lv.series.circles, timeRef.current.t);
      const tr = trail.current;
      tr.push({ t: timeRef.current.unwrapped, x, y });
      while (tr.length && timeRef.current.unwrapped - tr[0].t > 1) tr.shift();
    }, 1000 / 90);
    return () => window.clearInterval(id);
  }, []);

  const shapeValue = contourId === 'custom' ? null : contourId;
  const errStr = rmsPercent < 0.01 ? '<0,01'.replace(',', lang === 'ru' ? ',' : '.') : formatNumber(rmsPercent, rmsPercent < 1 ? 2 : 1, lang);
  const maxSlider = Math.min(256, maxCount);

  return (
    <div className="art">
      <canvas
        ref={canvasRef}
        className="art-canvas"
        data-mode={drawing ? 'draw' : 'view'}
        role="img"
        aria-label={t(L.aria).replace('{n}', String(n)) + (drawing ? t(L.drawAria) : '')}
      />

      <RoomSlot slot="rule">
        <span>N = </span>
        <LiveNumber
          value={n}
          min={1}
          max={maxSlider}
          scale="log"
          onChange={(v) => setCount(Math.round(v))}
          format={(v) => String(Math.round(v))}
          valueText={(v) => `${Math.round(v)} ${t(L.circlesUnit)}`}
          label={t(L.nLabel)}
          step={(v, dir, big) => Math.round(v) + dir * (big ? 10 : 1)}
        />
        <span style={{ fontStyle: 'normal', fontSize: '0.62em', marginLeft: '0.45em', color: 'var(--ink-soft)' }}>{t(L.circlesUnit)}</span>
      </RoomSlot>

      <RoomSlot slot="hint">{drawing ? t(L.drawHint) : t(L.errHint).replace('{e}', errStr)}</RoomSlot>

      <div className="console" role="toolbar" aria-label={t(L.shape)}>
        <div className="menu">
          <button type="button" className="hbtn" aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu((m) => !m)}>
            {t(L.shape)}
          </button>
          {menu ? (
            <div className="menu__list" role="menu">
              {contours.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="menuitem"
                  aria-current={shapeValue === c.id || undefined}
                  onClick={() => {
                    setDrawing(false);
                    setContourId(c.id);
                    setMenu(false);
                  }}
                >
                  {t(c.name)}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button type="button" className="hbtn hbtn--primary" aria-pressed={drawing} onClick={() => setDrawing((d) => !d)}>
          {t(drawing ? L.cancel : L.drawOwn)}
        </button>
        <button type="button" className="hbtn" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
          {t(paused ? L.resume : L.pause)}
        </button>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(S.aboutBtn)}
        </button>
      </div>

      <RoomSlot slot="understand">
        <div className="panel__status">
          <div>{t(L.statusCount).replace('{n}', String(n)).replace('{max}', String(maxCount))}</div>
          <div>{t(L.statusErr).replace('{e}', errStr)}</div>
        </div>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.circlesTitle)}>
          <Toggle label={t(L.showCircles)} checked={showCircles} onChange={setShowCircles} />
          <Toggle label={t(L.showTarget)} checked={showTarget} onChange={setShowTarget} />
          <Slider label={t(L.circlesCount)} value={n} min={1} max={maxSlider} step={1} onChange={setCount} hint={t(L.circlesHint)} />
          <Slider label={t(L.speed)} value={speed} min={0.25} max={4} step={0.05} onChange={setSpeed} format={(v) => `×${formatNumber(v, 2, lang)}`} />
        </Group>
      </RoomSlot>
    </div>
  );
}

interface Live {
  series: ReturnType<typeof strongest>;
  curve: Pt[];
  showCircles: boolean;
  showTarget: boolean;
  reducedMotion: boolean;
  paused: boolean;
  sheet: string | null;
}

function draw(canvas: HTMLCanvasElement, lv: Live, time: { t: number; unwrapped: number }, trail: Trail[], approx: Pt[], stroke: Pt[] | null) {
  const ctx = canvas.getContext('2d')!;
  const dpr = canvas.width / canvas.clientWidth;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = WALL;
  ctx.fillRect(0, 0, W, H);
  const { S, cx, cy } = layout(W, H, lv.sheet !== null);
  const X = (x: number) => cx + x * S;
  const Y = (y: number) => cy - y * S;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (lv.showTarget) {
    ctx.beginPath();
    lv.curve.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
    ctx.closePath();
    ctx.setLineDash([2, 6]);
    ctx.strokeStyle = 'rgba(154, 160, 190, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Full path of the current approximation.
  ctx.beginPath();
  approx.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
  ctx.closePath();
  ctx.strokeStyle = lv.paused && lv.reducedMotion ? MILK : 'rgba(201, 163, 94, 0.24)';
  ctx.lineWidth = lv.paused && lv.reducedMotion ? 2 : 1.15;
  ctx.stroke();

  // Epicycles: brass hairlines of decreasing opacity (spec v2 §5.12).
  let px = lv.series.centre[0];
  let py = lv.series.centre[1];
  const total = Math.max(1, lv.series.circles.length);
  lv.series.circles.forEach((c, idx) => {
    const a = 2 * Math.PI * c.n * time.t;
    const nx = px + c.re * Math.cos(a) - c.im * Math.sin(a);
    const ny = py + c.re * Math.sin(a) + c.im * Math.cos(a);
    const r = c.amp * S;
    if (lv.showCircles && r > 0.6) {
      const fade = Math.max(0.14, 0.48 * (1 - (idx / total) * 0.72));
      if (r > 1.5) {
        ctx.beginPath();
        ctx.arc(X(px), Y(py), r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(201, 163, 94, ${(fade * 0.65).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(X(px), Y(py));
      ctx.lineTo(X(nx), Y(ny));
      ctx.strokeStyle = `rgba(201, 163, 94, ${fade.toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    px = nx;
    py = ny;
  });

  // Trail: milk fading with age.
  const chunks = 36;
  const per = Math.ceil(trail.length / chunks);
  for (let c = 0; c < chunks; c++) {
    const from = Math.max(0, c * per - 1);
    const to = Math.min(trail.length, (c + 1) * per);
    if (to - from < 2) continue;
    ctx.beginPath();
    for (let i = from; i < to; i++) (i === from ? ctx.moveTo : ctx.lineTo).call(ctx, X(trail[i].x), Y(trail[i].y));
    ctx.strokeStyle = `rgba(240, 236, 227, ${(0.08 + 0.92 * ((c + 1) / chunks) ** 1.5).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // Tip in brass + milk core.
  ctx.beginPath();
  ctx.arc(X(px), Y(py), 4, 0, Math.PI * 2);
  ctx.fillStyle = BRASS;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(X(px), Y(py), 2, 0, Math.PI * 2);
  ctx.fillStyle = MILK;
  ctx.fill();

  if (stroke && stroke.length > 1) {
    ctx.beginPath();
    stroke.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
    ctx.strokeStyle = UI;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}
