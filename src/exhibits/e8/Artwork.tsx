import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { boolCodec, useUrlState } from '../../hooks/useUrlState';
import { useT, type Text } from '../../i18n/lang';
import { Choice, Group, Toggle } from '../../ui/controls';
import {
  applyGivens8,
  buildCoxeterFrame,
  dot8,
  getE8System,
  orthonormalize8,
  reflectRaw,
  type E8System,
} from './math';

const WALL = '#D4D6D2';
const PAPER = '#F4F3EF';
const INK = '#15171D';
const COBALT = '#1F3FD1';

type PlanePair = '2-3' | '4-5' | '6-7';

const L = {
  crystallize: { ru: 'Кристаллизация', en: 'Crystallize' },
  reflect: { ru: 'Отражение', en: 'Reflect' },
  more: { ru: 'Ещё', en: 'More' },
  allEdges: { ru: 'Все 6 720 связей', en: 'All 6,720 edges' },
  planes: { ru: 'Плоскости вращения в ℝ⁸', en: '8D rotation planes' },
  p23: { ru: 'x₁–x₃, x₂–x₄', en: 'x₁–x₃, x₂–x₄' },
  p45: { ru: 'x₁–x₅, x₂–x₆', en: 'x₁–x₅, x₂–x₆' },
  p67: { ru: 'x₁–x₇, x₂–x₈', en: 'x₁–x₇, x₂–x₈' },
  selectedInfo: {
    ru: 'Выбран корень #{i} · 56 соседей (α·β = 1)',
    en: 'Selected root #{i} · 56 neighbors (α·β = 1)',
  },
  hint: {
    ru: 'Тяните чертёж, вращая в восьми измерениях; нажмите на любую точку — загорятся её 56 соседей.',
    en: 'Drag to rotate in eight dimensions; tap any root to illuminate its 56 neighbors.',
  },
  hintCryst: {
    ru: 'Геодезическая в SO(8) собирает случайную 8D-проекцию в 30-кратную розетку Коксетера.',
    en: 'A smooth path in SO(8) folds a random 8D view into the 30-fold Coxeter rosette.',
  },
  hintRefl: {
    ru: 'Отражение Вейля переставляет все 240 корней — и возвращает в точности то же множество.',
    en: 'A Weyl reflection permutes all 240 roots — returning the exact same set.',
  },
  groupExplore: { ru: 'Проекция и связи', en: 'Projection & edges' },
} as const satisfies Record<string, Text>;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Generate a deterministic-looking scrambled orthogonal 8D frame away from the Coxeter plane. */
function scrambleFrame(base: Float64Array, seed: number): Float64Array {
  let R: Float64Array = new Float64Array(base);
  const angles = [0.95, -1.15, 0.72, -0.88, 1.31, -0.64];
  for (let k = 0; k < 6; k++) {
    const a = angles[k] * (0.7 + 0.6 * Math.sin(seed * 1.7 + k * 2.3));
    R = applyGivens8(R, k % 2, 2 + k, a);
  }
  return orthonormalize8(R);
}

/** Smoothly interpolate between two orthogonal frames in SO(8) by re-orthonormalizing the blend. */
function blendFrames(A: Float64Array, B: Float64Array, t: number): Float64Array {
  const M = new Float64Array(64);
  for (let i = 0; i < 64; i++) M[i] = A[i] * (1 - t) + B[i] * t;
  return orthonormalize8(M);
}

