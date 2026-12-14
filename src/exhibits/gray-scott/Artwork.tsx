import { WorkAction } from '../../ui/WorkAction';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RoomSlot } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { useFrameLoop } from '../../hooks/useFrameLoop';
import { numberCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Localized } from '../../i18n/lang';
import { ActionButton, ArtworkError, Group, Slider } from '../../ui/controls';
import { DockTabs } from '../../ui/DockTabs';
import { LiveNumber } from '../../ui/LiveNumber';
import type { ArtworkProps } from '../types';
import { FKMap } from './FKMap';
import { F_RANGE, K_RANGE, presets } from './math';
import { GrayScottSim } from './simulation';

const LONG_SIDE = 960;
const WARMUP_STEPS = 520;
const fCodec = numberCodec(F_RANGE[0], F_RANGE[1], 4);
const kCodec = numberCodec(K_RANGE[0], K_RANGE[1], 4);

const L: Record<string, Localized> = {
  aria: {
    ru: 'Реакция и диффузия: узоры по правилу Грея — Скотта. Рисуйте мышью или пальцем, чтобы добавить вещество.',
    en: 'Reaction and diffusion: patterns from the Gray–Scott rule. Draw with mouse or finger to add substance.',
  },
  hint: {
    ru: 'Зажмите и ведите по полю — вы добавляете вещество. Нажмите «Следующий узор» или выберите точку карты F–k.',
    en: 'Press and drag across the field to add substance. Tap “Next pattern” or click any spot on the F–k map.',
  },
  fLabel: { ru: 'Подпитка F', en: 'Feed rate F' },
  kLabel: { ru: 'Распад k', en: 'Kill rate k' },
  nextPattern: { ru: 'Следующий узор →', en: 'Next pattern →' },
  tabPatterns: { ru: 'Узоры', en: 'Patterns' },
  tabBrush: { ru: 'Кисть', en: 'Brush' },
  pause: { ru: 'Пауза', en: 'Pause' },
  resume: { ru: 'Продолжить', en: 'Resume' },
  reseed: { ru: 'Новый посев', en: 'Reseed' },
  clear: { ru: 'Очистить', en: 'Clear' },
  mapTitle: { ru: 'Карта узоров (F, k)', en: 'Pattern map (F, k)' },
  presetsTitle: { ru: 'Готовые узоры', en: 'Presets' },
  mapDragHint: {
    ru: 'Клик по точке на кривой автоматически делает новый посев — узор вырастает заново.',
    en: 'Clicking a point on the curve automatically reseeds so the new pattern grows cleanly.',
  },
  brushTime: { ru: 'Кисть и время', en: 'Brush and time' },
  brushSize: { ru: 'Размер кисти', en: 'Brush size' },
  speed: { ru: 'Скорость', en: 'Speed' },
  stepsPerFrame: { ru: '{n} шагов за кадр', en: '{n} steps per frame' },
  reliefNote: {
    ru: 'Высота рельефа показывает концентрацию v только для наглядности; сама реакция идёт на плоскости.',
    en: 'Relief height shows concentration v for display only; the reaction itself runs on a flat plane.',
  },
};

