import { useEffect, useMemo, useRef, useState } from 'react';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import type { PlaneView } from '../../gl/view';
import { useFrameLoop } from '../../hooks/useFrameLoop';
import { usePanZoom } from '../../hooks/usePanZoom';
import { enumCodec, numberCodec, useUrlState, type Codec } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Localized } from '../../i18n/lang';
import { S } from '../../i18n/strings';
import { ActionButton, ArtworkError, Choice, Group, Slider } from '../../ui/controls';
import { LiveNumber } from '../../ui/LiveNumber';
import { StageWidget } from '../../ui/StageWidget';
import type { ArtworkProps } from '../types';
import { autoIterations, mandelbrot } from '../escape-time/math';
import { formatComplex, formatZoom } from '../escape-time/format';
import { MiniFractal } from '../escape-time/MiniFractal';
import { getPalette, hallPalettes, paletteIds } from '../escape-time/palettes';
import { EscapeTimeRenderer, FLOAT_LIMIT } from '../escape-time/renderer';
import { cardioid, juliaPresets } from './presets';

const HOME: PlaneView = { cx: 0, cy: 0, scale: 1.45 };
const MAP: PlaneView = { cx: -0.6, cy: 0, scale: 1.25 };

const complexCodec: Codec<[number, number]> = {
  parse: (raw) => {
    const [a, b] = raw.split(',').map(Number);
    return Number.isFinite(a) && Number.isFinite(b) && Math.hypot(a, b) < 3 ? [a, b] : undefined;
  },
  format: ([a, b]) => `${a.toFixed(6)},${b.toFixed(6)}`,
};
const paletteCodec = enumCodec(paletteIds);
const detailCodec = numberCodec(0.5, 4, 2);
const DEFAULT_C: [number, number] = [-0.316, 0.631];

const L: Record<string, Localized> = {
  aria: {
    ru: 'Множество Жюлиа для c = {c}. Стрелки сдвигают вид, плюс и минус меняют масштаб.',
    en: 'Julia set for c = {c}. Arrow keys pan; plus and minus change zoom.',
  },
  reLabel: { ru: 'Действительная часть c', en: 'Real part of c' },
  imLabel: { ru: 'Мнимая часть c', en: 'Imaginary part of c' },
  connectedHint: {
    ru: 'c внутри множества Мандельброта — узор связный. Двигайте точку на карте.',
    en: 'c is inside the Mandelbrot set — connected pattern. Drag the dot on the map.',
  },
  dustHint: {
    ru: 'c снаружи множества Мандельброта — узор рассыпался в пыль. Подвиньте точку к границе.',
    en: 'c is outside the Mandelbrot set — dust pattern. Drag the dot toward the boundary.',
  },
  connectedShort: { ru: 'Внутри · узор цельный', en: 'Inside · connected' },
  dustShort: { ru: 'Снаружи · пыль', en: 'Outside · dust' },
  walk: { ru: 'Авто-прогулка', en: 'Auto-walk' },
  walkAnim: { ru: 'Авто-прогулка (анимация)', en: 'Auto-walk (animation)' },
  patterns: { ru: 'Узоры', en: 'Patterns' },
  mapTitle: { ru: 'Карта Мандельброта (c)', en: 'Mandelbrot map (c)' },
  mapChip: { ru: 'Карта c', en: 'Map c' },
  mapAria: {
    ru: 'Карта множества Мандельброта: выберите c. Стрелки сдвигают точку.',
    en: 'Mandelbrot set map: pick c. Arrow keys move the point.',
  },
  color: { ru: 'Цвет', en: 'Color' },
  palette: { ru: 'Палитра', en: 'Palette' },
  detail: { ru: 'Детализация', en: 'Detail' },
  zoom: { ru: 'Увеличение', en: 'Zoom' },
  resetView: { ru: 'Сбросить масштаб', en: 'Reset zoom' },
};