export default function E8Symmetry() {
  const t = useT();
  const room = useRoom();
  const sideOpen = room.sheet !== null;

  const sys = useMemo<E8System>(() => getE8System(), []);
  const coxeterFrame = useMemo(() => buildCoxeterFrame(sys), [sys]);

  const [allEdges, setAllEdges] = useUrlState('edges', false, boolCodec);
  const [planePair, setPlanePair] = useState<PlanePair>('2-3');
  // Default selected root: an outermost root on the Coxeter rosette so its 56 cobalt chords shine immediately
  const [selectedIdx, setSelectedIdx] = useState<number>(() => {
    let best = 0;
    let bestR = -1;
    for (let i = 0; i < sys.roots.length; i++) {
      const r = Math.hypot(dot8(sys.roots[i], sys.coxeterU), dot8(sys.roots[i], sys.coxeterV));
      if (r > bestR) {
        bestR = r;
        best = i;
      }
    }
    return best;
  });
  const [hintMode, setHintMode] = useState<'default' | 'cryst' | 'refl'>('default');

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<Float64Array>(new Float64Array(coxeterFrame));
  const crystRef = useRef<{ from: Float64Array; to: Float64Array; t0: number; dur: number } | null>(null);
  const reflRef = useRef<{ perm: Int32Array; t0: number; dur: number } | null>(null);
  const [tick, setTick] = useState(0);

  // Map raw root string -> index for exact Weyl reflection permutation
  const rootLookup = useMemo(() => {
    const m = new Map<string, number>();
    sys.rawRoots.forEach((r, i) => m.set(r.join(','), i));
    return m;
  }, [sys]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const sync = () => {
      fitCanvas(c);
      setTick((k) => k + 1);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  // Animation & draw loop
  const drawOptsRef = useRef({ allEdges, selectedIdx, sideOpen });
  drawOptsRef.current = { allEdges, selectedIdx, sideOpen };

  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas || canvas.clientWidth === 0) return;

      let keepGoing = false;

      // Crystallization animation (2.5s geodesic-like fold into Coxeter plane)
      const cr = crystRef.current;
      if (cr) {
        const u = clamp((now - cr.t0) / cr.dur, 0, 1);
        const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        frameRef.current = blendFrames(cr.from, cr.to, e);
        if (u >= 1) {
          frameRef.current = new Float64Array(cr.to);
          crystRef.current = null;
        } else {
          keepGoing = true;
        }
      }

      // Weyl reflection permutation animation (750ms)
      let reflAnim: { perm: Int32Array; t: number } | null = null;
      const rf = reflRef.current;
      if (rf) {
        const u = clamp((now - rf.t0) / rf.dur, 0, 1);
        const e = 1 - Math.pow(1 - u, 3);
        reflAnim = { perm: rf.perm, t: e };
        if (u >= 1) reflRef.current = null;
        else keepGoing = true;
      }

      const opts = drawOptsRef.current;
      drawE8(canvas, sys, frameRef.current, opts.selectedIdx, opts.allEdges, reflAnim, opts.sideOpen);

      if (keepGoing) raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [sys, allEdges, selectedIdx, sideOpen, tick]);

  // Pointer drag rotates 2 chosen 8D planes; click picks nearest root
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let activeId: number | null = null;
    let moved = false;
    let sx = 0, sy = 0, lx = 0, ly = 0;

    const getPlanes = (): [number, number] =>
      planePair === '2-3' ? [2, 3] : planePair === '4-5' ? [4, 5] : [6, 7];

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      crystRef.current = null;
      activeId = e.pointerId;
      moved = false;
      sx = lx = e.clientX;
      sy = ly = e.clientY;
    };

    const onMove = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      if (Math.hypot(e.clientX - sx, e.clientY - sy) > 4) moved = true;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      const [pA, pB] = getPlanes();
      let R = applyGivens8(frameRef.current, 0, pA, dx * 0.007);
      R = applyGivens8(R, 1, pB, dy * 0.007);
      frameRef.current = orthonormalize8(R);
      setHintMode('default');
      setTick((k) => k + 1);
    };

    const onUp = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      activeId = null;
      if (!moved) {
        // Pick nearest projected root to tap position
        const rect = canvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const z = compositionZone(rect.width, rect.height, drawOptsRef.current.sideOpen);
        const cx = z.x + z.w * 0.5;
        const cy = z.y + z.h * 0.5;
        const radius = Math.min(z.w, z.h) * 0.41;
        const R = frameRef.current;

        let bestIdx = selectedIdx;
        let bestDist = 26;
        for (let i = 0; i < sys.roots.length; i++) {
          const rt = sys.roots[i];
          let ux = 0, uy = 0;
          for (let k = 0; k < 8; k++) {
            ux += R[k] * rt[k];
            uy += R[8 + k] * rt[k];
          }
          const rx = cx + (ux / Math.SQRT2) * radius;
          const ry = cy - (uy / Math.SQRT2) * radius;
          const d = Math.hypot(rx - px, ry - py);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        setSelectedIdx(bestIdx);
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
  }, [planePair, selectedIdx, sys]);

  const crystallize = () => {
    // If already close to Coxeter plane, first scramble so the viewer experiences the 2.5s crystallization!
    let dist = 0;
    for (let i = 0; i < 16; i++) dist += Math.abs(frameRef.current[i] - coxeterFrame[i]);
    const start = dist < 0.25 ? scrambleFrame(coxeterFrame, performance.now() * 0.001) : new Float64Array(frameRef.current);
    frameRef.current = start;
    crystRef.current = {
      from: start,
      to: new Float64Array(coxeterFrame),
      t0: performance.now(),
      dur: 2500,
    };
    setHintMode('cryst');
    setTick((k) => k + 1);
  };

  const triggerReflection = () => {
    const alphaRaw = sys.rawRoots[selectedIdx];
    const perm = new Int32Array(sys.rawRoots.length);
    for (let i = 0; i < sys.rawRoots.length; i++) {
      const refl = reflectRaw(sys.rawRoots[i], alphaRaw);
      perm[i] = rootLookup.get(refl.join(',')) ?? i;
    }
    reflRef.current = { perm, t0: performance.now(), dur: 760 };
    setHintMode('refl');
    setTick((k) => k + 1);
  };

  const hintText = hintMode === 'cryst' ? t(L.hintCryst) : hintMode === 'refl' ? t(L.hintRefl) : t(L.hint);

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" aria-label="E8 root system Coxeter projection" />

      <RoomSlot slot="rule">
        <span className="hlabel__formula">
          E<sub>8</sub> · 240 · 6 720
          <span className="hlabel__meta">{' · '}C<sup>30</sup> = I</span>
        </span>
      </RoomSlot>

      <RoomSlot slot="hint">{hintText}</RoomSlot>

      <div className="console" role="toolbar" aria-label="E8 controls">
        <button type="button" className="hbtn" onClick={crystallize}>
          {t(L.crystallize)}
        </button>
        <button type="button" className="hbtn" onClick={triggerReflection}>
          {t(L.reflect)}
        </button>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(L.more)}
        </button>
      </div>

      <RoomSlot slot="understand">
        <Toggle label={t(L.allEdges)} checked={allEdges} onChange={setAllEdges} />
        <p className="panel__status">{t(L.selectedInfo).replace('{i}', String(selectedIdx + 1))}</p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.groupExplore)}>
          <Toggle label={t(L.allEdges)} checked={allEdges} onChange={setAllEdges} />
          <Choice
            label={t(L.planes)}
            value={planePair}
            onChange={setPlanePair}
            options={[
              { value: '2-3', label: t(L.p23) },
              { value: '4-5', label: t(L.p45) },
              { value: '6-7', label: t(L.p67) },
            ]}
            columns={1}
          />
        </Group>
      </RoomSlot>
    </div>
  );
}

