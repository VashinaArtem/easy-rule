import { useEffect, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { numberCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Text } from '../../i18n/lang';
import { LiveNumber } from '../../ui/LiveNumber';
import { Group, Slider, Toggle } from '../../ui/controls';
import {
  DEFAULT_PARAMS,
  createFromStroke,
  createLoop,
  stepGrowth,
  type GrowthParams,
  type GrowthState,
} from './math';

const WALL = '#15120F';
const BONE: readonly [number, number, number] = [233, 226, 210];
const EMBER: readonly [number, number, number] = [227, 168, 87];
const MAX_RINGS = 10;
const RING_INTERVAL = 1.6;

const gCodec = numberCodec(0.04, 0.55, 2);
const kbCodec = numberCodec(0.2, 5.0, 2);

const L = {
  restart: { ru: 'С начала', en: 'Start over' },
  pause: { ru: 'Пауза', en: 'Pause' },
  resume: { ru: 'Продолжить', en: 'Resume' },
  more: { ru: 'Ещё', en: 'More' },
  growthLabel: { ru: 'рост', en: 'growth' },
  stiffnessLabel: { ru: 'жёсткость', en: 'stiffness' },
  showRings: { ru: 'Годовые кольца роста', en: 'Growth rings' },
  repelRadius: { ru: 'Ширина складок', en: 'Fold spacing' },
  seedShape: { ru: 'Начальный контур', en: 'Initial loop' },
  circle: { ru: 'Круг', en: 'Circle' },
  oval: { ru: 'Овал', en: 'Oval' },
  clover: { ru: 'Трилистник', en: 'Clover' },
  nodesCount: { ru: '{n} узлов', en: '{n} nodes' },
  hint: {
    ru: 'Нарисуйте замкнутый контур прямо на столе — он сам сложится в коралл.',
    en: 'Draw any closed loop on the table — it folds itself into coral.',
  },
  groupExplore: { ru: 'Параметры ленты', en: 'Ribbon parameters' },
} as const satisfies Record<string, Text>;

interface Ring {
  x: Float32Array;
  y: Float32Array;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function ageColor(age: number): string {
  // age 0 -> EMBER (young growing tip), age >= 4.5s -> BONE (mature)
  const u = clamp(age / 4.5, 0, 1);
  const e = 1 - (1 - u) * (1 - u);
  const r = Math.round(EMBER[0] + (BONE[0] - EMBER[0]) * e);
  const g = Math.round(EMBER[1] + (BONE[1] - EMBER[1]) * e);
  const b = Math.round(EMBER[2] + (BONE[2] - EMBER[2]) * e);
  return `rgb(${r},${g},${b})`;
}

function warmStart(shape: 'circle' | 'oval' | 'clover', p: GrowthParams): { state: GrowthState; rings: Ring[] } {
  const st = createLoop(shape, 46, 0.21, 1337);
  const rings: Ring[] = [];
  let nextRing = 0.6;
  const dt = 0.025;
  for (let i = 0; i < 150; i++) {
    stepGrowth(st, p, dt);
    if (st.time >= nextRing) {
      rings.push({ x: Float32Array.from(st.x), y: Float32Array.from(st.y) });
      if (rings.length > MAX_RINGS) rings.shift();
      nextRing += RING_INTERVAL;
    }
  }
  return { state: st, rings };
}

export default function DifferentialGrowth() {
  const t = useT();
  const lang = useLang();
  const room = useRoom();
  const sideOpen = room.sheet !== null;

  const [growthRate, setGrowthRate] = useUrlState('g', DEFAULT_PARAMS.growthRate, gCodec);
  const [kb, setKb] = useUrlState('kb', DEFAULT_PARAMS.kb, kbCodec);
  const [repelRadius, setRepelRadius] = useState(DEFAULT_PARAMS.repelRadius);
  const [showRings, setShowRings] = useState(true);
  const [paused, setPaused] = useState(false);
  const [shape, setShape] = useState<'circle' | 'oval' | 'clover'>('circle');
  const [nodeCount, setNodeCount] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<{ state: GrowthState; rings: Ring[]; nextRing: number } | null>(null);
  const strokeRef = useRef<[number, number][] | null>(null);

  const paramsRef = useRef<GrowthParams>({ ...DEFAULT_PARAMS });
  paramsRef.current = {
    ...DEFAULT_PARAMS,
    growthRate,
    kb,
    repelRadius,
    maxNodes: typeof window !== 'undefined' && window.innerWidth < 700 ? 1800 : 4500,
  };

  const resetSim = (kind: 'circle' | 'oval' | 'clover' = shape, withWarmup = true) => {
    if (withWarmup) {
      const { state, rings } = warmStart(kind, paramsRef.current);
      simRef.current = { state, rings, nextRing: state.time + RING_INTERVAL };
      setNodeCount(state.x.length);
    } else {
      const state = createLoop(kind, 46, 0.21, Math.floor(Math.random() * 10000));
      simRef.current = { state, rings: [], nextRing: RING_INTERVAL };
      setNodeCount(state.x.length);
    }
  };

  if (!simRef.current) {
    const { state, rings } = warmStart('circle', paramsRef.current);
    simRef.current = { state, rings, nextRing: state.time + RING_INTERVAL };
  }

  useEffect(() => {
    setNodeCount(simRef.current?.state.x.length ?? 0);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    fitCanvas(canvas);
    const ro = new ResizeObserver(() => fitCanvas(canvas));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  // Space bar pauses/resumes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Simulation and render loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let uiTimer = 0;

    const frame = (now: number) => {
      const dtReal = Math.min(0.05, (now - last) / 1000);
      last = now;

      const sim = simRef.current!;
      const p = paramsRef.current;

      if (!paused && !strokeRef.current) {
        // Two small stable overdamped sub-steps per frame
        const subDt = Math.min(0.02, dtReal * 0.65);
        stepGrowth(sim.state, p, subDt);
        stepGrowth(sim.state, p, subDt);

        if (sim.state.time >= sim.nextRing) {
          sim.rings.push({ x: Float32Array.from(sim.state.x), y: Float32Array.from(sim.state.y) });
          if (sim.rings.length > MAX_RINGS) sim.rings.shift();
          sim.nextRing = sim.state.time + RING_INTERVAL;
        }

        uiTimer += dtReal;
        if (uiTimer > 0.25) {
          uiTimer = 0;
          setNodeCount(sim.state.x.length);
        }
      }

      const canvas = canvasRef.current;
      if (canvas && canvas.clientWidth > 0) {
        drawCoral(canvas, sim.state, showRings ? sim.rings : [], strokeRef.current, sideOpen);
      }
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [paused, showRings, sideOpen]);

  // Freehand closed loop drawing directly on the table
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let activeId: number | null = null;

    const toWorld = (clientX: number, clientY: number): [number, number] => {
      const r = canvas.getBoundingClientRect();
      const z = compositionZone(r.width, r.height, sideOpen);
      const cx = z.x + z.w * 0.5;
      const cy = z.y + z.h * 0.5;
      const scale = Math.min(z.w, z.h) * 0.48;
      return [
        clamp((clientX - r.left - cx) / scale, -0.85, 0.85),
        clamp((clientY - r.top - cy) / scale, -0.85, 0.85),
      ];
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      activeId = e.pointerId;
      strokeRef.current = [toWorld(e.clientX, e.clientY)];
    };

    const onMove = (e: PointerEvent) => {
      if (activeId !== e.pointerId || !strokeRef.current) return;
      const pt = toWorld(e.clientX, e.clientY);
      const prev = strokeRef.current[strokeRef.current.length - 1];
      if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 0.018) {
        strokeRef.current.push(pt);
      }
    };

    const onUp = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      activeId = null;
      const pts = strokeRef.current;
      strokeRef.current = null;
      if (pts && pts.length >= 6) {
        const state = createFromStroke(pts, paramsRef.current.targetStep);
        simRef.current = { state, rings: [], nextRing: RING_INTERVAL };
        setNodeCount(state.x.length);
        setPaused(false);
      }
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
  }, [sideOpen]);

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" aria-label="Differential growth coral ribbon" />

      <RoomSlot slot="rule">
        <span className="hlabel__formula">
          l<sub>i</sub> ← l<sub>i</sub>·e<sup>g·dt</sup>
          <span className="hlabel__meta">
            {' · '}{t(L.growthLabel)}{' '}
            <LiveNumber
              value={growthRate}
              min={0.04}
              max={0.55}
              step={(v, dir, big) => Number(clamp(v + dir * (big ? 0.05 : 0.01), 0.04, 0.55).toFixed(2))}
              width={4}
              label={t(L.growthLabel)}
              onChange={setGrowthRate}
              format={(v) => formatNumber(v, 2, lang)}
            />
            {' · '}{t(L.stiffnessLabel)}{' '}
            <LiveNumber
              value={kb}
              min={0.2}
              max={5.0}
              step={(v, dir, big) => Number(clamp(v + dir * (big ? 0.4 : 0.1), 0.2, 5.0).toFixed(2))}
              width={4}
              label={t(L.stiffnessLabel)}
              onChange={setKb}
              format={(v) => formatNumber(v, 1, lang)}
            />
          </span>
        </span>
      </RoomSlot>

      <RoomSlot slot="hint">{t(L.hint)}</RoomSlot>

      <div className="console" role="toolbar" aria-label={t(L.seedShape)}>
        <button type="button" className="hbtn" onClick={() => resetSim(shape, false)}>
          {t(L.restart)}
        </button>
        <button type="button" className="hbtn" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
          {t(paused ? L.resume : L.pause)}
        </button>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(L.more)}
        </button>
      </div>

      <RoomSlot slot="understand">
        <Toggle label={t(L.showRings)} checked={showRings} onChange={setShowRings} />
        <div className="btn-row">
          {(['circle', 'oval', 'clover'] as const).map((s) => (
            <button
              key={s}
              type="button"
              className="btn"
              aria-pressed={shape === s}
              onClick={() => {
                setShape(s);
                resetSim(s, false);
              }}
            >
              {t(L[s])}
            </button>
          ))}
        </div>
        <p className="panel__status">{t(L.nodesCount).replace('{n}', String(nodeCount))}</p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.groupExplore)}>
          <Slider
            label={t(L.repelRadius)}
            value={repelRadius}
            min={0.055}
            max={0.14}
            step={0.005}
            onChange={setRepelRadius}
            format={(v) => formatNumber(v * 100, 1, lang)}
          />
        </Group>
      </RoomSlot>
    </div>
  );
}