export default function GrayScottArtwork({ reducedMotion }: ArtworkProps) {
  const lang = useLang();
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sim = useRef<GrayScottSim | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [F, setF] = useUrlState('F', 0.029, fCodec);
  const [k, setK] = useUrlState('k', 0.057, kCodec);
  const [speed, setSpeed] = useState(12);
  const [radius, setRadius] = useState(9);
  const [paused, setPaused] = useState(reducedMotion);
  const [dockTab, setDockTab] = useState<'patterns' | 'brush'>('patterns');
  const live = useRef({ F, k, speed, radius, paused });
  const pointer = useRef<{ x: number; y: number; px: number; py: number; down: boolean } | null>(null);

  useEffect(() => {
    live.current = { F, k, speed, radius, paused };
  }, [F, k, speed, radius, paused]);

  /** Reseed and run a brief warmup so switching presets/map points never hits the absorbing black state. */
  const reseedPattern = useCallback((nf: number, nk: number) => {
    const s = sim.current;
    if (!s) return;
    setPaused(false);
    s.reset();
    const steps = reducedMotion ? 900 : WARMUP_STEPS;
    for (let i = 0; i < steps; i++) {
      s.step({ F: nf, k: nk, atlas: false, dt: 1 });
    }
    s.show();
  }, [reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const w = aspect >= 1 ? LONG_SIDE : Math.round(LONG_SIDE * aspect);
    const h = aspect >= 1 ? Math.round(LONG_SIDE / aspect) : LONG_SIDE;
    try {
      const s = new GrayScottSim(canvas, w, h);
      sim.current = s;
      const warm = reducedMotion ? 900 : WARMUP_STEPS;
      for (let i = 0; i < warm; i++) s.step({ F: live.current.F, k: live.current.k, atlas: false, dt: 1 });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    return () => {
      sim.current?.dispose();
      sim.current = null;
    };
  }, [reducedMotion]);

  const toCell = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current!;
    const s = sim.current!;
    const r = canvas.getBoundingClientRect();
    let u = (clientX - r.left) / r.width;
    let v = 1 - (clientY - r.top) / r.height;
    const ca = r.width / r.height;
    const sa = s.width / s.height;
    if (ca > sa) v = (v - 0.5) * (sa / ca) + 0.5;
    else u = (u - 0.5) * (ca / sa) + 0.5;
    return { x: u * s.width, y: v * s.height };
  };

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || error) return;
    const down = (e: globalThis.PointerEvent) => {
      if (!sim.current) return;
      el.setPointerCapture(e.pointerId);
      const c = toCell(e.clientX, e.clientY);
      pointer.current = { x: c.x, y: c.y, px: c.x, py: c.y, down: true };
    };
    const move = (e: globalThis.PointerEvent) => {
      if (!sim.current) return;
      const p = pointer.current;
      if (p?.down) {
        const c = toCell(e.clientX, e.clientY);
        p.x = c.x;
        p.y = c.y;
      }
    };
    const up = () => {
      if (pointer.current) pointer.current.down = false;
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
  }, [error]);

  useFrameLoop(canvasRef, () => {
    const s = sim.current;
    const canvas = canvasRef.current;
    if (!s || !canvas) return;
    fitCanvas(canvas, 1.5);
    const lv = live.current;
    const p = pointer.current;
    const stroke = p && (p.down || p.px !== p.x || p.py !== p.y) ? { x0: p.px, y0: p.py, x1: p.x, y1: p.y, radius: lv.radius } : undefined;
    if (p) {
      p.px = p.x;
      p.py = p.y;
    }
    const n = lv.paused ? 0 : Math.round(lv.speed);
    for (let i = 0; i < Math.max(n, stroke ? 1 : 0); i++) {
      s.step({ F: lv.F, k: lv.k, atlas: false, dt: lv.paused ? 0 : 1, stroke: i === 0 ? stroke : undefined });
    }
    s.show();
  });

  const presetIdx = presets.findIndex((p) => Math.abs(p.F - F) < 1e-4 && Math.abs(p.k - k) < 1e-4);
  const nextPreset = () => {
    const next = presets[(presetIdx + 1) % presets.length];
    setF(next.F);
    setK(next.k);
    reseedPattern(next.F, next.k);
  };

  const fmt4 = (v: number) => formatNumber(v, 4, lang);
  const parse = (raw: string) => {
    const v = Number(raw.replace(/[\s\u2009\u00a0]/g, '').replace(',', '.'));
    return Number.isFinite(v) ? v : undefined;
  };

  if (error) return <ArtworkError message={error} />;

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas art-canvas--paint" role="img" aria-label={t(L.aria)} />

      <RoomSlot slot="rule">
        <span>F = </span>
        <LiveNumber
          value={F}
          min={F_RANGE[0]}
          max={F_RANGE[1]}
          onChange={setF}
          format={fmt4}
          valueText={fmt4}
          parse={parse}
          label={t(L.fLabel)}
          step={(v, dir, big) => v + dir * (big ? 0.005 : 0.0005)}
        />
        <span>, k = </span>
        <LiveNumber
          value={k}
          min={K_RANGE[0]}
          max={K_RANGE[1]}
          onChange={setK}
          format={fmt4}
          valueText={fmt4}
          parse={parse}
          label={t(L.kLabel)}
          step={(v, dir, big) => v + dir * (big ? 0.002 : 0.0002)}
        />
      </RoomSlot>

      <RoomSlot slot="hint">{t(L.hint)}</RoomSlot>

      <RoomSlot slot="action">
      <div className="console" role="toolbar" aria-label={t(L.presetsTitle)}>
        <WorkAction onClick={nextPreset}>
          {t(L.nextPattern)}
        </WorkAction>
      </div>
      </RoomSlot>

      <RoomSlot slot="understand">
        <p className="panel__status">{t(L.reliefNote)}</p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <DockTabs
          value={dockTab}
          onChange={setDockTab}
          tabs={[
            { id: 'patterns', label: t(L.tabPatterns) },
            { id: 'brush', label: t(L.tabBrush) },
          ]}
        />
        {dockTab === 'patterns' ? (
          <Group title={t(L.mapTitle)}>
            <FKMap
              F={F}
              k={k}
              onChange={(nf, nk) => {
                setF(nf);
                setK(nk);
              }}
              onCommit={(nf, nk) => reseedPattern(nf, nk)}
            />
            <p className="dock-section__caption">{t(L.mapDragHint)}</p>
            <div className="stage-chip-row">
              {presets.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  className="stage-chip"
                  aria-pressed={presetIdx === idx}
                  onClick={() => {
                    setF(p.F);
                    setK(p.k);
                    reseedPattern(p.F, p.k);
                  }}
                >
                  {t(p.name)}
                </button>
              ))}
            </div>
            <div className="actions">
              <ActionButton onClick={() => reseedPattern(F, k)}>{t(L.reseed)}</ActionButton>
            </div>
          </Group>
        ) : (
          <Group title={t(L.brushTime)}>
            <div className="stage-chip-row">
              <button type="button" className="stage-chip" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
                {t(paused ? L.resume : L.pause)}
              </button>
              <button type="button" className="stage-chip" onClick={() => sim.current?.clear()}>
                {t(L.clear)}
              </button>
            </div>
            <Slider label={t(L.brushSize)} value={radius} min={3} max={40} step={1} onChange={setRadius} />
            <Slider
              label={t(L.speed)}
              value={speed}
              min={1}
              max={30}
              step={1}
              onChange={setSpeed}
              format={(v) => t(L.stepsPerFrame).replace('{n}', String(v))}
            />
          </Group>
        )}
      </RoomSlot>
    </div>
  );
}
