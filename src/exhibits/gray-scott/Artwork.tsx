import { useCallback, useEffect, useRef, useState } from 'react';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { useFrameLoop } from '../../hooks/useFrameLoop';
import { boolCodec, numberCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Localized } from '../../i18n/lang';
import { S } from '../../i18n/strings';
import { ActionButton, ArtworkError, Group, Slider } from '../../ui/controls';
import { LiveNumber } from '../../ui/LiveNumber';
import { StageWidget } from '../../ui/StageWidget';
import type { ArtworkProps } from '../types';
import { FKMap } from './FKMap';
import { F_RANGE, K_RANGE, presets } from './math';
import { GrayScottSim } from './simulation';

const LONG_SIDE = 960;
const WARMUP_STEPS = 260;
const fCodec = numberCodec(F_RANGE[0], F_RANGE[1], 4);
const kCodec = numberCodec(K_RANGE[0], K_RANGE[1], 4);

const L: Record<string, Localized> = {
  aria: {
    ru: 'Реакция и диффузия: узоры по правилу Грея — Скотта. Рисуйте мышью или пальцем, чтобы добавить вещество.',
    en: 'Reaction and diffusion: patterns from the Gray–Scott rule. Draw with mouse or finger to add substance.',
  },
  hint: {
    ru: 'Зажмите и ведите по полю — вы добавляете вещество. Нажмите на точку карты F–k для нового узора.',
    en: 'Press and drag across the field to add substance. Click any dot on the F–k map for a fresh pattern.',
  },
  atlasHint: {
    ru: 'Все узоры сразу: нажмите на любой понравившийся участок, чтобы вырастить его во весь экран.',
    en: 'All patterns at once: tap any region you like to grow it full screen.',
  },
  atlasAxisX: { ru: '← меньше подпитки F · больше подпитки F →', en: '← lower feed F · higher feed F →' },
  atlasAxisY: { ru: 'распад k ↑', en: 'kill rate k ↑' },
  underCursor: { ru: 'Точка карты', en: 'Map point' },
  fLabel: { ru: 'Подпитка F', en: 'Feed rate F' },
  kLabel: { ru: 'Распад k', en: 'Kill rate k' },
  patterns: { ru: 'Готовые узоры', en: 'Presets' },
  atlas: { ru: 'Все узоры', en: 'All patterns' },
  pause: { ru: 'Пауза', en: 'Pause' },
  resume: { ru: 'Продолжить', en: 'Resume' },
  reseed: { ru: 'Новый посев', en: 'Reseed' },
  clear: { ru: 'Очистить', en: 'Clear' },
  mapTitle: { ru: 'Карта узоров (F, k)', en: 'Pattern map (F, k)' },
  mapDragHint: {
    ru: 'Клик по точке на кривой автоматически делает новый посев — узор вырастает заново без чёрного экрана.',
    en: 'Clicking a spot on the curve automatically reseeds so the new pattern grows cleanly.',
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
  const room = useRoom();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sim = useRef<GrayScottSim | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [F, setF] = useUrlState('F', 0.029, fCodec);
  const [k, setK] = useUrlState('k', 0.057, kCodec);
  const [atlas, setAtlas] = useUrlState('atlas', false, boolCodec);
  const [speed, setSpeed] = useState(12);
  const [radius, setRadius] = useState(9);
  const [paused, setPaused] = useState(reducedMotion);
  const [probe, setProbe] = useState<{ F: number; k: number } | null>(null);
  const [menu, setMenu] = useState(false);
  const live = useRef({ F, k, atlas, speed, radius, paused });
  const pointer = useRef<{ x: number; y: number; px: number; py: number; down: boolean } | null>(null);
  const lastProbe = useRef(0);

  useEffect(() => {
    live.current = { F, k, atlas, speed, radius, paused };
  }, [F, k, atlas, speed, radius, paused]);

  /** Reseed and run a brief warmup so switching presets/map points never hits the absorbing black state. */
  const reseedPattern = useCallback((nf: number, nk: number, nextAtlas = false) => {
    const s = sim.current;
    if (!s) return;
    s.reset();
    const steps = reducedMotion ? 900 : WARMUP_STEPS;
    for (let i = 0; i < steps; i++) {
      s.step({ F: nf, k: nk, atlas: nextAtlas, dt: 1 });
    }
    s.show();
  }, [reducedMotion]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as HTMLElement)?.closest('.menu')) setMenu(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [menu]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const w = aspect >= 1 ? LONG_SIDE : Math.round(LONG_SIDE * aspect);
    const h = aspect >= 1 ? Math.round(LONG_SIDE / aspect) : LONG_SIDE;
    try {
      const s = new GrayScottSim(canvas, w, h);
      sim.current = s;
      // Fast warmup so an organic coral relief is already growing on first paint.
      const warm = reducedMotion ? 900 : WARMUP_STEPS;
      for (let i = 0; i < warm; i++) s.step({ F: live.current.F, k: live.current.k, atlas: live.current.atlas, dt: 1 });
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
    return { x: u * s.width, y: v * s.height, u, v };
  };

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || error) return;
    let downClient: { x: number; y: number } | null = null;
    const down = (e: globalThis.PointerEvent) => {
      if (!sim.current) return;
      el.setPointerCapture(e.pointerId);
      downClient = { x: e.clientX, y: e.clientY };
      const c = toCell(e.clientX, e.clientY);
      pointer.current = { x: c.x, y: c.y, px: c.x, py: c.y, down: true };
    };
    const move = (e: globalThis.PointerEvent) => {
      if (!sim.current) return;
      const c = toCell(e.clientX, e.clientY);
      const p = pointer.current;
      if (p?.down) {
        p.x = c.x;
        p.y = c.y;
      }
      if (live.current.atlas) {
        const now = performance.now();
        if (now - lastProbe.current > 90) {
          lastProbe.current = now;
          const cu = Math.min(1, Math.max(0, c.u));
          const cv = Math.min(1, Math.max(0, c.v));
          setProbe({ F: F_RANGE[0] + cu * (F_RANGE[1] - F_RANGE[0]), k: K_RANGE[0] + cv * (K_RANGE[1] - K_RANGE[0]) });
        }
      }
    };
    const up = (e: globalThis.PointerEvent) => {
      if (pointer.current) pointer.current.down = false;
      // In Atlas mode, a short tap picks that (F, k) point and reseeds cleanly into full screen.
      if (live.current.atlas && downClient && sim.current && Math.hypot(e.clientX - downClient.x, e.clientY - downClient.y) < 10) {
        const c = toCell(e.clientX, e.clientY);
        const cu = Math.min(1, Math.max(0, c.u));
        const cv = Math.min(1, Math.max(0, c.v));
        const nf = F_RANGE[0] + cu * (F_RANGE[1] - F_RANGE[0]);
        const nk = K_RANGE[0] + cv * (K_RANGE[1] - K_RANGE[0]);
        setAtlas(false);
        setF(nf);
        setK(nk);
        reseedPattern(nf, nk, false);
      }
      downClient = null;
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
  }, [error, reseedPattern, setAtlas, setF, setK]);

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
      s.step({ F: lv.F, k: lv.k, atlas: lv.atlas, dt: lv.paused ? 0 : 1, stroke: i === 0 ? stroke : undefined });
    }
    s.show();
  });

  const preset = presets.find((p) => Math.abs(p.F - F) < 1e-4 && Math.abs(p.k - k) < 1e-4)?.id ?? null;
  const fmt4 = (v: number) => formatNumber(v, 4, lang);
  const parse = (raw: string) => {
    const v = Number(raw.replace(/[\s\u2009\u00a0]/g, '').replace(',', '.'));
    return Number.isFinite(v) ? v : undefined;
  };

  if (error) return <ArtworkError message={error} />;

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas art-canvas--paint" role="img" aria-label={t(L.aria)} />
      {atlas ? (
        <div className="atlas-overlay" aria-hidden="true">
          <span className="atlas-axis atlas-axis--x">{t(L.atlasAxisX)}</span>
          <span className="atlas-axis atlas-axis--y">{t(L.atlasAxisY)}</span>
        </div>
      ) : null}

      <RoomSlot slot="rule">
        <span>F = </span>
        <LiveNumber
          value={F}
          min={F_RANGE[0]}
          max={F_RANGE[1]}
          onChange={(nf) => {
            setAtlas(false);
            setF(nf);
          }}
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
          onChange={(nk) => {
            setAtlas(false);
            setK(nk);
          }}
          format={fmt4}
          valueText={fmt4}
          parse={parse}
          label={t(L.kLabel)}
          step={(v, dir, big) => v + dir * (big ? 0.002 : 0.0002)}
        />
      </RoomSlot>

      <RoomSlot slot="hint">
        {atlas ? (probe ? `${t(L.underCursor)}: F = ${fmt4(probe.F)}, k = ${fmt4(probe.k)}` : t(L.atlasHint)) : t(L.hint)}
      </RoomSlot>

      <div className="console" role="toolbar" aria-label={t(L.patterns)}>
        <div className="menu">
          <button type="button" className="hbtn" aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu((m) => !m)}>
            {t(L.patterns)}
          </button>
          {menu ? (
            <div className="menu__list" role="menu">
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="menuitem"
                  aria-current={!atlas && preset === p.id ? true : undefined}
                  onClick={() => {
                    setAtlas(false);
                    setF(p.F);
                    setK(p.k);
                    reseedPattern(p.F, p.k, false);
                    setMenu(false);
                  }}
                >
                  {t(p.name)}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className="hbtn hbtn--primary"
          aria-pressed={atlas}
          onClick={() => {
            const next = !atlas;
            setAtlas(next);
            reseedPattern(F, k, next);
          }}
        >
          {t(L.atlas)}
        </button>
        <button type="button" className="hbtn" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
          {t(paused ? L.resume : L.pause)}
        </button>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(S.aboutBtn)}
        </button>
      </div>

      {!atlas ? (
        <StageWidget title={t(L.mapTitle)} caption={t(L.mapDragHint)}>
          <FKMap
            F={F}
            k={k}
            onChange={(nf, nk) => {
              setAtlas(false);
              setF(nf);
              setK(nk);
            }}
            onCommit={(nf, nk) => {
              setAtlas(false);
              reseedPattern(nf, nk, false);
            }}
          />
          <button type="button" className="stage-chip" onClick={() => reseedPattern(F, k, false)}>
            {t(L.reseed)}
          </button>
        </StageWidget>
      ) : null}

      <RoomSlot slot="understand">
        <p className="panel__status">{t(L.reliefNote)}</p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.brushTime)}>
          <Slider label={t(L.brushSize)} value={radius} min={3} max={40} step={1} onChange={setRadius} />
          <Slider label={t(L.speed)} value={speed} min={1} max={30} step={1} onChange={setSpeed} format={(v) => t(L.stepsPerFrame).replace('{n}', String(v))} />
          <div className="actions">
            <ActionButton onClick={() => sim.current?.clear()}>{t(L.clear)}</ActionButton>
          </div>
        </Group>
      </RoomSlot>
    </div>
  );
}
