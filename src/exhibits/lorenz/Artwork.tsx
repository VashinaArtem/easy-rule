import { useEffect, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { lookAt, multiply, orbitEye, perspective, type Mat4 } from '../../gl/mat4';
import { useFrameLoop } from '../../hooks/useFrameLoop';
import { enumCodec, numberCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Lang, type Localized } from '../../i18n/lang';
import { S } from '../../i18n/strings';
import { themes } from '../../theme/halls';
import { ActionButton, ArtworkError, Group, Slider, Toggle } from '../../ui/controls';
import { LiveNumber } from '../../ui/LiveNumber';
import type { ArtworkProps } from '../types';
import { CLASSIC, fixedPoints, hopfRho, rk4, type LorenzParams } from './math';
import { LorenzRenderer } from './renderer';

const N = 700;
const T = 220;
const DT = 0.005;
const CENTER = [0, 0, 26.5];

const PALETTE = {
  wall: themes.chaos.wall,
  bone: themes.chaos.materials.bone,
  ember: themes.chaos.materials.ember,
};

const modeCodec = enumCodec(['cloud', 'butterfly'] as const);
const sigmaCodec = numberCodec(1, 30, 2);
const rhoCodec = numberCodec(0.5, 60, 2);
const betaCodec = numberCodec(0.5, 6, 3);

const L: Record<string, Localized> = {
  aria: {
    ru: 'Аттрактор Лоренца. Стрелки вращают, плюс и минус меняют расстояние.',
    en: 'The Lorenz attractor. Arrow keys rotate; plus and minus change distance.',
  },
  chaoticHint: {
    ru: 'Хаос: траектории чувствительны к малейшему сдвигу. Тяните ρ к 24,74.',
    en: 'Chaotic regime: trajectories diverge from the tiniest shift. Drag ρ toward 24.74.',
  },
  calmHint: {
    ru: 'Ниже ρ ≈ 24,74 появляются устойчивые точки покоя — облако оседает.',
    en: 'Below ρ ≈ 24.74 stable fixed points appear and trajectories settle.',
  },
  gapLabel: { ru: 'Расстояние между бабочками', en: 'Distance between butterflies' },
  butterflies: { ru: 'Две бабочки', en: 'Two butterflies' },
  pause: { ru: 'Пауза', en: 'Pause' },
  resume: { ru: 'Продолжить', en: 'Resume' },
  restart: { ru: 'Сначала', en: 'Start over' },
  more: { ru: 'Подробнее', en: 'More' },
  rule: { ru: 'Правило', en: 'Rule' },
  motion: { ru: 'Движение', en: 'Motion' },
  speed: { ru: 'Скорость', en: 'Speed' },
  spin: { ru: 'Медленное вращение', en: 'Slow spin' },
  fixed: { ru: 'Показать точки покоя', en: 'Show fixed points' },
  classic: { ru: 'Классические значения', en: 'Restore classic values' },
  rhoHint: { ru: 'Классическое значение — 28. Засечка — бифуркация 24,74.', en: 'Classic value is 28. Tick marks bifurcation at 24.74.' },
  sigmaLabel: { ru: 'Параметр σ', en: 'Parameter σ' },
  rhoLabel: { ru: 'Параметр ρ', en: 'Parameter ρ' },
  betaLabel: { ru: 'Параметр β', en: 'Parameter β' },
};

function seed(mode: 'cloud' | 'butterfly'): Float64Array {
  const s = new Float64Array(N * 3);
  const rand = mulberry32(7);
  const ball = (cx: number, cy: number, cz: number, radius: number, from: number, to: number) => {
    for (let i = from; i < to; i++) {
      let x: number, y: number, z: number;
      do {
        x = rand() * 2 - 1;
        y = rand() * 2 - 1;
        z = rand() * 2 - 1;
      } while (x * x + y * y + z * z > 1);
      s[i * 3] = cx + x * radius;
      s[i * 3 + 1] = cy + y * radius;
      s[i * 3 + 2] = cz + z * radius;
    }
  };
  if (mode === 'cloud') ball(1, 1, 22, 2.5, 0, N);
  else {
    ball(1, 1, 22, 2e-6, 0, N / 2);
    ball(1 + 1e-5, 1, 22, 2e-6, N / 2, N);
  }
  return s;
}

function mulberry32(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
function formatGap(g: number, lang: Lang): string {
  if (g >= 0.01) return formatNumber(g, 2, lang);
  const e = Math.floor(Math.log10(Math.max(1e-12, g)));
  const m = formatNumber(g / 10 ** e, 1, lang);
  return `${m}·10⁻${String(-e).split('').map((d) => SUP[Number(d)]).join('')}`;
}

function centroidGap(state: Float64Array): number {
  const h = N / 2;
  let ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0;
  for (let i = 0; i < h; i++) {
    ax += state[i * 3];
    ay += state[i * 3 + 1];
    az += state[i * 3 + 2];
    bx += state[(i + h) * 3];
    by += state[(i + h) * 3 + 1];
    bz += state[(i + h) * 3 + 2];
  }
  return Math.hypot(ax - bx, ay - by, az - bz) / h;
}

/** Shifts NDC center into the composition zone so the attractor never sits under the UI. */
function zoneShift(w: number, h: number, sideOpen: boolean): Mat4 {
  const z = compositionZone(w, h, sideOpen);
  const tx = ((z.x + z.w * 0.5) / w) * 2 - 1;
  const ty = 1 - ((z.y + z.h * 0.5) / h) * 2;
  const s = Math.min(z.w / w, z.h / h) * 0.94;
  return new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1, 0, tx, ty, 0, 1]);
}

