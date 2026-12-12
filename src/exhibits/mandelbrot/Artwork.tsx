import { useCallback, useEffect, useRef, useState } from 'react';
import { RoomSlot } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import type { PlaneView } from '../../gl/view';
import { useFrameLoop } from '../../hooks/useFrameLoop';
import { usePanZoom } from '../../hooks/usePanZoom';
import { enumCodec, numberCodec, readUrlParam, useUrlState, writeUrlParam } from '../../hooks/useUrlState';
import { useLang, useT, type Localized } from '../../i18n/lang';
import { ActionButton, ArtworkError, Choice, Group, Slider } from '../../ui/controls';
import { DockTabs } from '../../ui/DockTabs';
import { LiveNumber } from '../../ui/LiveNumber';
import type { ArtworkProps } from '../types';
import { autoIterations } from '../escape-time/math';
import { formatComplex, formatZoom } from '../escape-time/format';
import { getPalette, hallPalettes, paletteIds } from '../escape-time/palettes';
import { EscapeTimeRenderer } from '../escape-time/renderer';
import { flyTo } from './flight';
import { HOME, locations } from './locations';

const paletteCodec = enumCodec(paletteIds);
const detailCodec = numberCodec(0.5, 4, 2);
const densityCodec = numberCodec(0.3, 3, 2);

const L: Record<string, Localized> = {
  aria: {
    ru: 'Множество Мандельброта. Стрелки сдвигают вид, плюс и минус меняют масштаб.',
    en: 'The Mandelbrot set. Arrow keys pan; plus and minus change zoom.',
  },
  hint: {
    ru: 'Тяните и приближайте. Глубже ×10⁴ ореол золотится.',
    en: 'Drag and zoom in. Deeper than ×10⁴, the halo turns to gold.',
  },
  zoomLabel: { ru: 'Масштаб', en: 'Magnification' },
  places: { ru: 'Красивые места', en: 'Landmarks' },
  placesCaption: {
    ru: 'Нажмите на любую карточку — камера плавно прилетит туда.',
    en: 'Click any card to fly smoothly to that landmark.',
  },
  nextPlace: { ru: 'Следующее место', en: 'Next landmark' },
  resetHome: { ru: 'Весь вид', en: 'Full view' },
  color: { ru: 'Цвет', en: 'Color' },
  palette: { ru: 'Палитра', en: 'Palette' },
  rhythm: { ru: 'Ритм полос', en: 'Band rhythm' },
  detail: { ru: 'Детализация', en: 'Detail' },
  detailHint: {
    ru: 'Больше итераций — резче граница, но медленнее расчёт.',
    en: 'More iterations sharpen the boundary but run slower.',
  },
  center: { ru: 'Центр', en: 'Center' },
  zoom: { ru: 'Увеличение', en: 'Zoom' },
  upToIter: { ru: 'до {n} итераций', en: 'up to {n} iterations' },
  df64: { ru: 'Двойная точность (df64): глубина до ×10¹⁰', en: 'Double precision (df64): depth up to ×10¹⁰' },
  f32: { ru: 'Обычная точность (float32)', en: 'Standard precision (float32)' },
  limit: { ru: 'Дальше не приблизить: предел точности.', en: 'Cannot zoom further: precision limit.' },
  noDf64: {
    ru: 'GPU не прошёл проверку df64, поэтому глубина ограничена ×10³.',
    en: 'GPU failed the df64 check, so depth is limited to ×10³.',
  },
};

const THUMB_W = 84;
const THUMB_H = 56;
const thumbCache = new Map<string, ImageData>();

