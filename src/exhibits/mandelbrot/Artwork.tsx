import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import type { PlaneView } from '../../gl/view';
import { useFrameLoop } from '../../hooks/useFrameLoop';
import { usePanZoom } from '../../hooks/usePanZoom';
import { enumCodec, numberCodec, readUrlParam, useUrlState, writeUrlParam } from '../../hooks/useUrlState';
import { useLang, useT, type Localized } from '../../i18n/lang';
import { S } from '../../i18n/strings';
import { ArtworkError, Choice, Group, Slider } from '../../ui/controls';
import { LiveNumber } from '../../ui/LiveNumber';
import { StageWidget } from '../../ui/StageWidget';
import type { ArtworkProps } from '../types';
import { autoIterations } from '../escape-time/math';
import { formatComplex, formatZoom } from '../escape-time/format';
import { MiniFractal } from '../escape-time/MiniFractal';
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
  color: { ru: 'Цвет', en: 'Color' },
  palette: { ru: 'Палитра', en: 'Palette' },
  rhythm: { ru: 'Ритм полос', en: 'Band rhythm' },
  detail: { ru: 'Детализация', en: 'Detail' },
  detailHint: {
    ru: 'Больше итераций — резче граница, но медленнее расчёт.',
    en: 'More iterations sharpen the boundary but run slower.',
  },
  juliaTitle: { ru: 'Узор Жюлиа в прицеле', en: 'Julia set at crosshair' },
  juliaChip: { ru: 'Узор Жюлиа', en: 'Julia preview' },
  juliaAria: { ru: 'Множество Жюлиа для точки в центре экрана', en: 'Julia set for the point at screen center' },
  openJulia: { ru: 'Открыть во весь экран →', en: 'Open full screen →' },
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
  const room = useRoom();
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
  const [location, setLocation] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);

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

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as HTMLElement)?.closest('.menu')) setMenu(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [menu]);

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
    setMenu(false);
    if (reducedMotion) {
      view.current = target;
      dirty.current = true;
      publishView();
      return;
    }
    interacting.current = true;
    flight.current = flyTo(view.current, target, performance.now() / 1000);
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
  const juliaC = useMemo<[number, number]>(() => [snapshot.cx, snapshot.cy], [snapshot.cx, snapshot.cy]);

  if (error) return <ArtworkError message={error} />;

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" tabIndex={0} aria-label={t(L.aria)} />
      <span className="crosshair" aria-hidden="true" />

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

      <div className="console" role="toolbar" aria-label={t(L.places)}>
        <div className="menu">
          <button type="button" className="hbtn" aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu((m) => !m)}>
            {t(L.places)}
          </button>
          {menu ? (
            <div className="menu__list" role="menu">
              {locations.map((loc) => (
                <button key={loc.id} type="button" role="menuitem" aria-current={location === loc.id || undefined} onClick={() => goTo(loc.id)}>
                  {t(loc.name)}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(S.aboutBtn)}
        </button>
      </div>

      <StageWidget
        title={t(L.juliaTitle)}
        chipLabel={t(L.juliaChip)}
        caption={
          <Link className="mini__link" style={{ marginTop: 0 }} to={`/work/julia?c=${snapshot.cx.toFixed(6)},${snapshot.cy.toFixed(6)}`}>
            {t(L.openJulia)}
          </Link>
        }
      >
        <MiniFractal kind="julia" view={{ cx: 0, cy: 0, scale: 1.6 }} palette={palette} c={juliaC} maxIter={260} label={t(L.juliaAria)} />
      </StageWidget>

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
      </RoomSlot>
    </div>
  );
}
