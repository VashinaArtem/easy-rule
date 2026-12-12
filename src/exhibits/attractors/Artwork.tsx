import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { enumCodec, numberCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Text } from '../../i18n/lang';
import { DockTabs } from '../../ui/DockTabs';
import { LiveNumber } from '../../ui/LiveNumber';
import { Group, Toggle } from '../../ui/controls';
import {
  PRESETS,
  asinhTone,
  attractorBounds,
  type AttractorParams,
  type Family,
} from './math';

const WALL = '#15120F';
const PAPER = '#EDEFEB';
const PARAM_MIN = -3;
const PARAM_MAX = 3;
const TARGET_SAMPLES = 7_500_000;
const BATCH_SAMPLES = 180_000;
const LUT_SIZE = 1024;

type Look = 'charcoal' | 'ink';

const familyCodec = enumCodec<Family>(['clifford', 'dejong']);
const lookCodec = enumCodec<Look>(['charcoal', 'ink']);
const paramCodec = numberCodec(PARAM_MIN, PARAM_MAX, 3);

const L = {
  presets: { ru: 'Пресеты', en: 'Presets' },
  nextPreset: { ru: 'Следующий узор →', en: 'Next pattern →' },
  tabMap: { ru: 'Карта (a, b)', en: 'Map (a, b)' },
  tabView: { ru: 'Вид', en: 'Look' },
  lookInk: { ru: 'Бумага', en: 'Paper' },
  lookCharcoal: { ru: 'Уголь', en: 'Charcoal' },
  clifford: { ru: 'Клиффорд', en: 'Clifford' },
  dejong: { ru: 'Де Йонг', en: 'de Jong' },
  fadingTrails: { ru: 'Затухающие следы при движении', en: 'Fading trails while dragging' },
  xyPad: { ru: 'Карта узоров (a, b)', en: 'Pattern map (a, b)' },
  padCaption: {
    ru: 'Золотые точки — живые аттракторы. Кликните по любой или ведите рядом с ней.',
    en: 'Gold dots mark rich attractors. Click any dot or drag near it.',
  },
  restorePreset: { ru: 'Вернуть узор', en: 'Restore pattern' },
  samplesCount: { ru: '{m} млн точек', en: '{m}M points' },
  collapsed: {
    ru: 'Орбита схлопнулась в точку — нажмите на золотую точку справа или выберите пресет.',
    en: 'The orbit collapsed — click a gold dot on the right or pick a preset.',
  },
  hint: {
    ru: 'Ведите по холсту, меняя a и b — шёлковая ткань перекладывается в реальном времени.',
    en: 'Drag across the canvas to steer a and b — the silk folds in real time.',
  },
  groupExplore: { ru: 'Накопление и вид', en: 'Accumulation & look' },
} as const satisfies Record<string, Text>;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function buildPaletteLut(look: Look): Uint32Array {
  const lut = new Uint32Array(LUT_SIZE);
  for (let i = 0; i < LUT_SIZE; i++) {
    const t = i / (LUT_SIZE - 1);
    let r: number, g: number, b: number;
    if (look === 'charcoal') {
      if (t < 0.65) {
        const u = t / 0.65;
        const e = Math.pow(u, 0.92);
        r = 21 + (233 - 21) * e;
        g = 18 + (226 - 18) * e;
        b = 15 + (210 - 15) * e;
      } else {
        const u = (t - 0.65) / 0.35;
        r = 233 + (227 - 233) * u;
        g = 226 + (168 - 226) * u;
        b = 210 + (87 - 210) * u;
      }
    } else {
      const e = Math.pow(t, 0.95);
      r = 237 + (21 - 237) * e;
      g = 239 + (23 - 239) * e;
      b = 235 + (29 - 235) * e;
    }
    const R = clamp(Math.round(r), 0, 255);
    const G = clamp(Math.round(g), 0, 255);
    const B = clamp(Math.round(b), 0, 255);
    lut[i] = (255 << 24) | (B << 16) | (G << 8) | R;
  }
  return lut;
}