/** Fast 2D-canvas Mandelbrot thumbnail (zero WebGL contexts, cached per location). */
function renderThumb(id: string, v: PlaneView): ImageData {
  const cached = thumbCache.get(id);
  if (cached) return cached;
  const img = new ImageData(THUMB_W, THUMB_H);
  const d = img.data;
  const maxIter = Math.min(2800, Math.max(90, Math.round(autoIterations(v.scale, 1))));
  const aspect = THUMB_W / THUMB_H;
  for (let py = 0; py < THUMB_H; py++) {
    const ci = v.cy + (0.5 - (py + 0.5) / THUMB_H) * 2 * v.scale;
    for (let px = 0; px < THUMB_W; px++) {
      const cr = v.cx + ((px + 0.5) / THUMB_W - 0.5) * 2 * v.scale * aspect;
      let zr = 0;
      let zi = 0;
      let iter = 0;
      while (zr * zr + zi * zi <= 16 && iter < maxIter) {
        const nr = zr * zr - zi * zi + cr;
        zi = 2 * zr * zi + ci;
        zr = nr;
        iter++;
      }
      const off = (py * THUMB_W + px) * 4;
      if (iter >= maxIter) {
        d[off] = 20;
        d[off + 1] = 23;
        d[off + 2] = 30;
        d[off + 3] = 255;
      } else {
        const mag = Math.sqrt(zr * zr + zi * zi);
        const nu = iter + 1 - Math.log2(Math.max(1, Math.log2(Math.max(1.0001, mag))));
        const band = 0.5 + 0.5 * Math.cos(nu * 0.42);
        const deep = v.scale < 0.01 ? 1 : 0;
        // Print paper + cobalt/gold glow matching the hall palette
        d[off] = Math.round(deep ? 32 + 195 * band : 225 - 170 * band);
        d[off + 1] = Math.round(deep ? 36 + 152 * band : 228 - 140 * band);
        d[off + 2] = Math.round(deep ? 52 + 66 * band : 230 - 50 * band);
        d[off + 3] = 255;
      }
    }
  }
  thumbCache.set(id, img);
  return img;
}

function LandmarkThumb({ id, view }: { id: string; view: PlaneView }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(renderThumb(id, view), 0, 0);
  }, [id, view]);
  return <canvas ref={ref} width={THUMB_W} height={THUMB_H} aria-hidden="true" />;
}

function viewFromUrl(): PlaneView {
  const x = Number(readUrlParam('x'));
  const y = Number(readUrlParam('y'));
  const s = Number(readUrlParam('s'));
  if (readUrlParam('x') !== null && Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(s) && s > 0) {
    return { cx: x, cy: y, scale: Math.min(2.5, s) };
  }
  return { ...HOME };
}

