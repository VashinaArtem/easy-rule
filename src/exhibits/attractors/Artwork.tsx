import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { enumCodec, numberCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Text } from '../../i18n/lang';
import { S } from '../../i18n/strings';
import { LiveNumber } from '../../ui/LiveNumber';
import { StageWidget } from '../../ui/StageWidget';
import { Choice, Group, Toggle } from '../../ui/controls';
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
  lookInk: { ru: 'Бумага', en: 'Paper' },
  lookCharcoal: { ru: 'Уголь', en: 'Charcoal' },
  family: { ru: 'Семейство', en: 'Family' },
  clifford: { ru: 'Клиффорд', en: 'Clifford' },
  dejong: { ru: 'Де Йонг', en: 'de Jong' },
  fadingTrails: { ru: 'Затухающие следы при движении', en: 'Fading trails while dragging' },
  xyPad: { ru: 'Пэд a, b', en: 'a, b pad' },
  padChip: { ru: 'Пэд a, b', en: 'Pad a, b' },
  restorePreset: { ru: 'Вернуть узор', en: 'Restore pattern' },
  samplesCount: { ru: '{m} млн точек', en: '{m}M points' },
  collapsed: {
    ru: 'Орбита схлопнулась в точку или цикл — сдвиньте a, b или выберите пресет.',
    en: 'The orbit collapsed to a point or short cycle — nudge a, b or pick a preset.',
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
  // Little-endian ABGR packing for ImageData Uint32Array view
  for (let i = 0; i < LUT_SIZE; i++) {
    const t = i / (LUT_SIZE - 1);
    let r: number, g: number, b: number;
    if (look === 'charcoal') {
      // Charcoal #15120F -> Bone #E9E2D2 -> Ember #E3A857 in dense folds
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
      // Hall I print inversion: Paper #EDEFEB -> Ink #15171D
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
  const [menu, setMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [samplesM, setSamplesM] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<ImageData | null>(null);
  const bufRef = useRef<Float32Array | null>(null);
  const gridRef = useRef(0);

  // Orbit state
  const orbitRef = useRef({ x: 0.1, y: 0.1, total: 0, nonZero: 0 });
  const draggingRef = useRef(false);

  const lut = useMemo(() => buildPaletteLut(look), [look]);
  const params: AttractorParams = useMemo(() => ({ family, a, b, c, d }), [family, a, b, c, d]);

  // Reset density histogram when parameters change (unless fading-trails mode while dragging)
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

  // Main accumulation & render loop
  useEffect(() => {
    let raf = 0;
    let active = true;

    const { buf } = ensureBuffers();
    if (prevKeyRef.current !== paramKey) {
      prevKeyRef.current = paramKey;
      if (fading && draggingRef.current) {
        // Signed fading-trails mode: decay existing density instead of clearing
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

        // Burn-in on fresh buffer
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

        // Detect collapsed orbit after first batch
        if (prevTotal === 0) {
          setCollapsed(nonZero < G * G * 0.004);
        }
        setSamplesM(st.total / 1_000_000);
      }

      // Fixed-reference asinh tone map into ImageData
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

      // Blit centered into the composition zone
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
        // Print plate on the charcoal table so light room chrome stays crisp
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

  // Direct canvas drag acts as a smooth XY pad for (a, b)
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
        <div className="menu">
          <button type="button" className="hbtn" aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu((m) => !m)}>
            {t(L.presets)}
          </button>
          {menu ? (
            <div className="menu__list" role="menu">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    applyPreset(p);
                    setMenu(false);
                  }}
                >
                  {t(p.name)}
                  <small>{t(p.note)}</small>
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className="hbtn"
          aria-pressed={look === 'ink'}
          onClick={() => setLook(look === 'charcoal' ? 'ink' : 'charcoal')}
        >
          {t(look === 'charcoal' ? L.lookInk : L.lookCharcoal)}
        </button>
        {collapsed ? (
          <button type="button" className="hbtn" onClick={() => applyPreset(PRESETS[0])}>
            {t(L.restorePreset)}
          </button>
        ) : null}
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(S.aboutBtn)}
        </button>
      </div>

      <StageWidget title={t(L.xyPad)} chipLabel={t(L.padChip)}>
        <XYPad a={a} b={b} label={t(L.xyPad)} onChange={(na, nb) => { setA(na); setB(nb); }} />
        <div className="stage-chip-row">
          <button type="button" className="stage-chip" aria-pressed={family === 'clifford'} onClick={() => setFamily('clifford')}>
            {t(L.clifford)}
          </button>
          <button type="button" className="stage-chip" aria-pressed={family === 'dejong'} onClick={() => setFamily('dejong')}>
            {t(L.dejong)}
          </button>
        </div>
      </StageWidget>

      <RoomSlot slot="understand">
        <Choice
          label={t(L.family)}
          value={family}
          onChange={setFamily}
          options={[
            { value: 'clifford', label: t(L.clifford) },
            { value: 'dejong', label: t(L.dejong) },
          ]}
        />
        {collapsed ? (
          <div className="btn-row">
            <button type="button" className="btn" onClick={() => applyPreset(PRESETS[0])}>
              {t(L.restorePreset)}
            </button>
          </div>
        ) : null}
        <p className="panel__status">
          {t(L.samplesCount).replace('{m}', formatNumber(samplesM, 1, lang))}
        </p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.groupExplore)}>
          <Toggle label={t(L.fadingTrails)} checked={fading} onChange={setFading} />
        </Group>
      </RoomSlot>
    </div>
  );
}

function XYPad({
  a,
  b,
  label,
  onChange,
}: {
  a: number;
  b: number;
  label: string;
  onChange: (a: number, b: number) => void;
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
  const px = ((a - PARAM_MIN) / (PARAM_MAX - PARAM_MIN)) * 100;
  const py = (1 - (b - PARAM_MIN) / (PARAM_MAX - PARAM_MIN)) * 100;

  return (
    <div
      ref={ref}
      role="slider"
      aria-label={label}
      aria-valuetext={`a=${a.toFixed(2)}, b=${b.toFixed(2)}`}
      tabIndex={0}
      onPointerDown={(e) => {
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
        height: 118,
        border: '1px solid var(--line)',
        background: 'color-mix(in srgb, var(--ink) 4%, transparent)',
        cursor: 'crosshair',
        touchAction: 'none',
      }}
    >
      <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: 'var(--line)' }} />
      <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: 1, background: 'var(--line)' }} />
      <span style={{ position: 'absolute', right: 6, bottom: 3, fontSize: '0.7rem', color: 'var(--ink-soft)', pointerEvents: 'none' }}>a →</span>
      <span style={{ position: 'absolute', left: 6, top: 3, fontSize: '0.7rem', color: 'var(--ink-soft)', pointerEvents: 'none' }}>b ↑</span>
      <div
        style={{
          position: 'absolute',
          left: `${px}%`,
          top: `${py}%`,
          width: 12,
          height: 12,
          marginLeft: -6,
          marginTop: -6,
          borderRadius: '50%',
          background: 'var(--ui)',
          border: '2px solid var(--ink)',
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}
