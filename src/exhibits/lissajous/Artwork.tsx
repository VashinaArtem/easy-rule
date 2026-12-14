import { WorkAction } from '../../ui/WorkAction';
import { useEffect, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { useFrameLoop } from '../../hooks/useFrameLoop';
import { numberCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Localized } from '../../i18n/lang';
import { themes } from '../../theme/halls';
import { Group, Slider, Toggle } from '../../ui/controls';
import { DockTabs } from '../../ui/DockTabs';
import { LiveNumber } from '../../ui/LiveNumber';
import { dbToGain, ToneEngine } from '../chladni/audio';
import type { ArtworkProps } from '../types';
import { lissajousPoint, presets, sampleArc } from './math';

const WALL = themes.harmony.wall;
const SURFACE = themes.harmony.surface;
const LINE = themes.harmony.line;
const BRASS = themes.harmony.materials.brass;
const MILK = themes.harmony.materials.milk;

const BASE_AUDIO_HZ = 146.83; // D3 — warm, pleasant base tone so 2:3 is D4:A4
const VISUAL_F0 = 0.5; // cycles per second at 1× speed
const PERSISTENCE = 0.6; // phosphor decay time constant (s), spec §5.14

const fCodec = numberCodec(1, 9, 2);
const phiCodec = numberCodec(0, 360, 0);

const L: Record<string, Localized> = {
  aria: {
    ru: 'Фигуры Лиссажу: два колебания под прямым углом с отношением частот {fx} к {fy}.',
    en: 'Lissajous figures: two oscillations at right angles with frequency ratio {fx} to {fy}.',
  },
  pureHint: {
    ru: 'Чистое отношение — фигура замирает. Сдвиньте частоту на сотую, чтобы она поплыла.',
    en: 'Pure ratio — the pattern holds still. Nudge a frequency by a hundredth to watch it turn.',
  },
  turnHint: {
    ru: 'На волос от чистого отношения — фаза плывёт, и фигура медленно вращается.',
    en: 'A hair off a pure ratio — phase drifts and the figure slowly turns.',
  },
  fxLabel: { ru: 'Частота по X', en: 'X frequency' },
  fyLabel: { ru: 'Частота по Y', en: 'Y frequency' },
  phiLabel: { ru: 'Сдвиг фазы φ', en: 'Phase shift φ' },
  soundOn: { ru: 'Включить звук', en: 'Turn on sound' },
  soundOff: { ru: 'Без звука', en: 'Mute' },
  autoStart: { ru: '▶ Листать интервалы', en: '▶ Cycle intervals' },
  autoStop: { ru: 'Стоп', en: 'Stop' },
  presets: { ru: 'Интервалы', en: 'Intervals' },
  pause: { ru: 'Пауза', en: 'Pause' },
  resume: { ru: 'Продолжить', en: 'Resume' },
  oscTitle: { ru: 'Осциллограф', en: 'Oscilloscope' },
  detune: { ru: 'Расстройка Y', en: 'Y detune' },
  detuneHint: { ru: 'Малое отклонение от целого отношения заставляет фигуру вращаться.', en: 'A tiny offset from an integer ratio sets the figure spinning.' },
  speed: { ru: 'Скорость луча', en: 'Beam speed' },
  volume: { ru: 'Громкость', en: 'Volume' },
  showGrid: { ru: 'Сетка и маркеры осей', en: 'Grid and axis markers' },
  slowdown: {
    ru: 'Звук: {f1} и {f2} Гц. Движение луча замедлено в {k} раз относительно звука.',
    en: 'Sound: {f1} and {f2} Hz. Beam motion is slowed {k}× relative to the audio.',
  },
};

interface TrailPt {
  t: number;
  x: number;
  y: number;
}

export default function LissajousArtwork({ reducedMotion }: ArtworkProps) {
  const lang = useLang();
  const t = useT();
  const room = useRoom();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ToneEngine | null>(null);
  const [fx, setFx] = useUrlState('fx', 2, fCodec);
  const [fy, setFy] = useUrlState('fy', 3, fCodec);
  const [phiDeg, setPhiDeg] = useUrlState('phi', 45, phiCodec);
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(reducedMotion);
  const [sound, setSound] = useState(false);
  const [volumeDb, setVolumeDb] = useState(-24);
  const [showGrid, setShowGrid] = useState(true);
  const [autoCycle, setAutoCycle] = useState(false);
  const [dockTab, setDockTab] = useState<'intervals' | 'scope'>('intervals');

  const live = useRef({ fx, fy, phiDeg, speed, paused, showGrid, sheet: room.sheet, reducedMotion });
  const sim = useRef({ time: 0, trail: [] as TrailPt[] });

  useEffect(() => {
    live.current = { fx, fy, phiDeg, speed, paused, showGrid, sheet: room.sheet, reducedMotion };
  }, [fx, fy, phiDeg, speed, paused, showGrid, room.sheet, reducedMotion]);

  useEffect(() => {
    if (!autoCycle) return;
    setPaused(false);
    let idx = Math.max(
      0,
      presets.findIndex((p) => Math.abs(p.fx - live.current.fx) < 0.05 && Math.abs(p.fy - live.current.fy) < 0.05),
    );
    const apply = (i: number) => {
      const p = presets[i % presets.length];
      setFx(p.fx);
      setFy(p.fy);
      setPhiDeg(p.phiDeg);
    };
    apply(idx + 1);
    const timer = window.setInterval(() => {
      idx = (idx + 1) % presets.length;
      apply(idx);
    }, 1100);
    return () => window.clearInterval(timer);
  }, [autoCycle, setFx, setFy, setPhiDeg]);

  // Pre-seed a full phosphor trace on first load or parameter change when paused.
  useEffect(() => {
    const phi = (phiDeg * Math.PI) / 180;
    const span = PERSISTENCE * 3.8;
    sim.current.time = span;
    sim.current.trail = sampleArc(0, span, fx * VISUAL_F0, fy * VISUAL_F0, phi, 1, 1, 0.02);
  }, [fx, fy, phiDeg]);

  // Sound engine synced with frequency ratio.
  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    if (sound && !paused) {
      e.update(
        [
          { f: BASE_AUDIO_HZ * fx, level: 0.5 },
          { f: BASE_AUDIO_HZ * fy, level: 0.5 },
        ],
        dbToGain(volumeDb),
      );
    } else {
      e.silence();
    }
  }, [sound, paused, fx, fy, volumeDb]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden && engine.current) {
        engine.current.silence();
        setSound(false);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      engine.current?.dispose();
      engine.current = null;
    };
  }, []);

  // Horizontal drag across the oscilloscope smoothly scrubs phase φ
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    let id: number | null = null;
    let x0 = 0;
    let phi0 = 45;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      id = e.pointerId;
      x0 = e.clientX;
      phi0 = live.current.phiDeg;
    };
    const move = (e: PointerEvent) => {
      if (id !== e.pointerId) return;
      const dx = e.clientX - x0;
      const next = ((phi0 + (dx / Math.max(220, el.clientWidth)) * 360) % 360 + 360) % 360;
      setPhiDeg(Math.round(next));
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
  }, [setPhiDeg]);

  const toggleSound = () => {
    if (sound) {
      setSound(false);
      return;
    }
    if (!engine.current) engine.current = new ToneEngine();
    void engine.current.start(
      [
        { f: BASE_AUDIO_HZ * fx, level: 0.5 },
        { f: BASE_AUDIO_HZ * fy, level: 0.5 },
      ],
      dbToGain(volumeDb),
    );
    setPaused(false);
    setSound(true);
  };

  useFrameLoop(canvasRef, (dt) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    fitCanvas(canvas, 2);
    const lv = live.current;
    const phi = (lv.phiDeg * Math.PI) / 180;
    const f1 = lv.fx * VISUAL_F0;
    const f2 = lv.fy * VISUAL_F0;

    if (!lv.paused) {
      const step = Math.min(dt, 0.05) * lv.speed;
      const t0 = sim.current.time;
      const t1 = t0 + step;
      sim.current.time = t1;
      const added = sampleArc(t0, t1, f1, f2, phi, 1, 1, 0.022);
      const tr = sim.current.trail;
      for (const p of added) tr.push(p);
      const cutoff = t1 - PERSISTENCE * 4.5;
      let drop = 0;
      while (drop < tr.length && tr[drop].t < cutoff) drop++;
      if (drop > 0) tr.splice(0, drop);
    }

    draw(canvas, sim.current.trail, sim.current.time, f1, f2, phi, lv.showGrid, lv.sheet !== null);
  });

  const isPure = Math.abs(fx - Math.round(fx)) < 1e-3 && Math.abs(fy - Math.round(fy)) < 1e-3;
  const fmtF = (v: number) => (Math.abs(v - Math.round(v)) < 1e-3 ? String(Math.round(v)) : formatNumber(v, 2, lang));
  const parse = (raw: string) => {
    const v = Number(raw.replace(/[\s\u2009\u00a0]/g, '').replace(',', '.'));
    return Number.isFinite(v) ? v : undefined;
  };
  const baseY = Math.round(fy);
  const detune = fy - baseY;
  const slowdown = Math.round(BASE_AUDIO_HZ / (VISUAL_F0 * speed));
  const activePreset = presets.find((p) => Math.abs(p.fx - fx) < 1e-3 && Math.abs(p.fy - fy) < 1e-3 && Math.abs(p.phiDeg - phiDeg) < 1)?.id ?? null;

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" role="img" style={{ cursor: 'ew-resize' }} aria-label={t(L.aria).replace('{fx}', fmtF(fx)).replace('{fy}', fmtF(fy))} />

      <RoomSlot slot="rule">
        <span>fₓ : fᵧ = </span>
        <LiveNumber value={fx} min={1} max={9} onChange={setFx} format={fmtF} valueText={fmtF} parse={parse} label={t(L.fxLabel)} step={(v, dir, big) => v + dir * (big ? 1 : 0.05)} />
        <span> : </span>
        <LiveNumber value={fy} min={1} max={9} onChange={setFy} format={fmtF} valueText={fmtF} parse={parse} label={t(L.fyLabel)} step={(v, dir, big) => v + dir * (big ? 1 : 0.02)} />
        <span>, φ = </span>
        <LiveNumber
          value={phiDeg}
          min={0}
          max={360}
          onChange={(v) => setPhiDeg(Math.round(v))}
          format={(v) => `${Math.round(v)}°`}
          valueText={(v) => `${Math.round(v)}°`}
          label={t(L.phiLabel)}
          step={(v, dir, big) => (v + dir * (big ? 15 : 5) + 360) % 360}
        />
      </RoomSlot>

      <RoomSlot slot="hint">{t(isPure ? L.pureHint : L.turnHint)}</RoomSlot>

      <RoomSlot slot="action">
      <div className="console" role="toolbar" aria-label={t(L.presets)}>
        <WorkAction aria-pressed={autoCycle} onClick={() => setAutoCycle((a) => !a)}>
          {t(autoCycle ? L.autoStop : L.autoStart)}
        </WorkAction>
      </div>
      </RoomSlot>

      <RoomSlot slot="understand">
        <p className="panel__status">
          {t(L.slowdown)
            .replace('{f1}', String(Math.round(BASE_AUDIO_HZ * fx)))
            .replace('{f2}', String(Math.round(BASE_AUDIO_HZ * fy)))
            .replace('{k}', String(slowdown))}
        </p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <DockTabs
          value={dockTab}
          onChange={setDockTab}
          tabs={[
            { id: 'intervals', label: t(L.presets) },
            { id: 'scope', label: t(L.oscTitle) },
          ]}
        />
        {dockTab === 'intervals' ? (
          <Group title={t(L.presets)}>
            <div className="stage-chip-row">
              <button type="button" className="stage-chip" aria-pressed={sound} onClick={toggleSound}>
                {t(sound ? L.soundOff : L.soundOn)}
              </button>
            </div>
            <div className="mode-list" role="group" aria-label={t(L.presets)}>
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="mode-card"
                  aria-pressed={activePreset === p.id}
                  onClick={() => {
                    setAutoCycle(false);
                    setFx(p.fx);
                    setFy(p.fy);
                    setPhiDeg(p.phiDeg);
                  }}
                >
                  <span className="mode-card__title">{t(p.name)}</span>
                  <span className="mode-card__note">{t(p.note)}</span>
                </button>
              ))}
            </div>
          </Group>
        ) : (
          <Group title={t(L.oscTitle)}>
            <div className="stage-chip-row">
              <button type="button" className="stage-chip" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
                {t(paused ? L.resume : L.pause)}
              </button>
              <button type="button" className="stage-chip" aria-pressed={sound} onClick={toggleSound}>
                {t(sound ? L.soundOff : L.soundOn)}
              </button>
            </div>
            <Toggle label={t(L.showGrid)} checked={showGrid} onChange={setShowGrid} />
            <Slider
              label={t(L.detune)}
              value={Math.max(-0.08, Math.min(0.08, detune))}
              min={-0.08}
              max={0.08}
              step={0.005}
              onChange={(d) => {
                setAutoCycle(false);
                setFy(Math.max(1, Math.min(9, baseY + d)));
              }}
              format={(v) => `${v >= 0 ? '+' : '−'}${formatNumber(Math.abs(v), 3, lang)}`}
              hint={t(L.detuneHint)}
            />
            <Slider label={t(L.speed)} value={speed} min={0.25} max={2.5} step={0.05} onChange={setSpeed} format={(v) => `×${formatNumber(v, 2, lang)}`} />
            <Slider label={t(L.volume)} value={volumeDb} min={-42} max={-12} step={1} onChange={setVolumeDb} format={(v) => `${v} dB`} />
          </Group>
        )}
      </RoomSlot>
    </div>
  );
}