export default function LorenzArtwork({ reducedMotion }: ArtworkProps) {
  const lang = useLang();
  const t = useT();
  const room = useRoom();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<LorenzRenderer | null>(null);
  const state = useRef<Float64Array>(new Float64Array(N * 3));
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useUrlState('mode', 'cloud', modeCodec);
  const [sigma, setSigma] = useUrlState('sigma', CLASSIC.sigma, sigmaCodec);
  const [rho, setRho] = useUrlState('rho', CLASSIC.rho, rhoCodec);
  const [beta, setBeta] = useUrlState('beta', CLASSIC.beta, betaCodec);
  const [speed, setSpeed] = useState(2);
  const [paused, setPaused] = useState(reducedMotion);
  const [spin, setSpin] = useState(!reducedMotion);
  const [showFixed, setShowFixed] = useState(false);
  const [gap, setGap] = useState(0);
  const params = useRef<LorenzParams>({ sigma, rho, beta });
  const cam = useRef({ yaw: 0.45, pitch: 0.22, dist: 84 });
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const frames = useRef(0);
  const live = useRef({ paused, spin, speed, showFixed, mode, sheet: room.sheet });

  useEffect(() => {
    params.current = { sigma, rho, beta };
  }, [sigma, rho, beta]);
  useEffect(() => {
    live.current = { paused, spin, speed, showFixed, mode, sheet: room.sheet };
  }, [paused, spin, speed, showFixed, mode, room.sheet]);

  useEffect(() => {
    try {
      renderer.current = new LorenzRenderer(canvasRef.current!);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    return () => {
      renderer.current?.dispose();
      renderer.current = null;
    };
  }, []);

  useEffect(() => {
    const r = renderer.current;
    if (!r) return;
    const s = seed(mode);
    state.current = s;
    r.reset(s, N, T);
    // Warm up the cloud so the butterfly shape is visible immediately.
    const warm = mode === 'butterfly' ? (reducedMotion ? T * 3 : 20) : T * 2;
    for (let i = 0; i < warm; i++) {
      rk4(s, N, DT, 2, params.current);
      r.push(s);
    }
    setGap(mode === 'butterfly' ? centroidGap(s) : 0);
  }, [mode, error, reducedMotion]);

  const restart = () => {
    const r = renderer.current;
    if (!r) return;
    const s = seed(mode);
    state.current = s;
    r.reset(s, N, T);
    setGap(mode === 'butterfly' ? centroidGap(s) : 0);
  };

  useFrameLoop(canvasRef, (dt) => {
    const r = renderer.current;
    const canvas = canvasRef.current;
    if (!r || !canvas || r.N === 0) return;
    fitCanvas(canvas, 1.75);
    const lv = live.current;
    if (!lv.paused) {
      rk4(state.current, N, DT, Math.round(lv.speed), params.current);
      r.push(state.current);
      frames.current++;
      if (lv.mode === 'butterfly' && frames.current % 6 === 0) setGap(centroidGap(state.current));
    }
    if (lv.spin && !drag.current) cam.current.yaw += dt * 0.07;

    const c = cam.current;
    const eye = orbitEye(CENTER, c.dist, c.yaw, c.pitch, 'z');
    const aspect = canvas.width / canvas.height;
    const vp = multiply(perspective(0.7, aspect, 1, 500), lookAt(eye, CENTER, [0, 0, 1]));
    const mvp = multiply(zoneShift(canvas.clientWidth, canvas.clientHeight, lv.sheet !== null), vp);
    const eq = lv.showFixed ? fixedPoints(params.current).slice(1) : [];
    r.draw(mvp, PALETTE, lv.mode === 'butterfly', lv.mode === 'butterfly' ? 0.36 : 0.14, eq);
  });

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      el.dataset.dragging = 'true';
    };
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      cam.current.yaw -= (e.clientX - d.x) * 0.006;
      cam.current.pitch = Math.max(-1.4, Math.min(1.4, cam.current.pitch + (e.clientY - d.y) * 0.006));
      d.x = e.clientX;
      d.y = e.clientY;
    };
    const up = () => {
      drag.current = null;
      delete el.dataset.dragging;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      cam.current.dist = Math.max(25, Math.min(220, cam.current.dist * Math.exp(e.deltaY * 0.0012)));
    };
    const key = (e: KeyboardEvent) => {
      const c = cam.current;
      const k: Record<string, () => void> = {
        ArrowLeft: () => (c.yaw += 0.1),
        ArrowRight: () => (c.yaw -= 0.1),
        ArrowUp: () => (c.pitch = Math.min(1.4, c.pitch + 0.08)),
        ArrowDown: () => (c.pitch = Math.max(-1.4, c.pitch - 0.08)),
        '+': () => (c.dist = Math.max(25, c.dist * 0.88)),
        '=': () => (c.dist = Math.max(25, c.dist * 0.88)),
        '-': () => (c.dist = Math.min(220, c.dist / 0.88)),
      };
      if (!k[e.key]) return;
      e.preventDefault();
      k[e.key]();
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('keydown', key);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('keydown', key);
    };
  }, [error]);

  if (error) return <ArtworkError message={error} />;

  const chaotic = rho > hopfRho({ sigma, rho, beta });
  const fmt = (v: number) => formatNumber(v, 1, lang);
  const fmt2 = (v: number) => formatNumber(v, 2, lang);
  const parse = (raw: string) => {
    const v = Number(raw.replace(/[\s\u2009\u00a0]/g, '').replace(',', '.'));
    return Number.isFinite(v) ? v : undefined;
  };

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" tabIndex={0} aria-label={t(L.aria)} />

      <RoomSlot slot="rule">
        <span>σ = </span>
        <LiveNumber value={sigma} min={1} max={30} onChange={setSigma} format={fmt} valueText={fmt} parse={parse} label={t(L.sigmaLabel)} step={(v, dir, big) => v + dir * (big ? 2 : 0.2)} />
        <span>, ρ = </span>
        <LiveNumber
          value={rho}
          min={0.5}
          max={60}
          onChange={setRho}
          format={fmt}
          valueText={fmt}
          parse={parse}
          label={t(L.rhoLabel)}
          ticks={[{ value: 24.74, size: 3 }]}
          step={(v, dir, big) => v + dir * (big ? 2 : 0.2)}
        />
        <span>, β = </span>
        <LiveNumber value={beta} min={0.5} max={6} onChange={setBeta} format={fmt2} valueText={fmt2} parse={parse} label={t(L.betaLabel)} step={(v, dir, big) => v + dir * (big ? 0.5 : 0.05)} />
      </RoomSlot>

      <RoomSlot slot="hint">
        {mode === 'butterfly' ? `${t(L.gapLabel)}: ${formatGap(gap, lang)}` : t(chaotic ? L.chaoticHint : L.calmHint)}
      </RoomSlot>

      <div className="console" role="toolbar" aria-label={t(L.motion)}>
        <button type="button" className="hbtn hbtn--primary" aria-pressed={mode === 'butterfly'} onClick={() => setMode(mode === 'butterfly' ? 'cloud' : 'butterfly')}>
          {t(L.butterflies)}
        </button>
        <button type="button" className="hbtn" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
          {t(paused ? L.resume : L.pause)}
        </button>
        <button type="button" className="hbtn" onClick={restart}>
          {t(L.restart)}
        </button>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(S.aboutBtn)}
        </button>
      </div>

      <RoomSlot slot="understand">
        <div className="panel__status">
          {mode === 'butterfly' ? (
            <div>
              {t(L.gapLabel)}: <strong>{formatGap(gap, lang)}</strong>
            </div>
          ) : null}
          <div>{t(chaotic ? L.chaoticHint : L.calmHint)}</div>
        </div>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.rule)}>
          <Toggle label={t(L.fixed)} checked={showFixed} onChange={setShowFixed} />
          <Slider label="σ (sigma)" value={sigma} min={1} max={30} step={0.1} onChange={setSigma} format={fmt2} />
          <Slider label="ρ (rho)" value={rho} min={0.5} max={60} step={0.1} onChange={setRho} format={fmt2} hint={t(L.rhoHint)} />
          <Slider label="β (beta)" value={beta} min={0.5} max={6} step={0.05} onChange={setBeta} format={fmt2} />
          <div className="actions">
            <ActionButton
              onClick={() => {
                setSigma(CLASSIC.sigma);
                setRho(CLASSIC.rho);
                setBeta(CLASSIC.beta);
              }}
            >
              {t(L.classic)}
            </ActionButton>
          </div>
        </Group>
        <Group title={t(L.motion)}>
          <Slider label={t(L.speed)} value={speed} min={1} max={8} step={1} onChange={setSpeed} />
          <Toggle label={t(L.spin)} checked={spin} onChange={setSpin} />
        </Group>
      </RoomSlot>
    </div>
  );
}