export default function Attractors() {
  const t = useT();
  const lang = useLang();
  const room = useRoom();
  const sideOpen = room.sheet !== null;

  const [family, setFamily] = useUrlState<Family>('f', 'clifford', familyCodec);
  const [a, setA] = useUrlState('a', -1.4, paramCodec);
  const [b, setB] = useUrlState('b', 1.6, paramCodec);
  const [c, setC] = useUrlState('c', 1.0, paramCodec);
  const [d, setD] = useUrlState('d', 0.7, paramCodec);
  const [look, setLook] = useUrlState<Look>('look', 'charcoal', lookCodec);
  const [fading, setFading] = useState(false);
  const [dockTab, setDockTab] = useState<'map' | 'view'>('map');
  const [collapsed, setCollapsed] = useState(false);
  const [samplesM, setSamplesM] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<ImageData | null>(null);
  const bufRef = useRef<Float32Array | null>(null);
  const gridRef = useRef(0);

  const orbitRef = useRef({ x: 0.1, y: 0.1, total: 0, nonZero: 0 });
  const draggingRef = useRef(false);

  const lut = useMemo(() => buildPaletteLut(look), [look]);
  const params: AttractorParams = useMemo(() => ({ family, a, b, c, d }), [family, a, b, c, d]);

  const prevKeyRef = useRef('');
  const paramKey = `${family}|${a.toFixed(4)}|${b.toFixed(4)}|${c.toFixed(4)}|${d.toFixed(4)}`;

  const ensureBuffers = () => {
    const N = window.innerWidth < 700 ? 512 : 768;
    if (gridRef.current !== N || !bufRef.current || !offRef.current || !imgRef.current) {
      gridRef.current = N;
      bufRef.current = new Float32Array(N * N);
      const off = document.createElement('canvas');
      off.width = N;
      off.height = N;
      offRef.current = off;
      imgRef.current = off.getContext('2d')!.createImageData(N, N);
      orbitRef.current = { x: 0.1, y: 0.1, total: 0, nonZero: 0 };
    }
    return { N, buf: bufRef.current, off: offRef.current, img: imgRef.current };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    fitCanvas(canvas);
    const ro = new ResizeObserver(() => fitCanvas(canvas));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let raf = 0;
    let active = true;

    const { buf } = ensureBuffers();
    if (prevKeyRef.current !== paramKey) {
      prevKeyRef.current = paramKey;
      if (fading && draggingRef.current) {
        for (let i = 0; i < buf.length; i++) buf[i] *= 0.62;
        orbitRef.current.total *= 0.62;
      } else {
        buf.fill(0);
        orbitRef.current = { x: 0.1, y: 0.1, total: 0, nonZero: 0 };
        setCollapsed(false);
        setSamplesM(0);
      }
    }

    const { maxX, maxY } = attractorBounds(params);
    const padX = maxX * 1.08;
    const padY = maxY * 1.08;
    const invX = 0.5 / padX;
    const invY = 0.5 / padY;

    const frame = () => {
      if (!active) return;
      const canvas = canvasRef.current;
      if (!canvas || canvas.clientWidth === 0) {
        raf = requestAnimationFrame(frame);
        return;
      }

      const { N: G, buf: hist, off, img } = ensureBuffers();
      const st = orbitRef.current;

      if (st.total < TARGET_SAMPLES) {
        let x = st.x;
        let y = st.y;
        const { family: fam, a: pa, b: pb, c: pc, d: pd } = params;

        if (st.total === 0) {
          x = 0.1;
          y = 0.1;
          for (let i = 0; i < 200; i++) {
            const nx = fam === 'clifford' ? Math.sin(pa * y) + pc * Math.cos(pa * x) : Math.sin(pa * y) - Math.cos(pb * x);
            const ny = fam === 'clifford' ? Math.sin(pb * x) + pd * Math.cos(pb * y) : Math.sin(pc * x) - Math.cos(pd * y);
            x = nx;
            y = ny;
          }
        }

        const batch = st.total === 0 ? BATCH_SAMPLES * 2 : BATCH_SAMPLES;
        let nonZero = st.nonZero;
        if (fam === 'clifford') {
          for (let i = 0; i < batch; i++) {
            const nx = Math.sin(pa * y) + pc * Math.cos(pa * x);
            const ny = Math.sin(pb * x) + pd * Math.cos(pb * y);
            x = nx;
            y = ny;
            const ix = ((x * invX + 0.5) * G) | 0;
            const iy = ((0.5 - y * invY) * G) | 0;
            if (ix >= 0 && ix < G && iy >= 0 && iy < G) {
              const idx = iy * G + ix;
              if (hist[idx] === 0) nonZero++;
              hist[idx] += 1;
            }
          }
        } else {
          for (let i = 0; i < batch; i++) {
            const nx = Math.sin(pa * y) - Math.cos(pb * x);
            const ny = Math.sin(pc * x) - Math.cos(pd * y);
            x = nx;
            y = ny;
            const ix = ((x * invX + 0.5) * G) | 0;
            const iy = ((0.5 - y * invY) * G) | 0;
            if (ix >= 0 && ix < G && iy >= 0 && iy < G) {
              const idx = iy * G + ix;
              if (hist[idx] === 0) nonZero++;
              hist[idx] += 1;
            }
          }
        }

        const prevTotal = st.total;
        st.x = x;
        st.y = y;
        st.total += batch;
        st.nonZero = nonZero;

        if (prevTotal === 0) {
          setCollapsed(nonZero < G * G * 0.004);
        }
        setSamplesM(st.total / 1_000_000);
      }

      const px32 = new Uint32Array(img.data.buffer);
      const normFactor = (G * G) / Math.max(1, st.total);
      const scaleIdx = LUT_SIZE - 1;
      for (let i = 0; i < hist.length; i++) {
        const h = hist[i];
        if (h === 0) {
          px32[i] = lut[0];
        } else {
          const rho = h * normFactor;
          const tVal = asinhTone(rho, 0.85, 26);
          px32[i] = lut[(tVal * scaleIdx) | 0];
        }
      }
      off.getContext('2d')!.putImageData(img, 0, 0);

      const ctx = canvas.getContext('2d')!;
      const dpr = canvas.width / canvas.clientWidth;
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = WALL;
      ctx.fillRect(0, 0, W, H);

      const z = compositionZone(W, H, sideOpen);
      const side = Math.min(z.w, z.h) * (look === 'ink' ? 0.88 : 0.96);
      const x0 = z.x + (z.w - side) * 0.5;
      const y0 = z.y + (z.h - side) * 0.5;

      if (look === 'ink') {
        const pad = Math.max(10, side * 0.035);
        ctx.fillStyle = PAPER;
        ctx.fillRect(x0 - pad, y0 - pad, side + pad * 2, side + pad * 2);
      }
      ctx.drawImage(off, x0, y0, side, side);

      if (st.total < TARGET_SAMPLES) {
        raf = requestAnimationFrame(frame);
      }
    };

    raf = requestAnimationFrame(frame);
    return () => {
      active = false;
      cancelAnimationFrame(raf);
    };
  }, [params, paramKey, lut, look, sideOpen, fading]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let activeId: number | null = null;
    let x0 = 0, y0 = 0, a0 = 0, b0 = 0;

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      activeId = e.pointerId;
      draggingRef.current = true;
      x0 = e.clientX;
      y0 = e.clientY;
      a0 = a;
      b0 = b;
    };
    const onMove = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      const span = Math.max(280, Math.min(canvas.clientWidth, canvas.clientHeight));
      const na = clamp(a0 + ((e.clientX - x0) / span) * 2.2, PARAM_MIN, PARAM_MAX);
      const nb = clamp(b0 - ((e.clientY - y0) / span) * 2.2, PARAM_MIN, PARAM_MAX);
      setA(Number(na.toFixed(3)));
      setB(Number(nb.toFixed(3)));
    };
    const onUp = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      activeId = null;
      draggingRef.current = false;
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
  }, [a, b, setA, setB]);

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setFamily(p.family);
    setA(p.a);
    setB(p.b);
    setC(p.c);
    setD(p.d);
  };

  const switchFamily = (next: Family) => {
    if (next === family) return;
    const first = PRESETS.find((p) => p.family === next);
    if (first) applyPreset(first);
    else setFamily(next);
  };

  const familyPresets = useMemo(() => PRESETS.filter((p) => p.family === family), [family]);

  const stepP = (v: number, dir: 1 | -1, big: boolean) =>
    Number(clamp(v + dir * (big ? 0.1 : 0.01), PARAM_MIN, PARAM_MAX).toFixed(3));

  const fmtP = (v: number) => formatNumber(v, 2, lang);

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" aria-label="Clifford and de Jong strange attractor" />

      <RoomSlot slot="rule">
        <span className="hlabel__formula">
          {family === 'clifford' ? 'sin(ay) + c·cos(ax)' : 'sin(ay) − cos(bx)'}
          <span className="hlabel__meta">
            {' · '}a ={' '}
            <LiveNumber value={a} min={PARAM_MIN} max={PARAM_MAX} step={stepP} width={5} label="a" onChange={setA} format={fmtP} />
            {', '}b ={' '}
            <LiveNumber value={b} min={PARAM_MIN} max={PARAM_MAX} step={stepP} width={5} label="b" onChange={setB} format={fmtP} />
            {', '}c ={' '}
            <LiveNumber value={c} min={PARAM_MIN} max={PARAM_MAX} step={stepP} width={5} label="c" onChange={setC} format={fmtP} />
            {', '}d ={' '}
            <LiveNumber value={d} min={PARAM_MIN} max={PARAM_MAX} step={stepP} width={5} label="d" onChange={setD} format={fmtP} />
          </span>
        </span>
      </RoomSlot>

      <RoomSlot slot="hint">{collapsed ? t(L.collapsed) : t(L.hint)}</RoomSlot>

      <div className="console" role="toolbar" aria-label={t(L.presets)}>
        <button
          type="button"
          className="hbtn hbtn--primary"
          onClick={() => {
            const idx = PRESETS.findIndex((p) => p.family === family && Math.abs(p.a - a) < 0.02 && Math.abs(p.b - b) < 0.02);
            applyPreset(PRESETS[(idx + 1) % PRESETS.length]);
          }}
        >
          {t(L.nextPreset)}
        </button>
      </div>

      <RoomSlot slot="understand">
        <p className="panel__status">
          {t(L.samplesCount).replace('{m}', formatNumber(samplesM, 1, lang))}
        </p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <DockTabs
          value={dockTab}
          onChange={setDockTab}
          tabs={[
            { id: 'map', label: t(L.tabMap) },
            { id: 'view', label: t(L.tabView) },
          ]}
        />
        {dockTab === 'map' ? (
          <Group title={t(L.xyPad)}>
            <XYPad
              a={a}
              b={b}
              spots={familyPresets.map((p) => ({ id: p.id, a: p.a, b: p.b, name: t(p.name), preset: p }))}
              label={t(L.xyPad)}
              onChange={(na, nb) => {
                setA(na);
                setB(nb);
              }}
              onSelectSpot={(p) => applyPreset(p)}
            />
            <p className="dock-section__caption">{t(L.padCaption)}</p>
            <div className="stage-chip-row">
              <button type="button" className="stage-chip" aria-pressed={family === 'clifford'} onClick={() => switchFamily('clifford')}>
                {t(L.clifford)}
              </button>
              <button type="button" className="stage-chip" aria-pressed={family === 'dejong'} onClick={() => switchFamily('dejong')}>
                {t(L.dejong)}
              </button>
            </div>
            {collapsed ? (
              <div className="stage-chip-row">
                <button type="button" className="stage-chip" onClick={() => applyPreset(familyPresets[0] ?? PRESETS[0])}>
                  {t(L.restorePreset)}
                </button>
              </div>
            ) : null}
          </Group>
        ) : (
          <Group title={t(L.groupExplore)}>
            <div className="stage-chip-row">
              <button type="button" className="stage-chip" aria-pressed={look === 'charcoal'} onClick={() => setLook('charcoal')}>
                {t(L.lookCharcoal)}
              </button>
              <button type="button" className="stage-chip" aria-pressed={look === 'ink'} onClick={() => setLook('ink')}>
                {t(L.lookInk)}
              </button>
            </div>
            <Toggle label={t(L.fadingTrails)} checked={fading} onChange={setFading} />
          </Group>
        )}
      </RoomSlot>
    </div>
  );
}