function draw(
  canvas: HTMLCanvasElement,
  trail: TrailPt[],
  now: number,
  f1: number,
  f2: number,
  phi: number,
  showGrid: boolean,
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
  const side = Math.min(z.w, z.h) * 0.88;
  const cx = z.x + z.w * 0.5;
  const cy = z.y + z.h * 0.5;
  const half = side * 0.5;
  const R = half * 0.84;
  const X = (x: number) => cx + x * R;
  const Y = (y: number) => cy - y * R;

  if (showGrid) {
    // Oscilloscope graticule in raised indigo.
    ctx.fillStyle = SURFACE;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(cx - half, cy - half, side, side);
    ctx.globalAlpha = 1;

    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - half + 0.5, cy - half + 0.5, side - 1, side - 1);

    ctx.beginPath();
    for (let i = 1; i < 8; i++) {
      const gx = cx - half + (side * i) / 8;
      const gy = cy - half + (side * i) / 8;
      ctx.moveTo(gx, cy - half);
      ctx.lineTo(gx, cy + half);
      ctx.moveTo(cx - half, gy);
      ctx.lineTo(cx + half, gy);
    }
    ctx.strokeStyle = 'rgba(43, 53, 118, 0.55)';
    ctx.stroke();

    // Central axes slightly brighter.
    ctx.beginPath();
    ctx.moveTo(cx, cy - half);
    ctx.lineTo(cx, cy + half);
    ctx.moveTo(cx - half, cy);
    ctx.lineTo(cx + half, cy);
    ctx.strokeStyle = 'rgba(154, 160, 190, 0.25)';
    ctx.stroke();
  }

  // Phosphor trail with exponential decay (0.6 s time constant) + soft bloom pass.
  const chunks = 42;
  const per = Math.max(1, Math.ceil(trail.length / chunks));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    const bloom = pass === 0;
    for (let c = 0; c < chunks; c++) {
      const from = Math.max(0, c * per - 1);
      const to = Math.min(trail.length, (c + 1) * per);
      if (to - from < 2) continue;
      const midT = trail[(from + to) >> 1].t;
      const alpha = Math.exp(-Math.max(0, now - midT) / PERSISTENCE);
      if (alpha < 0.015) continue;
      ctx.beginPath();
      for (let i = from; i < to; i++) (i === from ? ctx.moveTo : ctx.lineTo).call(ctx, X(trail[i].x), Y(trail[i].y));
      ctx.strokeStyle = bloom
        ? `rgba(240, 236, 227, ${(alpha * 0.16).toFixed(3)})`
        : `rgba(240, 236, 227, ${(alpha * 0.95).toFixed(3)})`;
      ctx.lineWidth = bloom ? 7 : 1.9;
      ctx.stroke();
    }
  }

  // Current beam spot and brass axis markers.
  const [bx, by] = lissajousPoint(now, f1, f2, phi);
  const px = X(bx);
  const py = Y(by);

  if (showGrid) {
    // Brass hairlines from the two generating markers on the bottom and left edges.
    ctx.strokeStyle = 'rgba(201, 163, 94, 0.32)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(px, cy + half);
    ctx.lineTo(px, py);
    ctx.moveTo(cx - half, py);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = BRASS;
    ctx.beginPath();
    ctx.arc(px, cy + half, 4, 0, Math.PI * 2);
    ctx.arc(cx - half, py, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Phosphor head glow.
  const grad = ctx.createRadialGradient(px, py, 0, px, py, 14);
  grad.addColorStop(0, 'rgba(240, 236, 227, 0.95)');
  grad.addColorStop(0.35, 'rgba(240, 236, 227, 0.35)');
  grad.addColorStop(1, 'rgba(240, 236, 227, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(px, py, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = MILK;
  ctx.beginPath();
  ctx.arc(px, py, 2.8, 0, Math.PI * 2);
  ctx.fill();
}
