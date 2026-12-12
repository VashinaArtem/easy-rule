import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { enumCodec, intCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Text } from '../../i18n/lang';
import { LiveNumber } from '../../ui/LiveNumber';
import { Group, Toggle } from '../../ui/controls';
import { PRESETS, generateGasket, type Circle, type PresetSpec } from './math';

const presetCodec = enumCodec<PresetSpec['id']>(PRESETS.map((p) => p.id));
const genCodec = intCodec(0, 14);

const PAPER = '#EDEFEB';
const INK: readonly [number, number, number] = [21, 23, 29];
const GOLD: readonly [number, number, number] = [184, 145, 58];
const COOL_MS = 1500;
const MAX_GEN = 14;

const L = {
  addLayer: { ru: 'Добавить слой', en: 'Add layer' },
  subLayer: { ru: 'Убавить слой', en: 'Remove layer' },
  presets: { ru: 'Пресеты', en: 'Presets' },
  nextPreset: { ru: 'Следующий узор →', en: 'Next pattern →' },
  resetView: { ru: 'Сбросить вид', en: 'Reset view' },
  showLabels: { ru: 'Подписи кривизны (целые)', en: 'Integer curvature labels' },
  autoDepth: { ru: 'Достраивать при приближении', en: 'Deepen on zoom' },
  circlesCount: { ru: '{n} окружностей в кадре', en: '{n} circles in view' },
  zoomLabel: { ru: 'Приближение ×{z}', en: 'Zoom ×{z}' },
  hintDefault: {
    ru: 'Кликните в щель между кругами, чтобы нырнуть глубже. Меняйте число слоёв n кнопками − / +.',
    en: 'Tap a gap between circles to dive deeper. Adjust layers n with − / + right in the formula.',
  },
  hintInteger: {
    ru: 'Все кривизны b = 1/r здесь — целые числа. Теорема Декарта складывает их без дробей.',
    en: 'Every curvature b = 1/r here is an integer. Descartes’ theorem builds them without fractions.',
  },
  groupView: { ru: 'Вид и глубина', en: 'View & depth' },
} as const satisfies Record<string, Text>;

interface Camera {
  cx: number;
  cy: number;
  zoom: number;
}

const DEFAULT_CAM: Camera = { cx: 0, cy: 0, zoom: 1 };

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerpColor(t: number): string {
  const u = clamp(t, 0, 1);
  const ease = 1 - (1 - u) * (1 - u);
  const r = Math.round(GOLD[0] + (INK[0] - GOLD[0]) * ease);
  const g = Math.round(GOLD[1] + (INK[1] - GOLD[1]) * ease);
  const b = Math.round(GOLD[2] + (INK[2] - GOLD[2]) * ease);
  return `rgb(${r},${g},${b})`;
}