function drawCoral(
  canvas: HTMLCanvasElement,
  state: GrowthState,
  rings: readonly Ring[],
  draftStroke: readonly [number, number][] | null,
  sideOpen: boolean,
) {
  const ctx = canvas.getContext('2d')!;
  const dpr = canvas.width / canvas.clientWidth;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Charcoal tabletop
  ctx.fillStyle = WALL;
  ctx.fillRect(0, 0, W, H);

  const z = compositionZone(W, H, sideOpen);
  const cx = z.x + z.w * 0.5;
  const cy = z.y + z.h * 0.5;
  const scale = Math.min(z.w, z.h) * 0.48;

  // 1. Annual growth rings (thin fading contours of past states)
  if (rings.length > 0) {
    ctx.lineWidth = 0.85;
    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      const alpha = ((r + 1) / (rings.length + 1)) * 0.16;
      ctx.strokeStyle = `rgba(233, 226, 210, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      for (let i = 0; i < ring.x.length; i++) {
        const px = cx + ring.x[i] * scale;
        const py = cy + ring.y[i] * scale;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  const { x, y, age } = state;
  const n = x.length;
  if (n >= 3) {
    // Build smooth closed path helper
    const tracePath = (ox = 0, oy = 0) => {
      ctx.beginPath();
      const lastX = cx + x[n - 1] * scale + ox;
      const lastY = cy + y[n - 1] * scale + oy;
      const firstX = cx + x[0] * scale + ox;
      const firstY = cy + y[0] * scale + oy;
      ctx.moveTo(0.5 * (lastX + firstX), 0.5 * (lastY + firstY));
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const xi = cx + x[i] * scale + ox;
        const yi = cy + y[i] * scale + oy;
        const xj = cx + x[j] * scale + ox;
        const yj = cy + y[j] * scale + oy;
        ctx.quadraticCurveTo(xi, yi, 0.5 * (xi + xj), 0.5 * (yi + yj));
      }
      ctx.closePath();
    };

    // 2. Soft drop shadow on the charcoal tabletop
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetX = 6;
    ctx.shadowOffsetY = 12;
    tracePath();
    const fillGrad = ctx.createRadialGradient(
      cx - scale * 0.22,
      cy - scale * 0.26,
      scale * 0.05,
      cx,
      cy,
      scale * 0.92,
    );
    fillGrad.addColorStop(0, '#302A24');
    fillGrad.addColorStop(0.65, '#211D18');
    fillGrad.addColorStop(1, '#191612');
    ctx.fillStyle = fillGrad;
    ctx.fill();
    ctx.restore();

    // 3. Age-colored sculpted ribbon (ember for newly divided tips, bone for mature coral)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const ribbonW = Math.max(2.6, Math.min(5.0, scale * 0.015));
    ctx.lineWidth = ribbonW;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = cx + x[i] * scale;
      const yi = cy + y[i] * scale;
      const xj = cx + x[j] * scale;
      const yj = cy + y[j] * scale;
      ctx.strokeStyle = ageColor(0.5 * (age[i] + age[j]));
      ctx.beginPath();
      ctx.moveTo(xi, yi);
      ctx.lineTo(xj, yj);
      ctx.stroke();
    }

    // 4. Crisp top-left rim highlight giving physical edge thickness
    ctx.save();
    ctx.lineWidth = 1.05;
    ctx.strokeStyle = 'rgba(255, 248, 235, 0.42)';
    tracePath(-1.0, -1.2);
    ctx.stroke();
    ctx.restore();
  }

  // 5. User freehand draft loop
  if (draftStroke && draftStroke.length >= 2) {
    ctx.save();
    ctx.strokeStyle = '#E3A857';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    for (let i = 0; i < draftStroke.length; i++) {
      const px = cx + draftStroke[i][0] * scale;
      const py = cy + draftStroke[i][1] * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}