function drawE8(
  canvas: HTMLCanvasElement,
  sys: E8System,
  R: Float64Array,
  selectedIdx: number,
  allEdges: boolean,
  reflAnim: { perm: Int32Array; t: number } | null,
  sideOpen: boolean,
) {
  const ctx = canvas.getContext('2d')!;
  const dpr = canvas.width / canvas.clientWidth;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Hall IV concrete wall
  ctx.fillStyle = WALL;
  ctx.fillRect(0, 0, W, H);

  const z = compositionZone(W, H, sideOpen);
  const side = Math.min(z.w, z.h) * 0.94;
  const cx = z.x + z.w * 0.5;
  const cy = z.y + z.h * 0.5;
  const radius = side * 0.43;

  // Album drafting sheet on the studio wall (Coxeter drawing on paper, spec §5.19)
  const plateX = cx - side * 0.5;
  const plateY = cy - side * 0.5;
  ctx.fillStyle = PAPER;
  ctx.fillRect(plateX, plateY, side, side);
  ctx.strokeStyle = 'rgba(21, 23, 29, 0.16)';
  ctx.lineWidth = 1;
  ctx.strokeRect(plateX + 0.5, plateY + 0.5, side - 1, side - 1);

  // Project all 240 roots onto rows 0 and 1 of R ∈ SO(8)
  const n = sys.roots.length;
  const baseX = new Float64Array(n);
  const baseY = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const rt = sys.roots[i];
    let ux = 0, uy = 0;
    for (let k = 0; k < 8; k++) {
      ux += R[k] * rt[k];
      uy += R[8 + k] * rt[k];
    }
    baseX[i] = cx + (ux / Math.SQRT2) * radius;
    baseY[i] = cy - (uy / Math.SQRT2) * radius;
  }

  // Apply smooth Weyl reflection interpolation if active
  const px = new Float64Array(n);
  const py = new Float64Array(n);
  if (reflAnim) {
    const u = reflAnim.t;
    for (let i = 0; i < n; i++) {
      const dst = reflAnim.perm[i];
      px[i] = baseX[i] + (baseX[dst] - baseX[i]) * u;
      py[i] = baseY[i] + (baseY[dst] - baseY[i]) * u;
    }
  } else {
    px.set(baseX);
    py.set(baseY);
  }

  // Subtle concentric drafting circles for the 8 Coxeter orbit radii
  ctx.strokeStyle = 'rgba(21, 23, 29, 0.06)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (const frac of [0.25, 0.5, 0.75, 1.0]) {
    ctx.moveTo(cx + radius * frac, cy);
    ctx.arc(cx, cy, radius * frac, 0, Math.PI * 2);
  }
  ctx.stroke();

  // Optional all 6720 edges in hairline 8% ink (strictly no neon, pure Coxeter drafting)
  if (allEdges) {
    ctx.strokeStyle = 'rgba(21, 23, 29, 0.075)';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    for (let i = 0; i < sys.edges.length; i++) {
      const [a, b] = sys.edges[i];
      ctx.moveTo(px[a], py[a]);
      ctx.lineTo(px[b], py[b]);
    }
    ctx.stroke();
  } else {
    // Lightly connect adjacent points on the outer silhouette / faint star web of selected neighborhood
    ctx.strokeStyle = 'rgba(21, 23, 29, 0.05)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    const nbrs = sys.neighbors[selectedIdx];
    const nbrSet = new Set(nbrs);
    for (let i = 0; i < nbrs.length; i++) {
      const u = nbrs[i];
      const uNbrs = sys.neighbors[u];
      for (let j = 0; j < uNbrs.length; j++) {
        const v = uNbrs[j];
        if (v > u && nbrSet.has(v)) {
          ctx.moveTo(px[u], py[u]);
          ctx.lineTo(px[v], py[v]);
        }
      }
    }
    ctx.stroke();
  }

  // Cobalt chords connecting the selected root to its 56 exact neighbors (α·β = 1)
  const nbrs = sys.neighbors[selectedIdx];
  const sx = px[selectedIdx];
  const sy = py[selectedIdx];
  ctx.strokeStyle = 'rgba(31, 63, 209, 0.42)';
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  for (let i = 0; i < nbrs.length; i++) {
    const j = nbrs[i];
    ctx.moveTo(sx, sy);
    ctx.lineTo(px[j], py[j]);
  }
  ctx.stroke();

  // Compute projection multiplicity per projected bucket (roots coinciding under projection get larger ink dots)
  const mult = new Map<string, number>();
  const keys = new Array<string>(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(px[i] * 0.5)},${Math.round(py[i] * 0.5)}`;
    keys[i] = k;
    mult.set(k, (mult.get(k) ?? 0) + 1);
  }

  const isNeighbor = new Uint8Array(n);
  for (let i = 0; i < nbrs.length; i++) isNeighbor[nbrs[i]] = 1;

  // Draw all 240 roots as crisp ink points (cobalt for the 56 neighbors)
  for (let i = 0; i < n; i++) {
    if (i === selectedIdx) continue;
    const m = mult.get(keys[i]) ?? 1;
    const dotR = clamp(2.1 + Math.sqrt(m - 1) * 1.15, 2.1, 5.2);
    ctx.fillStyle = isNeighbor[i] ? COBALT : INK;
    ctx.beginPath();
    ctx.arc(px[i], py[i], isNeighbor[i] ? dotR + 0.6 : dotR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Highlight selected root with crisp cobalt halo
  ctx.fillStyle = COBALT;
  ctx.beginPath();
  ctx.arc(sx, sy, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}