export default function Apollonian() {
  const t = useT();
  const lang = useLang();
  const room = useRoom();
  const [presetId, setPresetId] = useUrlState<PresetSpec['id']>('p', 'symmetric', presetCodec);
  const [gen, setGen] = useUrlState('n', 5, genCodec);
  const [showLabels, setShowLabels] = useState(true);
  const [autoDepth, setAutoDepth] = useState(true);

  const preset = useMemo(() => PRESETS.find((p) => p.id === presetId) ?? PRESETS[0], [presetId]);
  const sideOpen = room.sheet !== null;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<[number, number]>([1200, 800]);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const sync = () => {
      fitCanvas(c);
      setSize([c.clientWidth || 1200, c.clientHeight || 800]);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);
  const [cssW, cssH] = size;

  const camRef = useRef<Camera>({ ...DEFAULT_CAM });
  const animCamRef = useRef<{ from: Camera; to: Camera; t0: number; dur: number } | null>(null);
  const [zoomReadout, setZoomReadout] = useState(1);

  const birthRef = useRef<Map<number, number>>(new Map());
  const prevGenRef = useRef(gen);
  const prevPresetRef = useRef(presetId);

  if (prevPresetRef.current !== presetId) {
    prevPresetRef.current = presetId;
    birthRef.current = new Map([[gen, performance.now()]]);
    camRef.current = { ...DEFAULT_CAM };
    animCamRef.current = null;
    prevGenRef.current = gen;
  } else if (prevGenRef.current !== gen) {
    const now = performance.now();
    if (gen > prevGenRef.current) {
      for (let g = prevGenRef.current + 1; g <= gen; g++) {
        birthRef.current.set(g, now);
      }
    }
    prevGenRef.current = gen;
  }

  useEffect(() => {
    birthRef.current.set(gen, performance.now());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [camTick, setCamTick] = useState(0);
  const circles = useMemo<Circle[]>(() => {
    const w = Math.max(1, cssW);
    const h = Math.max(1, cssH);
    const z = compositionZone(w, h, sideOpen);
    const baseRadiusPx = Math.min(z.w, z.h) * 0.45;
    const cam = camRef.current;
    const scalePx = baseRadiusPx * cam.zoom;
    const halfW = (w * 0.55) / scalePx;
    const halfH = (h * 0.55) / scalePx;
    const minRadius = 0.75 / scalePx;
    const extraDepth = autoDepth ? Math.min(8, Math.floor(Math.log2(Math.max(1, cam.zoom)) * 1.15)) : 0;
    const effectiveGen = Math.min(MAX_GEN, gen + extraDepth);
    return generateGasket(preset, {
      maxGen: effectiveGen,
      viewport: { cx: cam.cx, cy: cam.cy, halfW, halfH, minRadius },
      maxCircles: 14000,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, gen, cssW, cssH, sideOpen, autoDepth, camTick]);

  const drawState = useRef({ circles, showLabels, sideOpen, preset });
  drawState.current = { circles, showLabels, sideOpen, preset };

  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas || canvas.clientWidth === 0) return;

      let needsMore = false;

      const anim = animCamRef.current;
      if (anim) {
        const u = clamp((now - anim.t0) / anim.dur, 0, 1);
        const e = 1 - Math.pow(1 - u, 3);
        const logFrom = Math.log(anim.from.zoom);
        const logTo = Math.log(anim.to.zoom);
        camRef.current = {
          cx: anim.from.cx + (anim.to.cx - anim.from.cx) * e,
          cy: anim.from.cy + (anim.to.cy - anim.from.cy) * e,
          zoom: Math.exp(logFrom + (logTo - logFrom) * e),
        };
        setCamTick((k) => k + 1);
        setZoomReadout(camRef.current.zoom);
        if (u >= 1) {
          animCamRef.current = null;
        } else {
          needsMore = true;
        }
      }

      for (const [, t0] of birthRef.current) {
        if (now - t0 < COOL_MS) {
          needsMore = true;
          break;
        }
      }

      const { circles: list, showLabels: labelsOn, sideOpen, preset: pr } = drawState.current;
      drawGasket(canvas, list, camRef.current, birthRef.current, now, labelsOn && pr.integerQuad !== null, sideOpen);

      if (needsMore) {
        raf = requestAnimationFrame(render);
      }
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [circles, showLabels, sideOpen, preset, gen, camTick]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let startCx = 0;
    let startCy = 0;
    let lastTap = 0;
    let zoomTimer = 0;

    const screenToWorld = (clientX: number, clientY: number): [number, number] => {
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const z = compositionZone(rect.width, rect.height, sideOpen);
      const cxScreen = z.x + z.w * 0.5;
      const cyScreen = z.y + z.h * 0.5;
      const scale = Math.min(z.w, z.h) * 0.45 * camRef.current.zoom;
      return [
        camRef.current.cx + (sx - cxScreen) / scale,
        camRef.current.cy + (sy - cyScreen) / scale,
      ];
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      animCamRef.current = null;
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      startCx = camRef.current.cx;
      startCy = camRef.current.cy;
    };

    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.hypot(dx, dy) > 4) moved = true;
      if (!moved) return;
      const rect = canvas.getBoundingClientRect();
      const z = compositionZone(rect.width, rect.height, sideOpen);
      const scale = Math.min(z.w, z.h) * 0.45 * camRef.current.zoom;
      camRef.current = {
        ...camRef.current,
        cx: clamp(startCx - dx / scale, -1.1, 1.1),
        cy: clamp(startCy - dy / scale, -1.1, 1.1),
      };
      setCamTick((k) => k + 1);
    };

    const zoomTo = (wx: number, wy: number, nextZoom: number) => {
      animCamRef.current = {
        from: { ...camRef.current },
        to: { cx: clamp(wx, -0.98, 0.98), cy: clamp(wy, -0.98, 0.98), zoom: nextZoom },
        t0: performance.now(),
        dur: 420,
      };
      setCamTick((k) => k + 1);
    };

    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (moved) return;
      const [wx, wy] = screenToWorld(e.clientX, e.clientY);
      if (Math.hypot(wx, wy) > 1.05) return;
      const now = performance.now();
      if (now - lastTap < 320) {
        window.clearTimeout(zoomTimer);
        lastTap = 0;
        zoomTo(camRef.current.cx, camRef.current.cy, clamp(camRef.current.zoom / 2.3, 0.85, 2500));
        return;
      }
      lastTap = now;
      window.clearTimeout(zoomTimer);
      zoomTimer = window.setTimeout(() => {
        zoomTo(wx, wy, clamp(camRef.current.zoom * 2.3, 1, 2500));
      }, 280);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      animCamRef.current = null;
      const [wx, wy] = screenToWorld(e.clientX, e.clientY);
      const factor = Math.exp(-e.deltaY * 0.0018);
      const nextZoom = clamp(camRef.current.zoom * factor, 0.85, 2500);
      const ratio = camRef.current.zoom / nextZoom;
      camRef.current = {
        cx: clamp(wx + (camRef.current.cx - wx) * ratio, -1.1, 1.1),
        cy: clamp(wy + (camRef.current.cy - wy) * ratio, -1.1, 1.1),
        zoom: nextZoom,
      };
      setZoomReadout(nextZoom);
      setCamTick((k) => k + 1);
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.clearTimeout(zoomTimer);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [sideOpen]);

  const resetView = () => {
    animCamRef.current = {
      from: { ...camRef.current },
      to: { ...DEFAULT_CAM },
      t0: performance.now(),
      dur: 420,
    };
    setCamTick((k) => k + 1);
  };

  const hintText = preset.integerQuad !== null ? t(L.hintInteger) : t(L.hintDefault);

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" aria-label="Apollonian gasket" />

      <RoomSlot slot="rule">
        <span className="hlabel__formula">
          (Σb<sub>i</sub>)² = 2Σb<sub>i</sub>²
          <span className="hlabel__meta">
            {' · '}n ={' '}
            <button
              type="button"
              className="step-btn"
              disabled={gen <= 0}
              aria-label={t(L.subLayer)}
              onClick={() => setGen(Math.max(0, gen - 1))}
            >
              −
            </button>
            <LiveNumber
              value={gen}
              min={0}
              max={MAX_GEN}
              step={(v, dir, big) => clamp(Math.round(v) + dir * (big ? 2 : 1), 0, MAX_GEN)}
              width={2}
              label="n"
              onChange={(v) => setGen(Math.round(v))}
              format={(v) => String(Math.round(v))}
            />
            <button
              type="button"
              className="step-btn"
              disabled={gen >= MAX_GEN}
              aria-label={t(L.addLayer)}
              onClick={() => setGen(Math.min(MAX_GEN, gen + 1))}
            >
              +
            </button>
          </span>
        </span>
      </RoomSlot>

      <RoomSlot slot="hint">{hintText}</RoomSlot>

      <RoomSlot slot="action">
      <div className="console" role="toolbar" aria-label={t(L.presets)}>
        <button
          type="button"
          className="hbtn hbtn--primary"
          onClick={() => {
            const idx = PRESETS.findIndex((p) => p.id === preset.id);
            setPresetId(PRESETS[(idx + 1) % PRESETS.length].id);
          }}
        >
          {t(L.nextPreset)}
        </button>
      </div>
      </RoomSlot>

      <RoomSlot slot="understand">
        <p className="panel__status">
          {t(L.circlesCount).replace('{n}', String(circles.length))}
          {zoomReadout > 1.05
            ? ` · ${t(L.zoomLabel).replace('{z}', formatNumber(zoomReadout, zoomReadout >= 10 ? 0 : 1, lang))}`
            : ''}
        </p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.presets)}>
          <div className="mode-list">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="mode-card"
                aria-pressed={preset.id === p.id}
                onClick={() => setPresetId(p.id)}
              >
                <span className="mode-card__title">{t(p.name)}</span>
                <span className="mode-card__note">{t(p.note)}</span>
              </button>
            ))}
          </div>
        </Group>
        <Group title={t(L.groupView)}>
          <Toggle label={t(L.autoDepth)} checked={autoDepth} onChange={setAutoDepth} />
          <Toggle label={t(L.showLabels)} checked={showLabels} onChange={setShowLabels} />
          <div className="actions">
            <button type="button" className="btn" onClick={resetView}>
              {t(L.resetView)}
            </button>
          </div>
        </Group>
      </RoomSlot>
    </div>
  );
}

