import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { useFrameLoop } from '../../hooks/useFrameLoop';
import { intCodec, numberCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Localized } from '../../i18n/lang';
import { S } from '../../i18n/strings';
import { themes } from '../../theme/halls';
import { Group, Slider, Toggle } from '../../ui/controls';
import { LiveNumber } from '../../ui/LiveNumber';
import type { ArtworkProps } from '../types';
import { chords, envelopeCurve, famous } from './math';

const kCodec = numberCodec(1, 60, 2);
const nCodec = intCodec(10, 720);
const K_MAX_PLAY = 24;
const RATE = 0.35;

const WALL = themes.harmony.wall;
const BRASS = themes.harmony.materials.brass;
const MILK = themes.harmony.materials.milk;

const L: Record<string, Localized> = {
  aria: {
    ru: 'Таблица умножения на круге: {n} точек, множитель {k}. Хорды огибают гладкую кривую.',
    en: 'Multiplication table on a circle: {n} points, multiplier {k}. Chords wrap a smooth curve.',
  },
  kLabel: { ru: 'Множитель k', en: 'Multiplier k' },
  nLabel: { ru: 'Число точек n', en: 'Point count n' },
  cardioid: { ru: 'Огибающая — кардиоида: одно остриё. Ведите по кругу влево-вправо, чтобы менять k.', en: 'Envelope is a cardioid: one cusp. Drag left-right across the circle to scrub k.' },
  epicycloid: { ru: 'Огибающая — эпициклоида с {c} остриями. Ведите по кругу или нажмите «Плавно менять k».', en: 'Envelope is an epicycloid with {c} cusps. Drag across the circle or press “Animate k”.' },
  lace: {
    ru: 'При дробном k огибающая не замыкается за один оборот: хорды сплетаются в кружево.',
    en: 'With fractional k the envelope does not close in one turn: chords weave into lace.',
  },
  curves: { ru: 'Кривые', en: 'Curves' },
  play: { ru: '▶ Плавно менять k', en: '▶ Animate k' },
  stop: { ru: 'Пауза', en: 'Pause' },
  rule: { ru: 'Правило', en: 'Rule' },
  showEnvelope: { ru: 'Показывать огибающую', en: 'Show envelope' },
  status: { ru: 'Хорд: {n}, множитель k = {k}', en: 'Chords: {n}, multiplier k = {k}' },
};

function layout(W: number, H: number, sideOpen: boolean) {
  const z = compositionZone(W, H, sideOpen);
  return { S: Math.min(z.w, z.h) * 0.45, cx: z.x + z.w * 0.5, cy: z.y + z.h * 0.5 };
}

