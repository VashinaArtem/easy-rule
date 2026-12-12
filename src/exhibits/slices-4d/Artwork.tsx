import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { enumCodec, numberCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Text } from '../../i18n/lang';
import { S } from '../../i18n/strings';
import { LiveNumber } from '../../ui/LiveNumber';
import { StageWidget } from '../../ui/StageWidget';
import { Choice, Group, Slider } from '../../ui/controls';
import {
  TESSERACT_EDGES,
  TESSERACT_VERTS,
  applyMat4,
  hypercubeMaxW,
  hypersphereSliceRadius,
  rotationMatrix4D,
  sliceHypercube,
  type Rot4D,
  type Vec3,
} from './math';

type ShapeKind = 'cube' | 'sphere';
type ViewMode = 'slice' | 'projection';

const WALL = '#D4D6D2';
const COBALT = '#1F3FD1';
const INK = '#1B1E24';

const shapeCodec = enumCodec<ShapeKind>(['cube', 'sphere']);
const modeCodec = enumCodec<ViewMode>(['slice', 'projection']);
const sCodec = numberCodec(-2.0, 2.0, 2);
const degCodec = numberCodec(0, 180, 0);

const L = {
  cube: { ru: 'Гиперкуб', en: 'Hypercube' },
  sphere: { ru: 'Гиперсфера', en: 'Hypersphere' },
  slice: { ru: 'Сечение', en: 'Slice' },
  projection: { ru: 'Проекция', en: 'Projection' },
  sliceWidgetTitle: { ru: 'Сечение 4D (w = s)', en: '4D Slice (w = s)' },
  sliceChip: { ru: 'Сечение w', en: 'Slice w' },
  sweepPlay: { ru: '▶ Пройти сквозь', en: '▶ Pass through' },
  sweepStop: { ru: 'Стоп', en: 'Stop' },
  chipCube: { ru: 'Куб', en: 'Cube' },
  chipPrism: { ru: 'Призма', en: 'Prism' },
  chipOcta: { ru: 'Октаэдр', en: 'Octahedron' },
  shape: { ru: '4D-тело', en: '4D solid' },
  mode: { ru: 'Режим', en: 'Mode' },
  passThrough: { ru: 'Пройти сквозь w', en: 'Slice w = s' },
  rotXW: { ru: 'Поворот xw', en: 'Rotation xw' },
  rotYW: { ru: 'Поворот yw', en: 'Rotation yw' },
  rotZW: { ru: 'Поворот zw', en: 'Rotation zw' },
  presetCube: { ru: 'Обычный куб (0°)', en: 'Plain cube (0°)' },
  presetPrism: { ru: 'Шестиугольная призма', en: 'Hexagonal prism' },
  presetOcta: { ru: 'Октаэдр (главная ось)', en: 'Octahedron (diagonal)' },
  stats: { ru: 'Граней: {f} · Вершин: {v}', en: 'Faces: {f} · Vertices: {v}' },
  outside: { ru: 'Гиперплоскость w = s прошла мимо тела.', en: 'Hyperplane w = s lies outside the solid.' },
  sphereStats: { ru: 'Радиус 3D-сферы r = √(1 − s²) = {r}', en: '3D sphere radius r = √(1 − s²) = {r}' },
  hint: {
    ru: 'Вращайте объект рукой. Тяните s и угол θ в формуле — куб превратится в шестиугольную призму.',
    en: 'Drag to orbit the sculpture. Scrub s and θ in the formula to turn a cube into a hexagonal prism.',
  },
  group4d: { ru: 'Повороты в 4D', en: '4D rotations' },
  diagramTitle: { ru: 'срез w = s', en: 'slice w = s' },
} as const satisfies Record<string, Text>;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export default function Slices4D() {
  const t = useT();
  const lang = useLang();
  const room = useRoom();
  const sideOpen = room.sheet !== null;

  const [shape, setShape] = useUrlState<ShapeKind>('shape', 'cube', shapeCodec);
  const [mode, setMode] = useUrlState<ViewMode>('mode', 'slice', modeCodec);
  const [s, setS] = useUrlState('s', 0, sCodec);
  const [degXW, setDegXW] = useUrlState('xw', 45, degCodec);
  const [degYW, setDegYW] = useUrlState('yw', 45, degCodec);
  const [degZW, setDegZW] = useUrlState('zw', 0, degCodec);
  const [sweeping, setSweeping] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camRef = useRef({ yaw: 0.56, pitch: 0.36 });
  const [camTick, setCamTick] = useState(0);
  const sRef = useRef(s);
  sRef.current = s;

  const rot: Rot4D = useMemo(
    () => ({
      xw: (degXW * Math.PI) / 180,
      yw: (degYW * Math.PI) / 180,
      zw: (degZW * Math.PI) / 180,
    }),
    [degXW, degYW, degZW],
  );

  const maxW = useMemo(() => (shape === 'cube' ? hypercubeMaxW(rot) : 1), [shape, rot]);
  const cubeSlice = useMemo(() => (shape === 'cube' && mode === 'slice' ? sliceHypercube(rot, s) : null), [shape, mode, rot, s]);
  const sphereR = useMemo(() => (shape === 'sphere' ? hypersphereSliceRadius(s) : 0), [shape, s]);

  useEffect(() => {
    if (!sweeping) return;
    let raf = 0;
    let phase = Math.asin(clamp(sRef.current / Math.max(0.2, maxW * 0.96), -1, 1));
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      phase += dt * 0.72;
      setS(Number((Math.sin(phase) * maxW * 0.96).toFixed(2)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sweeping, maxW, setS]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const sync = () => {
      fitCanvas(c);
      setCamTick((k) => k + 1);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  // Orbit 3D camera by dragging on the canvas (no auto-rotation per spec §3.10)
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    let activeId: number | null = null;
    let lx = 0, ly = 0;

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      c.setPointerCapture(e.pointerId);
      activeId = e.pointerId;
      lx = e.clientX;
      ly = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      camRef.current = {
        yaw: camRef.current.yaw + dx * 0.0085,
        pitch: clamp(camRef.current.pitch + dy * 0.0085, -1.25, 1.25),
      };
      setCamTick((k) => k + 1);
    };
    const onUp = (e: PointerEvent) => {
      if (activeId === e.pointerId) activeId = null;
    };

    c.addEventListener('pointerdown', onDown);
    c.addEventListener('pointermove', onMove);
    c.addEventListener('pointerup', onUp);
    c.addEventListener('pointercancel', onUp);
    return () => {
      c.removeEventListener('pointerdown', onDown);
      c.removeEventListener('pointermove', onMove);
      c.removeEventListener('pointerup', onUp);
      c.removeEventListener('pointercancel', onUp);
    };
  }, []);

  // Draw sculpture & book-style w-slice diagram
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.clientWidth === 0) return;
    drawScene(canvas, {
      shape,
      mode,
      s,
      maxW,
      rot,
      cubeSlice,
      sphereR,
      cam: camRef.current,
      sideOpen,
      diagramLabel: t(L.diagramTitle),
    });
  }, [shape, mode, s, maxW, rot, cubeSlice, sphereR, camTick, sideOpen, t]);

  const statusText = useMemo(() => {
    if (mode === 'projection') {
      return shape === 'cube' ? '16 · 32 · 24 · 8' : 'S³ ⊂ ℝ⁴';
    }
    if (shape === 'sphere') {
      return sphereR > 0
        ? t(L.sphereStats).replace('{r}', formatNumber(sphereR, 2, lang))
        : t(L.outside);
    }
    if (!cubeSlice || cubeSlice.faces.length === 0) return t(L.outside);
    return t(L.stats)
      .replace('{f}', String(cubeSlice.faces.length))
      .replace('{v}', String(cubeSlice.verts.length));
  }, [mode, shape, sphereR, cubeSlice, t, lang]);

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" aria-label="4D polytope 3D cross-section" />

      <RoomSlot slot="rule">
        <span className="hlabel__formula">
          w ={' '}
          <LiveNumber
            value={s}
            min={-1.95}
            max={1.95}
            step={(v, dir, big) => Number(clamp(v + dir * (big ? 0.15 : 0.04), -1.95, 1.95).toFixed(2))}
            width={5}
            label={t(L.passThrough)}
            onChange={setS}
            format={(v) => formatNumber(v, 2, lang)}
          />
          {shape === 'cube' ? (
            <span className="hlabel__meta">
              {' · '}θ<sub>xw</sub> ={' '}
              <LiveNumber
                value={degXW}
                min={0}
                max={180}
                step={(v, dir, big) => clamp(Math.round(v) + dir * (big ? 15 : 5), 0, 180)}
                width={3}
                label={t(L.rotXW)}
                onChange={(v) => setDegXW(Math.round(v))}
                format={(v) => `${Math.round(v)}°`}
              />
            </span>
          ) : (
            <span className="hlabel__meta">
              {' · '}r = {formatNumber(sphereR, 2, lang)}
            </span>
          )}
        </span>
      </RoomSlot>

      <RoomSlot slot="hint">{t(L.hint)}</RoomSlot>

      <div className="console" role="toolbar" aria-label={t(L.shape)}>
        <button
          type="button"
          className="hbtn"
          onClick={() => setShape(shape === 'cube' ? 'sphere' : 'cube')}
        >
          {t(shape === 'cube' ? L.sphere : L.cube)}
        </button>
        <button
          type="button"
          className="hbtn"
          aria-pressed={mode === 'projection'}
          onClick={() => setMode(mode === 'slice' ? 'projection' : 'slice')}
        >
          {t(mode === 'slice' ? L.projection : L.slice)}
        </button>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(S.aboutBtn)}
        </button>
      </div>

      <StageWidget title={t(L.sliceWidgetTitle)} chipLabel={t(L.sliceChip)} caption={statusText}>
        <Slider
          label="w"
          value={s}
          min={-Number(maxW.toFixed(2))}
          max={Number(maxW.toFixed(2))}
          step={0.02}
          onChange={(v) => {
            setSweeping(false);
            setS(v);
          }}
          format={(v) => formatNumber(v, 2, lang)}
        />
        <div className="stage-chip-row">
          <button
            type="button"
            className="stage-chip"
            aria-pressed={sweeping}
            onClick={() => {
              if (mode === 'projection') setMode('slice');
              setSweeping((v) => !v);
            }}
          >
            {t(sweeping ? L.sweepStop : L.sweepPlay)}
          </button>
        </div>
        {shape === 'cube' ? (
          <div className="stage-chip-row">
            <button
              type="button"
              className="stage-chip"
              aria-pressed={degXW === 0 && degYW === 0 && degZW === 0}
              onClick={() => {
                setDegXW(0);
                setDegYW(0);
                setDegZW(0);
              }}
            >
              {t(L.chipCube)}
            </button>
            <button
              type="button"
              className="stage-chip"
              aria-pressed={degXW === 45 && degYW === 45 && degZW === 0}
              onClick={() => {
                setDegXW(45);
                setDegYW(45);
                setDegZW(0);
              }}
            >
              {t(L.chipPrism)}
            </button>
            <button
              type="button"
              className="stage-chip"
              aria-pressed={degXW === 45 && degYW === 35 && degZW === 30}
              onClick={() => {
                setDegXW(45);
                setDegYW(35);
                setDegZW(30);
              }}
            >
              {t(L.chipOcta)}
            </button>
          </div>
        ) : null}
      </StageWidget>

      <RoomSlot slot="understand">
        <Slider
          label={t(L.passThrough)}
          value={s}
          min={-1.95}
          max={1.95}
          step={0.02}
          onChange={setS}
          format={(v) => formatNumber(v, 2, lang)}
        />
        {shape === 'cube' ? (
          <div className="btn-row">
            <button type="button" className="btn" onClick={() => { setDegXW(0); setDegYW(0); setDegZW(0); setS(0); }}>
              {t(L.presetCube)}
            </button>
            <button type="button" className="btn" onClick={() => { setDegXW(45); setDegYW(45); setDegZW(0); setS(0); }}>
              {t(L.presetPrism)}
            </button>
            <button type="button" className="btn" onClick={() => { setDegXW(45); setDegYW(35); setDegZW(30); setS(0); }}>
              {t(L.presetOcta)}
            </button>
          </div>
        ) : null}
        <p className="panel__status">{statusText}</p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.group4d)}>
          <Choice
            label={t(L.shape)}
            value={shape}
            onChange={setShape}
            options={[
              { value: 'cube', label: t(L.cube) },
              { value: 'sphere', label: t(L.sphere) },
            ]}
          />
          <Choice
            label={t(L.mode)}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'slice', label: t(L.slice) },
              { value: 'projection', label: t(L.projection) },
            ]}
          />
          {shape === 'cube' ? (
            <>
              <Slider label={t(L.rotXW)} value={degXW} min={0} max={180} step={1} onChange={setDegXW} format={(v) => `${Math.round(v)}°`} />
              <Slider label={t(L.rotYW)} value={degYW} min={0} max={180} step={1} onChange={setDegYW} format={(v) => `${Math.round(v)}°`} />
              <Slider label={t(L.rotZW)} value={degZW} min={0} max={180} step={1} onChange={setDegZW} format={(v) => `${Math.round(v)}°`} />
            </>
          ) : null}
        </Group>
      </RoomSlot>
    </div>
  );
}