function drawGasket(
  canvas: HTMLCanvasElement,
  circles: readonly Circle[],
  cam: Camera,
  births: Map<number, number>,
  now: number,
  showLabels: boolean,
  sideOpen: boolean,
) {
  const ctx = canvas.getContext('2d')!;
  const dpr = canvas.width / canvas.clientWidth;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  const z = compositionZone(W, H, sideOpen);
  const cxScreen = z.x + z.w * 0.5;
  const cyScreen = z.y + z.h * 0.5;
  const scale = Math.min(z.w, z.h) * 0.45 * cam.zoom;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    const sx = cxScreen + (c.x - cam.cx) * scale;
    const sy = cyScreen + (c.y - cam.cy) * scale;
    const sr = c.r * scale;
    if (sr < 0.7) continue;
    if (sx + sr < -4 || sx - sr > W + 4 || sy + sr < -4 || sy - sr > H + 4) continue;

    const t0 = births.get(c.gen);
    const cool = t0 !== undefined ? clamp((now - t0) / COOL_MS, 0, 1) : 1;

    const lw = c.b < 0 ? 2.2 : clamp(0.24 * Math.sqrt(sr), 0.6, 2.4);
    ctx.strokeStyle = cool < 1 ? lerpColor(cool) : '#15171D';
    ctx.lineWidth = lw;

    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.stroke();

    if (cool < 0.85 && c.b > 0 && sr > 3) {
      ctx.fillStyle = `rgba(184, 145, 58, ${(1 - cool / 0.85) * 0.14})`;
      ctx.fill();
    }

    if (showLabels && c.b > 0 && c.label !== null && sr >= 16) {
      const txt = String(c.label);
      const fontSize = clamp(sr * (txt.length <= 2 ? 0.52 : txt.length === 3 ? 0.42 : 0.34), 9.5, 28);
      ctx.font = `400 ${fontSize.toFixed(1)}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.fillStyle = cool < 1 ? lerpColor(cool) : 'rgba(21, 23, 29, 0.72)';
      ctx.fillText(txt, sx, sy + 0.5);
    }
  }
}