export default function MandelbrotArtwork({ reducedMotion }: ArtworkProps) {
  const lang = useLang();
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<EscapeTimeRenderer | null>(null);
  const view = useRef<PlaneView>(viewFromUrl());
  const dirty = useRef(true);
  const interacting = useRef(false);
  const flight = useRef<((t: number) => PlaneView | null) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paletteId, setPaletteId] = useUrlState('palette', 'print', paletteCodec);
  const [detail, setDetail] = useUrlState('detail', 1, detailCodec);
  const [density, setDensity] = useUrlState('rhythm', 1.2, densityCodec);
  const [deepOk, setDeepOk] = useState(true);
  const [snapshot, setSnapshot] = useState<PlaneView>(view.current);
  const [location, setLocation] = useState<string | null>('home');
  const [dockTab, setDockTab] = useState<'places' | 'color'>('places');

  const palette = getPalette(paletteId);
  const minScale = rendererRef.current?.minScale ?? 4e-11;
  const maxZoom = HOME.scale / minScale;

  useEffect(() => {
    try {
      const r = new EscapeTimeRenderer(canvasRef.current!, 'mandelbrot');
      rendererRef.current = r;
      setDeepOk(r.df64Works);
      view.current.scale = Math.max(view.current.scale, r.minScale);
      dirty.current = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    return () => {
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    dirty.current = true;
  }, [paletteId, detail, density]);

  const publishView = useCallback(() => {
    const v = view.current;
    setSnapshot({ ...v });
    writeUrlParam('x', String(v.cx));
    writeUrlParam('y', String(v.cy));
    writeUrlParam('s', v.scale.toPrecision(6));
  }, []);

  usePanZoom(canvasRef, view, {
    minScale,
    maxScale: 2.5,
    onChange: (active) => {
      flight.current = null;
      interacting.current = active;
      dirty.current = true;
      setLocation(null);
      if (!active) publishView();
    },
  });

  const throttle = useRef(0);
  useFrameLoop(canvasRef, (_dt, time) => {
    const r = rendererRef.current;
    const canvas = canvasRef.current;
    if (!r || !canvas) return;
    if (fitCanvas(canvas, 2)) dirty.current = true;
    if (flight.current) {
      const v = flight.current(time);
      if (v) view.current = v;
      else {
        flight.current = null;
        interacting.current = false;
        publishView();
      }
      dirty.current = true;
    }
    if (!dirty.current) return;
    dirty.current = false;
    const v = view.current;
    const z = HOME.scale / v.scale;
    const goldMix = Math.min(1, Math.max(0, (Math.log10(Math.max(1, z)) - 2.8) / 1.4));
    r.draw({ view: v, maxIter: autoIterations(v.scale, detail), palette, density, goldMix, interactive: interacting.current });
    if (interacting.current && time - throttle.current > 0.25) {
      throttle.current = time;
      setSnapshot({ ...v });
    }
  });

  const goTo = (id: string) => {
    const loc = locations.find((l) => l.id === id)!;
    const target = { ...loc.view, scale: Math.max(loc.view.scale, rendererRef.current?.minScale ?? 0) };
    setLocation(id);
    if (reducedMotion) {
      view.current = target;
      dirty.current = true;
      publishView();
      return;
    }
    interacting.current = true;
    flight.current = flyTo(view.current, target, performance.now() / 1000);
  };

  const flyNext = () => {
    const idx = locations.findIndex((l) => l.id === location);
    const next = locations[(idx + 1) % locations.length];
    goTo(next.id);
  };

  const setZoom = (nextZoom: number) => {
    flight.current = null;
    view.current.scale = Math.max(minScale, Math.min(2.5, HOME.scale / nextZoom));
    setLocation(null);
    dirty.current = true;
    publishView();
  };

  const zoom = Math.max(0.5, HOME.scale / snapshot.scale);
  const deep = rendererRef.current?.usesDf64(snapshot.scale) ?? false;
  const atLimit = snapshot.scale <= minScale * 1.01;

  if (error) return <ArtworkError message={error} />;

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" tabIndex={0} aria-label={t(L.aria)} />

      <RoomSlot slot="rule">
        <span>z → z² + c</span>{' '}
        <LiveNumber
          value={zoom}
          min={HOME.scale / 2.5}
          max={maxZoom}
          scale="log"
          onChange={setZoom}
          format={(v) => formatZoom(v, lang)}
          valueText={(v) => formatZoom(v, lang)}
          label={t(L.zoomLabel)}
          step={(v, dir, big) => v * (big ? 10 : 2) ** dir}
        />
      </RoomSlot>

      <RoomSlot slot="hint">{t(L.hint)}</RoomSlot>

      <RoomSlot slot="action">
      <div className="console" role="toolbar" aria-label={t(L.places)}>
        <button type="button" className="hbtn hbtn--primary" onClick={flyNext}>
          {t(L.nextPlace)} →
        </button>
      </div>
      </RoomSlot>

      <RoomSlot slot="understand">
        <div className="panel__status">
          <div>
            {t(L.center)}:{' '}
            <strong>{formatComplex(snapshot.cx, snapshot.cy, Math.min(14, Math.max(4, Math.ceil(-Math.log10(snapshot.scale)) + 3)), lang)}</strong>
          </div>
          <div>
            {t(L.zoom)}: <strong>{formatZoom(zoom, lang)}</strong>, {t(L.upToIter).replace('{n}', String(autoIterations(snapshot.scale, detail)))}
          </div>
          <div>{t(deep ? L.df64 : L.f32)}</div>
          {atLimit ? <div role="status">{t(L.limit)}</div> : null}
          {!deepOk ? <div>{t(L.noDf64)}</div> : null}
        </div>
      </RoomSlot>

      <RoomSlot slot="explore">
        <DockTabs
          value={dockTab}
          onChange={setDockTab}
          tabs={[
            { id: 'places', label: t(L.places) },
            { id: 'color', label: t(L.color) },
          ]}
        />
        {dockTab === 'places' ? (
          <Group title={t(L.places)}>
            <div className="landmark-grid">
              {locations.map((loc) => (
                <button
                  key={loc.id}
                  type="button"
                  className="landmark-card"
                  aria-current={location === loc.id ? 'true' : undefined}
                  onClick={() => goTo(loc.id)}
                >
                  <LandmarkThumb id={loc.id} view={loc.view} />
                  <span>{t(loc.name)}</span>
                </button>
              ))}
            </div>
            <p className="dock-section__caption">{t(L.placesCaption)}</p>
            <div className="actions">
              <ActionButton onClick={() => goTo('home')}>{t(L.resetHome)}</ActionButton>
            </div>
          </Group>
        ) : (
          <Group title={t(L.color)}>
            <Choice label={t(L.palette)} value={paletteId} onChange={setPaletteId} columns={2} options={hallPalettes.map((p) => ({ value: p.id, label: t(p.name) }))} />
            <Slider label={t(L.rhythm)} value={density} min={0.3} max={3} step={0.05} onChange={setDensity} format={(v) => v.toFixed(2)} />
            <Slider
              label={t(L.detail)}
              value={detail}
              min={0.5}
              max={4}
              step={0.25}
              onChange={setDetail}
              format={(v) => `×${v}`}
              hint={t(L.detailHint)}
            />
          </Group>
        )}
      </RoomSlot>
    </div>
  );
}