interface DrawOpts {
  shape: ShapeKind;
  mode: ViewMode;
  s: number;
  maxW: number;
  rot: Rot4D;
  cubeSlice: ReturnType<typeof sliceHypercube> | null;
  sphereR: number;
  cam: { yaw: number; pitch: number };
  sideOpen: boolean;
  diagramLabel: string;
}

function drawScene(canvas: HTMLCanvasElement, opts: DrawOpts) {
  const ctx = canvas.getContext('2d')!;
  const dpr = canvas.width / canvas.clientWidth;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Hall IV architectural concrete cyclorama with gentle overhead studio falloff
  const bg = ctx.createRadialGradient(W * 0.45, H * 0.25, 20, W * 0.5, H * 0.52, Math.max(W, H) * 0.85);
  bg.addColorStop(0, '#DFE1DD');
  bg.addColorStop(0.55, WALL);
  bg.addColorStop(1, '#C5C8C3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const z = compositionZone(W, H, opts.sideOpen);
  const cx = z.x + z.w * 0.5;
  const cy = z.y + z.h * 0.5;
  const scale = Math.min(z.w, z.h) * 0.29;

  // Camera basis (yaw around Y, pitch around X)
  const cyaw = Math.cos(opts.cam.yaw), syaw = Math.sin(opts.cam.yaw);
  const cp = Math.cos(opts.cam.pitch), sp = Math.sin(opts.cam.pitch);
  const camDist = 5.4;

  const toCam = (v: Vec3): [number, number, number] => {
    const x1 = v[0] * cyaw - v[2] * syaw;
    const z1 = v[0] * syaw + v[2] * cyaw;
    const y2 = v[1] * cp - z1 * sp;
    const z2 = v[1] * sp + z1 * cp;
    return [x1, y2, z2];
  };

  const project3 = (v: Vec3): [number, number, number] => {
    const [x, y, zc] = toCam(v);
    const persp = camDist / (camDist - zc);
    return [cx + x * scale * persp, cy - y * scale * persp, zc];
  };

  // Soft elliptical studio shadow on the cyclorama floor
  const shadowY = cy + scale * 1.38;
  const shadowStrength =
    opts.mode === 'projection'
      ? 0.12
      : opts.shape === 'sphere'
        ? 0.16 * opts.sphereR
        : opts.cubeSlice && opts.cubeSlice.faces.length > 0
          ? 0.16
          : 0.04;
  if (shadowStrength > 0.01) {
    const shR = scale * (opts.shape === 'sphere' && opts.mode === 'slice' ? Math.max(0.2, opts.sphereR) : 0.95);
    const sh = ctx.createRadialGradient(cx, shadowY, 4, cx, shadowY, shR);
    sh.addColorStop(0, `rgba(27, 30, 36, ${shadowStrength.toFixed(3)})`);
    sh.addColorStop(1, 'rgba(27, 30, 36, 0)');
    ctx.save();
    ctx.translate(cx, shadowY);
    ctx.scale(1.15, 0.28);
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.arc(0, 0, shR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Light direction in camera space (top-left studio key light)
  const Lx = -0.45, Ly = 0.72, Lz = 0.53;

  if (opts.mode === 'projection') {
    // Comparative 4D -> 3D perspective projection in pencil ink
    const R = rotationMatrix4D(opts.rot);
    if (opts.shape === 'cube') {
      const p3: [number, number, number, number][] = TESSERACT_VERTS.map((v) => {
        const rv = applyMat4(R, v);
        const wFactor = 2.6 / (3.1 - rv[3]);
        const [sx, sy, zc] = project3([rv[0] * wFactor, rv[1] * wFactor, rv[2] * wFactor]);
        return [sx, sy, zc, rv[3]];
      });
      ctx.lineCap = 'round';
      for (const [ia, ib] of TESSERACT_EDGES) {
        const a = p3[ia], b = p3[ib];
        const wMid = 0.5 * (a[3] + b[3]);
        const alpha = clamp(0.28 + (wMid + 1.5) * 0.22, 0.15, 0.85);
        ctx.strokeStyle = `rgba(27, 30, 36, ${alpha.toFixed(2)})`;
        ctx.lineWidth = clamp(1.0 + (wMid + 1.5) * 0.35, 0.8, 2.0);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
    } else {
      // Wireframe S^3 meridians projected in pencil ink
      ctx.strokeStyle = 'rgba(27, 30, 36, 0.42)';
      ctx.lineWidth = 1.1;
      for (let k = -2; k <= 2; k++) {
        const w = k * 0.38;
        const r = Math.sqrt(Math.max(0, 1 - w * w));
        const wf = 2.6 / (3.1 - w);
        ctx.beginPath();
        for (let i = 0; i <= 64; i++) {
          const a = (i / 64) * Math.PI * 2;
          const [sx, sy] = project3([r * Math.cos(a) * wf, r * Math.sin(a) * wf, 0]);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
    }
  } else if (opts.shape === 'sphere') {
    // 3D cross-section of unit hypersphere: frosted porcelain-glass sphere of radius sqrt(1 - s^2)
    if (opts.sphereR > 0.005) {
      const rPx = opts.sphereR * scale * 1.18;
      const g = ctx.createRadialGradient(cx - rPx * 0.32, cy - rPx * 0.34, rPx * 0.08, cx, cy, rPx);
      g.addColorStop(0, 'rgba(255, 255, 252, 0.96)');
      g.addColorStop(0.55, 'rgba(244, 243, 239, 0.86)');
      g.addColorStop(0.88, 'rgba(218, 224, 240, 0.78)');
      g.addColorStop(1, 'rgba(31, 63, 209, 0.28)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
      ctx.fill();

      // Cobalt equator & rim hairline
      ctx.strokeStyle = COBALT;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
      ctx.stroke();

      // Tilted latitude ring in 3D space so orbit gesture is tangible
      ctx.strokeStyle = 'rgba(31, 63, 209, 0.45)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        const [sx, sy] = project3([opts.sphereR * 1.18 * Math.cos(a), 0, opts.sphereR * 1.18 * Math.sin(a)]);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    } else {
      // Empty slice indicator
      ctx.strokeStyle = 'rgba(27, 30, 36, 0.25)';
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, scale * 0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  } else if (opts.cubeSlice && opts.cubeSlice.faces.length > 0) {
    // Frosted milky glass convex polyhedron with cobalt edges (back-to-front painter's order)
    const rendered = opts.cubeSlice.faces.map((f) => {
      const pts = f.verts.map((v) => project3(v));
      const [nx, ny, nz] = toCam(f.normal);
      const [, , cz] = toCam(f.center);
      const front = nz > 0;
      const ndl = clamp(nx * Lx + ny * Ly + nz * Lz, -1, 1);
      return { pts, cz, front, ndl, nz };
    });

    // Sort strictly back-to-front by camera Z (exact for any convex polyhedron!)
    rendered.sort((a, b) => a.cz - b.cz);

    // Draw back faces first (soft translucent frosted glass) then front faces
    for (const f of rendered) {
      ctx.beginPath();
      for (let i = 0; i < f.pts.length; i++) {
        if (i === 0) ctx.moveTo(f.pts[i][0], f.pts[i][1]);
        else ctx.lineTo(f.pts[i][0], f.pts[i][1]);
      }
      ctx.closePath();

      if (!f.front) {
        ctx.fillStyle = 'rgba(244, 243, 239, 0.30)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(31, 63, 209, 0.28)';
        ctx.lineWidth = 1.05;
        ctx.stroke();
      } else {
        // Milky frosted glass shading with subtle cobalt grazing Fresnel
        const shade = 0.5 + 0.5 * f.ndl;
        const fresnel = Math.pow(1 - clamp(Math.abs(f.nz), 0, 1), 2);
        const r = Math.round(234 + 20 * shade - 22 * fresnel);
        const g = Math.round(235 + 18 * shade - 14 * fresnel);
        const b = Math.round(233 + 16 * shade + 14 * fresnel);
        const alpha = 0.58 + 0.16 * shade + 0.12 * fresnel;
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.fill();
        ctx.strokeStyle = COBALT;
        ctx.lineWidth = 1.85;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
    }
  } else {
    // Empty slice indicator for hypercube outside |s| > maxW
    ctx.strokeStyle = 'rgba(27, 30, 36, 0.25)';
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, scale * 0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Book-style mini-diagram (left side on desktop, compact top-left strip on narrow viewports)
  if (W >= 640) {
    drawBookDiagram(ctx, z.x + 22, z.y + z.h - 92, opts.s, opts.maxW, opts.diagramLabel);
  }
}

/**
 * Small editorial diagram showing the slicing hyperplane w = s passing through the 4D solid,
 * paired with the classic 3D-sphere-cut-by-a-plane analogy (spec §5.20).
 */
function drawBookDiagram(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  maxW: number,
  label: string,
) {
  ctx.save();
  const w = 132;
  const h = 76;

  // Thin editorial plate line
  ctx.strokeStyle = 'rgba(27, 30, 36, 0.18)';
  ctx.lineWidth = 1;
  ctx.fillStyle = 'rgba(244, 243, 239, 0.52)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);

  // Left half: w-axis with 4D solid silhouette & live slicing plane w = s
  const axY = y + 40;
  const axX0 = x + 12;
  const axX1 = x + 76;
  const midX = (axX0 + axX1) * 0.5;
  const halfSpan = 26;

  // Diamond / extent silhouette of the rotated 4D body along w
  const extPx = clamp(maxW / 2, 0.35, 1) * halfSpan;
  ctx.fillStyle = 'rgba(31, 63, 209, 0.11)';
  ctx.strokeStyle = 'rgba(27, 30, 36, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(midX - extPx, axY);
  ctx.lineTo(midX, axY - 15);
  ctx.lineTo(midX + extPx, axY);
  ctx.lineTo(midX, axY + 15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Horizontal w-axis
  ctx.strokeStyle = 'rgba(27, 30, 36, 0.32)';
  ctx.beginPath();
  ctx.moveTo(axX0 - 4, axY);
  ctx.lineTo(axX1 + 4, axY);
  ctx.stroke();

  // Live cobalt hyperplane line w = s
  const sPx = midX + clamp(s / 2, -1, 1) * halfSpan;
  ctx.strokeStyle = COBALT;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(sPx, y + 18);
  ctx.lineTo(sPx, y + 60);
  ctx.stroke();

  // Right half: 3D sphere analogy with live circular slice
  const spX = x + 105;
  const spY = axY;
  const spR = 16;
  ctx.strokeStyle = 'rgba(27, 30, 36, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(spX, spY, spR, 0, Math.PI * 2);
  ctx.stroke();
  const sNorm = clamp(s / Math.max(0.5, maxW), -1.1, 1.1);
  if (Math.abs(sNorm) < 1) {
    const cr = Math.sqrt(1 - sNorm * sNorm) * spR;
    const cySlice = spY - sNorm * spR;
    ctx.strokeStyle = COBALT;
    ctx.fillStyle = 'rgba(31, 63, 209, 0.16)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(spX, cySlice, cr, Math.max(1.5, cr * 0.28), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Tiny caption
  ctx.fillStyle = INK;
  ctx.font = '400 10px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 10, y + 13);

  ctx.restore();
}