export default function ModularArtwork({ reducedMotion }: ArtworkProps) {
  const lang = useLang();
  const t = useT();
  const room = useRoom();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [k, setK] = useUrlState('k', 2, kCodec);
  const [n, setN] = useUrlState('n', 300, nCodec);
  const [playing, setPlaying] = useState(false);
  const [showEnvelope, setShowEnvelope] = useState(true);
  const [menu, setMenu] = useState(false);
  const live = useRef({ k, n, playing, showEnvelope, sheet: room.sheet });
  const kAnim = useRef(k);
  const lastSync = useRef(0);
  const dirty = useRef(true);

  useEffect(() => {
    live.current = { k, n, playing, showEnvelope, sheet: room.sheet };
    if (!playing) kAnim.current = k;
    dirty.current = true;
  }, [k, n, playing, showEnvelope, room.sheet]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as HTMLElement)?.closest('.menu')) setMenu(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [menu]);

  // Direct horizontal drag across the circle smoothly scrubs multiplier k
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    let id: number | null = null;
    let x0 = 0;
    let k0 = 2;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      id = e.pointerId;
      x0 = e.clientX;
      k0 = live.current.playing ? kAnim.current : live.current.k;
      setPlaying(false);
    };
    const move = (e: PointerEvent) => {
      if (id !== e.pointerId) return;
      const dx = e.clientX - x0;
      const next = Math.min(60, Math.max(1, k0 + (dx / Math.max(240, el.clientWidth)) * 12));
      setK(Number(next.toFixed(2)));
    };
    const up = (e: PointerEvent) => {
      if (id === e.pointerId) id = null;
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
  }, [setK]);

  useFrameLoop(canvasRef, (dt, time) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resized = fitCanvas(canvas, 2);
    const lv = live.current;
    if (lv.playing && !reducedMotion) {
      kAnim.current += dt * RATE;
      if (kAnim.current > K_MAX_PLAY) kAnim.current = 2;
      dirty.current = true;
      if (time - lastSync.current > 0.08) {
        lastSync.current = time;
        setK(kAnim.current);
      }
    }
    if (!dirty.current && !resized) return;
    dirty.current = false;
    draw(canvas, lv.playing ? kAnim.current : lv.k, lv.n, lv.showEnvelope, lv.sheet !== null);
  });

  const nearFamous = famous.find((f) => Math.abs(f.k - k) < 0.005)?.k ?? null;
  const cusps = useMemo(() => (Math.abs(k - Math.round(k)) < 1e-3 && Math.round(k) >= 2 ? Math.round(k) - 1 : null), [k]);
  const fmtK = (v: number) => (Math.abs(v - Math.round(v)) < 1e-3 ? String(Math.round(v)) : formatNumber(v, 2, lang));
  const parse = (raw: string) => {
    const v = Number(raw.replace(/[\s\u2009\u00a0]/g, '').replace(',', '.'));
    return Number.isFinite(v) ? v : undefined;
  };
  const envelopeDesc =
    cusps === null ? t(L.lace) : cusps === 1 ? t(L.cardioid) : t(L.epicycloid).replace('{c}', String(cusps));

  return (
    <div className="art">
      <canvas
        ref={canvasRef}
        className="art-canvas"
        role="img"
        style={{ cursor: 'ew-resize' }}
        aria-label={t(L.aria).replace('{n}', String(n)).replace('{k}', fmtK(k))}
      />

      <RoomSlot slot="rule">
        <span>i → </span>
        <LiveNumber
          value={k}
          min={1}
          max={60}
          onChange={(v) => {
            setPlaying(false);
            setK(v);
          }}
          format={fmtK}
          valueText={fmtK}
          parse={parse}
          label={t(L.kLabel)}
          ticks={famous.map((f) => ({ value: f.k, size: 2 as const }))}
          step={(v, dir, big) => v + dir * (big ? 1 : 0.1)}
        />
        <span>·i (mod </span>
        <LiveNumber
          value={n}
          min={10}
          max={720}
          onChange={(v) => setN(Math.round(v))}
          format={(v) => String(Math.round(v))}
          valueText={(v) => String(Math.round(v))}
          label={t(L.nLabel)}
          step={(v, dir, big) => Math.round(v) + dir * (big ? 20 : 5)}
        />
        <span>)</span>
      </RoomSlot>

      <RoomSlot slot="hint">{envelopeDesc}</RoomSlot>

      <div className="console" role="toolbar" aria-label={t(L.curves)}>
        <div className="menu">
          <button type="button" className="hbtn" aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu((m) => !m)}>
            {t(L.curves)}
          </button>
          {menu ? (
            <div className="menu__list" role="menu">
              {famous.map((f) => (
                <button
                  key={f.k}
                  type="button"
                  role="menuitem"
                  aria-current={nearFamous === f.k || undefined}
                  onClick={() => {
                    setPlaying(false);
                    setK(f.k);
                    setMenu(false);
                  }}
                >
                  k = {f.k} — {t(f.name)}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button type="button" className="hbtn hbtn--primary" aria-pressed={playing} onClick={() => setPlaying((p) => !p)}>
          {t(playing ? L.stop : L.play)}
        </button>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(S.aboutBtn)}
        </button>
      </div>

      <RoomSlot slot="understand">
        <div className="panel__status">
          <div>{t(L.status).replace('{n}', String(n)).replace('{k}', fmtK(k))}</div>
          <div>{envelopeDesc}</div>
        </div>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.rule)}>
          <Toggle label={t(L.showEnvelope)} checked={showEnvelope} onChange={setShowEnvelope} />
          <Slider
            label={t(L.kLabel)}
            value={k}
            min={1}
            max={60}
            step={0.01}
            onChange={(v) => {
              setPlaying(false);
              setK(v);
            }}
            format={(v) => formatNumber(v, 2, lang)}
          />
          <Slider label={t(L.nLabel)} value={n} min={10} max={720} step={1} onChange={setN} />
        </Group>
      </RoomSlot>
    </div>
  );
}

function draw(canvas: HTMLCanvasElement, k: number, n: number, showEnvelope: boolean, sideOpen: boolean) {
  const ctx = canvas.getContext('2d')!;
  const dpr = canvas.width / canvas.clientWidth;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = WALL;
  ctx.fillRect(0, 0, W, H);
  const { S, cx, cy } = layout(W, H, sideOpen);
  const X = (x: number) => cx + x * S;
  const Y = (y: number) => cy - y * S;

  ctx.beginPath();
  ctx.arc(cx, cy, S, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(201, 163, 94, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const all = chords(n, k);
  const alpha = Math.min(0.45, Math.max(0.06, 36 / n + 0.04));
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = `rgba(240, 236, 227, ${alpha.toFixed(3)})`;
  ctx.beginPath();
  for (let i = 0; i < all.length; i++) {
    ctx.moveTo(X(all[i].a[0]), Y(all[i].a[1]));
    ctx.lineTo(X(all[i].b[0]), Y(all[i].b[1]));
  }
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';

  if (showEnvelope && k > 1.001) {
    const pts = envelopeCurve(k, 900);
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
    ctx.strokeStyle = BRASS;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  if (n <= 120) {
    ctx.fillStyle = MILK;
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / n;
      ctx.beginPath();
      ctx.arc(X(Math.cos(a)), Y(Math.sin(a)), 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