function XYPad({
  a,
  b,
  spots,
  label,
  onChange,
  onSelectSpot,
}: {
  a: number;
  b: number;
  spots: { id: string; a: number; b: number; name: string; preset: (typeof PRESETS)[number] }[];
  label: string;
  onChange: (a: number, b: number) => void;
  onSelectSpot: (preset: (typeof PRESETS)[number]) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const update = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const u = clamp((e.clientX - r.left) / r.width, 0, 1);
    const v = clamp(1 - (e.clientY - r.top) / r.height, 0, 1);
    onChange(
      Number((PARAM_MIN + u * (PARAM_MAX - PARAM_MIN)).toFixed(3)),
      Number((PARAM_MIN + v * (PARAM_MAX - PARAM_MIN)).toFixed(3)),
    );
  };
  const toPctX = (val: number) => ((val - PARAM_MIN) / (PARAM_MAX - PARAM_MIN)) * 100;
  const toPctY = (val: number) => (1 - (val - PARAM_MIN) / (PARAM_MAX - PARAM_MIN)) * 100;
  const px = toPctX(a);
  const py = toPctY(b);

  return (
    <div
      ref={ref}
      role="slider"
      aria-label={label}
      aria-valuetext={`a=${a.toFixed(2)}, b=${b.toFixed(2)}`}
      tabIndex={0}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => {
        if (dragging.current) update(e);
      }}
      onPointerUp={() => {
        dragging.current = false;
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
      style={{
        position: 'relative',
        height: 142,
        border: '1px solid var(--line)',
        background: 'color-mix(in srgb, var(--ink) 5%, transparent)',
        cursor: 'crosshair',
        touchAction: 'none',
        overflow: 'hidden',
      }}
    >
      <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: 'var(--line)' }} />
      <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: 1, background: 'var(--line)' }} />

      {/* Rich attractor spots: soft golden halo + clickable marker */}
      {spots.map((s) => {
        const sx = toPctX(s.a);
        const sy = toPctY(s.b);
        const near = Math.hypot(s.a - a, s.b - b) < 0.14;
        return (
          <button
            key={s.id}
            type="button"
            title={s.name}
            onClick={(e) => {
              e.stopPropagation();
              onSelectSpot(s.preset);
            }}
            style={{
              position: 'absolute',
              left: `${sx}%`,
              top: `${sy}%`,
              transform: 'translate(-50%, -50%)',
              width: 24,
              height: 24,
              padding: 0,
              border: 0,
              borderRadius: '50%',
              background: near
                ? 'radial-gradient(circle, rgba(227,168,87,0.48) 0%, rgba(227,168,87,0) 70%)'
                : 'radial-gradient(circle, rgba(227,168,87,0.3) 0%, rgba(227,168,87,0) 70%)',
              cursor: 'pointer',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <span
              style={{
                width: near ? 8 : 6,
                height: near ? 8 : 6,
                borderRadius: '50%',
                background: '#E3A857',
                boxShadow: '0 0 0 1.5px rgba(21,18,15,0.65)',
              }}
            />
          </button>
        );
      })}

      {/* Compact short labels positioned cleanly without overlapping each other or axis */}
      {spots.map((s, idx) => {
        const shortName = s.name.includes('·') ? s.name.split('·').pop()!.trim() : s.name;
        const sx = toPctX(s.a);
        const sy = toPctY(s.b);
        const below = idx % 2 === 1;
        return (
          <span
            key={`${s.id}-lbl`}
            style={{
              position: 'absolute',
              left: `${clamp(sx + (idx === 0 ? 6 : idx === 1 ? -6 : 0), 18, 84)}%`,
              top: `${clamp(below ? sy + 12 : sy - 11, 10, 92)}%`,
              transform: below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
              fontSize: '0.62rem',
              lineHeight: 1.1,
              color: '#E3A857',
              opacity: 0.92,
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
              textShadow: '0 1px 3px rgba(0,0,0,0.85)',
            }}
            aria-hidden="true"
          >
            {shortName}
          </span>
        );
      })}

      <span style={{ position: 'absolute', right: 6, bottom: 3, fontSize: '0.68rem', color: 'var(--ink-soft)', pointerEvents: 'none' }}>a →</span>
      <span style={{ position: 'absolute', left: 6, bottom: 3, fontSize: '0.68rem', color: 'var(--ink-soft)', pointerEvents: 'none' }}>b ↑</span>
      <div
        style={{
          position: 'absolute',
          left: `${px}%`,
          top: `${py}%`,
          width: 11,
          height: 11,
          marginLeft: -5.5,
          marginTop: -5.5,
          borderRadius: '50%',
          background: 'var(--ink)',
          border: '2px solid var(--ui)',
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}