export default function JuliaArtwork({ reducedMotion }: ArtworkProps) {
  const lang = useLang();
  const t = useT();
  const room = useRoom();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<EscapeTimeRenderer | null>(null);
  const view = useRef<PlaneView>({ ...HOME });
  const dirty = useRef(true);
  const interacting = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [c, setC] = useUrlState<[number, number]>('c', DEFAULT_C, complexCodec);
  const [paletteId, setPaletteId] = useUrlState('palette', 'print', paletteCodec);
  const [detail, setDetail] = useUrlState('detail', 1, detailCodec);
  const [walking, setWalking] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [menu, setMenu] = useState(false);
  const walk = useRef({ theta: 0, lastSync: 0 });
  const cRef = useRef(c);
  const palette = getPalette(paletteId);

  useEffect(() => {
    try {
      rendererRef.current = new EscapeTimeRenderer(canvasRef.current!, 'julia');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    return () => {
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    cRef.current = c;
    dirty.current = true;
  }, [c, paletteId, detail]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as HTMLElement)?.closest('.menu')) setMenu(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [menu]);

  usePanZoom(canvasRef, view, {
    minScale: FLOAT_LIMIT,
    maxScale: 3,
    onChange: (active) => {
      interacting.current = active;
      dirty.current = true;
      if (!active) setZoom(HOME.scale / view.current.scale);
    },
  });

  const startWalk = (on: boolean) => {
    if (on) {
      const [x, y] = cRef.current;
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < 360; i++) {
        const theta = (i / 360) * Math.PI * 2;
        const [px, py] = cardioid(theta);
        const d = Math.hypot(px - x, py - y);
        if (d < bestD) [best, bestD] = [theta, d];
      }
      walk.current.theta = best;
    }
    setWalking(on);
  };

  useFrameLoop(canvasRef, (dt, time) => {
    const r = rendererRef.current;
    const canvas = canvasRef.current;
    if (!r || !canvas) return;
    if (fitCanvas(canvas, 2)) dirty.current = true;
    if (walking) {
      walk.current.theta += dt * 0.12;
      cRef.current = cardioid(walk.current.theta, 1.0);
      dirty.current = true;
      if (time - walk.current.lastSync > 0.2) {
        walk.current.lastSync = time;
        setC(cRef.current);
      }
    }
    if (!dirty.current) return;
    dirty.current = false;
    const v = view.current;
    r.draw({ view: v, c: cRef.current, maxIter: autoIterations(v.scale, detail), palette, density: 1.2, interactive: interacting.current || walking });
  });

  const connected = useMemo(() => !mandelbrot(c[0], c[1], 2000).escaped, [c]);
  const preset = juliaPresets.find((p) => Math.abs(p.c[0] - c[0]) < 1e-6 && Math.abs(p.c[1] - c[1]) < 1e-6)?.id ?? null;

  const pick = (next: [number, number]) => {
    setWalking(false);
    setC(next);
  };

  const resetView = () => {
    view.current = { ...HOME };
    setZoom(1);
    dirty.current = true;
  };

  const fmtPart = (v: number) => (v < 0 ? '−' : '') + formatNumber(Math.abs(v), 3, lang);
  const parsePart = (raw: string) => {
    const v = Number(raw.replace(/[\s\u2009\u00a0]/g, '').replace('−', '-').replace(',', '.'));
    return Number.isFinite(v) ? v : undefined;
  };

  if (error) return <ArtworkError message={error} />;

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" tabIndex={0} aria-label={t(L.aria).replace('{c}', formatComplex(c[0], c[1], 3, lang))} />

      <RoomSlot slot="rule">
        <span>c = </span>
        <LiveNumber
          value={c[0]}
          min={-1.5}
          max={1.5}
          onChange={(re) => pick([re, c[1]])}
          format={fmtPart}
          valueText={fmtPart}
          parse={parsePart}
          label={t(L.reLabel)}
          step={(v, dir, big) => v + dir * (big ? 0.05 : 0.005)}
          width={5.8}
        />
        <span> {c[1] < 0 ? '−' : '+'} </span>
        <LiveNumber
          value={c[1]}
          min={-1.5}
          max={1.5}
          onChange={(im) => pick([c[0], im])}
          format={(v) => formatNumber(Math.abs(v), 3, lang)}
          valueText={fmtPart}
          parse={parsePart}
          label={t(L.imLabel)}
          step={(v, dir, big) => v + dir * (big ? 0.05 : 0.005)}
          width={4.8}
        />
        <span>i</span>
      </RoomSlot>

      <RoomSlot slot="hint">{t(connected ? L.connectedHint : L.dustHint)}</RoomSlot>

      <div className="console" role="toolbar" aria-label={t(L.patterns)}>
        <button type="button" className="hbtn" aria-pressed={walking} onClick={() => startWalk(!walking)}>
          {t(reducedMotion ? L.walkAnim : L.walk)}
        </button>
        <div className="menu">
          <button type="button" className="hbtn" aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu((m) => !m)}>
            {t(L.patterns)}
          </button>
          {menu ? (
            <div className="menu__list" role="menu">
              {juliaPresets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="menuitem"
                  aria-current={preset === p.id || undefined}
                  onClick={() => {
                    pick(p.c);
                    setMenu(false);
                  }}
                >
                  {t(p.name)}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(S.aboutBtn)}
        </button>
      </div>

      <StageWidget title={t(L.mapTitle)} chipLabel={t(L.mapChip)} caption={t(connected ? L.connectedShort : L.dustShort)}>
        <MiniFractal kind="mandelbrot" view={MAP} palette={palette} label={t(L.mapAria)} onPick={pick} marker={c} />
      </StageWidget>

      <RoomSlot slot="understand">
        <div className="panel__status">
          <div>
            c = <strong>{formatComplex(c[0], c[1], 4, lang)}</strong>
          </div>
          <div>{t(connected ? L.connectedHint : L.dustHint)}</div>
          <div>
            {t(L.zoom)}: <strong>{formatZoom(zoom, lang)}</strong>
          </div>
        </div>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.color)}>
          <Choice label={t(L.palette)} value={paletteId} onChange={setPaletteId} columns={2} options={hallPalettes.map((p) => ({ value: p.id, label: t(p.name) }))} />
          <Slider label={t(L.detail)} value={detail} min={0.5} max={4} step={0.25} onChange={setDetail} format={(v) => `×${v}`} />
          <div className="actions">
            <ActionButton onClick={resetView}>{t(L.resetView)}</ActionButton>
          </div>
        </Group>
      </RoomSlot>
    </div>
  );
}
