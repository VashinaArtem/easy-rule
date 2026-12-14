import { WorkAction } from '../../ui/WorkAction';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { RoomSlot } from '../../app/room';
import { createFullscreenTriangle, createProgram, FULLSCREEN_VS, fitCanvas, flattenColors, getGL2, hexToRgb, ScaledTarget, type Program } from '../../gl/gl';
import { planeToScreen, screenToPlane, type PlaneView } from '../../gl/view';
import { useFrameLoop } from '../../hooks/useFrameLoop';
import { usePanZoom } from '../../hooks/usePanZoom';
import { numberCodec, useUrlState, type Codec } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Localized } from '../../i18n/lang';
import { themes } from '../../theme/halls';
import { ActionButton, ArtworkError, Group, Slider } from '../../ui/controls';
import { LiveNumber } from '../../ui/LiveNumber';
import type { ArtworkProps } from '../types';
import { formatComplex } from '../escape-time/format';
import { MAX_ROOTS, rootsOfUnity, type C } from './math';
import { NEWTON_FS } from './shader';

const HOME: PlaneView = { cx: 0, cy: -0.1, scale: 1.4 };
// Spec v2 §5.3 glazes: cobalt, ochre, madder, malachite, plum, graphite.
const ROOT_COLORS = ['#2646FB', '#FFBB19', '#F23943', '#00AE79', '#9B41EB', '#394763'];
const ROOT_NAMES: Localized[] = [
  { ru: 'кобальт', en: 'cobalt' },
  { ru: 'охра', en: 'ochre' },
  { ru: 'марена', en: 'madder' },
  { ru: 'малахит', en: 'malachite' },
  { ru: 'слива', en: 'plum' },
  { ru: 'графит', en: 'graphite' },
];

const L: Record<string, Localized> = {
  aria: {
    ru: 'Бассейны Ньютона. Стрелки сдвигают вид, плюс и минус меняют масштаб.',
    en: 'Newton basins. Arrow keys pan; plus and minus change zoom.',
  },
  hint: {
    ru: 'Перетаскивайте кольца-корни. Тяните a в формуле, чтобы менять шаг.',
    en: 'Drag the root rings. Drag a in the formula to change the step.',
  },
  rootAria: {
    ru: 'Корень {i} ({name}): {pos}. Стрелки двигают, Delete удаляет.',
    en: 'Root {i} ({name}): {pos}. Arrow keys move; Delete removes.',
  },
  stepLabel: { ru: 'Шаг a', en: 'Step a' },
  stepHint: {
    ru: 'a = 1 — классический метод Ньютона. Меньше — осторожные шаги, больше — перелёты и новые узоры.',
    en: 'a = 1 is classic Newton. Smaller gives cautious steps; larger gives overshoots and new patterns.',
  },
  rootsTitle: { ru: 'Корни многочлена', en: 'Polynomial roots' },
  methodTitle: { ru: 'Метод', en: 'Method' },
  addRoot: { ru: 'Добавить корень', en: 'Add root' },
  removeRoot: { ru: 'Убрать', en: 'Remove' },
  symmetric: { ru: 'Симметрично', en: 'Symmetric' },
  more: { ru: 'Подробнее', en: 'More' },
  rootsCount: { ru: 'Корней', en: 'Roots' },
  stepText: { ru: 'шаг a', en: 'step a' },
  darkPoints: {
    ru: 'Тёмные точки не сошлись к корню за отведённое число шагов.',
    en: 'Dark points did not converge to a root within the step limit.',
  },
};

const rootsCodec: Codec<C[]> = {
  parse: (raw) => {
    const roots = raw.split(';').map((p) => p.split(',').map(Number) as C);
    const ok = roots.length >= 2 && roots.length <= MAX_ROOTS && roots.every((r) => r.length === 2 && r.every((v) => Number.isFinite(v) && Math.abs(v) < 10));
    return ok ? roots : undefined;
  },
  format: (roots) => roots.map(([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`).join(';'),
};
const aCodec = numberCodec(0.2, 1.95, 3);
const DEFAULT_ROOTS = rootsOfUnity(3, 1, Math.PI / 2);

export default function NewtonArtwork({ reducedMotion }: ArtworkProps) {
  void reducedMotion;
  const lang = useLang();
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handlesRef = useRef<HTMLDivElement>(null);
  const gl = useRef<{ gl: WebGL2RenderingContext; prog: Program; vao: WebGLVertexArrayObject; target: ScaledTarget } | null>(null);
  const view = useRef<PlaneView>({ ...HOME });
  const autoFit = useRef(true);
  const dirty = useRef(true);
  const interacting = useRef(false);
  const dragging = useRef<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [roots, setRoots] = useUrlState<C[]>('roots', DEFAULT_ROOTS, rootsCodec);
  const [a, setA] = useUrlState('a', 1, aCodec);
  const rootsRef = useRef(roots);
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    try {
      const ctx = getGL2(canvasRef.current!);
      gl.current = { gl: ctx, prog: createProgram(ctx, FULLSCREEN_VS, NEWTON_FS), vao: createFullscreenTriangle(ctx), target: new ScaledTarget(ctx) };
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    return () => {
      const g = gl.current;
      if (g) {
        g.target.dispose();
        g.gl.deleteProgram(g.prog.program);
        g.gl.deleteVertexArray(g.vao);
      }
      gl.current = null;
    };
  }, []);

  useEffect(() => {
    rootsRef.current = roots;
    dirty.current = true;
  }, [roots, a]);

  usePanZoom(canvasRef, view, {
    minScale: 1e-4,
    maxScale: 20,
    onChange: (active) => {
      autoFit.current = false;
      interacting.current = active;
      dirty.current = true;
    },
  });

  const placeHandles = () => {
    const box = handlesRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    rootsRef.current.forEach(([x, y], i) => {
      const el = box.children[i] as HTMLElement | undefined;
      if (!el) return;
      const [px, py] = planeToScreen(view.current, x, y, w, h);
      el.style.transform = `translate(${px}px, ${py}px)`;
    });
  };

  useFrameLoop(canvasRef, () => {
    const g = gl.current;
    const canvas = canvasRef.current;
    if (!g || !canvas) return;
    if (fitCanvas(canvas, 2)) dirty.current = true;
    if (!dirty.current) return;
    dirty.current = false;
    if (autoFit.current) {
      // Keep all three initial handles inside the usable portrait width.
      view.current.scale = Math.max(HOME.scale, 1.12 * canvas.clientHeight / Math.max(1, canvas.clientWidth));
    }
    const ctx = g.gl;
    const W = ctx.drawingBufferWidth;
    const H = ctx.drawingBufferHeight;
    const low = interacting.current || dragging.current !== null;
    const w = low ? Math.round(W * 0.5) : W;
    const h = low ? Math.round(H * 0.5) : H;
    if (low) g.target.bind(w, h);
    else {
      ctx.bindFramebuffer(ctx.FRAMEBUFFER, null);
      ctx.viewport(0, 0, W, H);
    }
    const r = rootsRef.current;
    const u = g.prog.u;
    ctx.useProgram(g.prog.program);
    ctx.uniform2f(u.u_res, w, h);
    ctx.uniform2f(u.u_center, view.current.cx, view.current.cy);
    ctx.uniform1f(u.u_scale, view.current.scale);
    const flat = new Float32Array(MAX_ROOTS * 2);
    r.forEach(([x, y], i) => flat.set([x, y], i * 2));
    ctx.uniform2fv(u.u_roots, flat);
    ctx.uniform3fv(u.u_colors, flattenColors(ROOT_COLORS, MAX_ROOTS));
    ctx.uniform3f(u.u_paper, ...hexToRgb(themes.infinity.wall));
    ctx.uniform3f(u.u_ink, ...hexToRgb(themes.infinity.ink));
    ctx.uniform1i(u.u_n, r.length);
    ctx.uniform1f(u.u_a, a);
    ctx.uniform1i(u.u_maxIter, a < 0.6 ? 400 : 160);
    ctx.uniform1i(u.u_ss, low || window.devicePixelRatio >= 1.5 ? 1 : 2);
    ctx.bindVertexArray(g.vao);
    ctx.drawArrays(ctx.TRIANGLES, 0, 3);
    if (low) g.target.blitToCanvas();
    placeHandles();
  });

  const updateRoot = (i: number, p: C) => {
    const next = rootsRef.current.slice();
    next[i] = p;
    rootsRef.current = next;
    dirty.current = true;
    setRoots(next);
  };

  const onHandleDown = (i: number) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = i;
    setSelected(i);
  };
  const onHandleMove = (i: number) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (dragging.current !== i) return;
    const r = canvasRef.current!.getBoundingClientRect();
    updateRoot(i, screenToPlane(view.current, e.clientX - r.left, e.clientY - r.top, r.width, r.height));
  };
  const onHandleUp = () => {
    dragging.current = null;
    dirty.current = true;
  };
  const onHandleKey = (i: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = view.current.scale * (e.shiftKey ? 0.1 : 0.02);
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[e.key]) {
      e.preventDefault();
      const [x, y] = rootsRef.current[i];
      updateRoot(i, [x + moves[e.key][0], y + moves[e.key][1]]);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && rootsRef.current.length > 2) {
      e.preventDefault();
      removeRoot(i);
    }
  };

  const addRoot = () => {
    if (roots.length >= MAX_ROOTS) return;
    const angle = roots.length * 2.39996;
    const next: C[] = [...roots, [0.75 * Math.cos(angle), 0.75 * Math.sin(angle)]];
    setRoots(next);
    setSelected(next.length - 1);
  };
  const removeRoot = (i = selected) => {
    if (roots.length <= 2) return;
    const next = roots.filter((_, k) => k !== i);
    setRoots(next);
    setSelected(Math.min(i, next.length - 1));
  };
  const symmetric = () => {
    setRoots(rootsOfUnity(roots.length, 1, Math.PI / 2));
    autoFit.current = true;
    view.current = { ...HOME };
    dirty.current = true;
  };

  const fmtA = (v: number) => formatNumber(v, 2, lang);
  const parseA = (raw: string) => {
    const v = Number(raw.replace(/[\s\u2009\u00a0]/g, '').replace(',', '.'));
    return Number.isFinite(v) ? v : undefined;
  };

  if (error) return <ArtworkError message={error} />;

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" tabIndex={0} aria-label={t(L.aria)} />
      <div className="handles" ref={handlesRef}>
        {roots.map(([x, y], i) => (
          <button
            key={i}
            type="button"
            className="handle"
            data-selected={selected === i}
            style={{ '--c': ROOT_COLORS[i] } as CSSProperties}
            aria-label={t(L.rootAria)
              .replace('{i}', String(i + 1))
              .replace('{name}', t(ROOT_NAMES[i]))
              .replace('{pos}', formatComplex(x, y, 2, lang))}
            onPointerDown={onHandleDown(i)}
            onPointerMove={onHandleMove(i)}
            onPointerUp={onHandleUp}
            onPointerCancel={onHandleUp}
            onKeyDown={onHandleKey(i)}
            onFocus={() => setSelected(i)}
          />
        ))}
      </div>

      <RoomSlot slot="rule">
        <span>z → z − </span>
        <LiveNumber
          value={a}
          min={0.2}
          max={1.95}
          onChange={setA}
          format={fmtA}
          valueText={fmtA}
          parse={parseA}
          label={t(L.stepLabel)}
          step={(v, dir, big) => v + dir * (big ? 0.1 : 0.02)}
          width={4.2}
        />
        <span>·p(z)/p′(z)</span>
      </RoomSlot>

      <RoomSlot slot="hint">{t(L.hint)}</RoomSlot>

      <RoomSlot slot="action">
      <div className="console" role="toolbar" aria-label={t(L.rootsTitle)}>
        <WorkAction disabled={roots.length >= MAX_ROOTS} onClick={addRoot}>
          {t(L.addRoot)}
        </WorkAction>
      </div>
      </RoomSlot>

      <RoomSlot slot="understand">
        <div className="panel__status">
          <div>p(z) = {roots.map((_, i) => `(z − r${'₁₂₃₄₅₆'[i]})`).join('')}</div>
          <div>
            {t(L.rootsCount)}: <strong>{roots.length}</strong>, {t(L.stepText)} = <strong>{fmtA(a)}</strong>
          </div>
          <div>{t(L.darkPoints)}</div>
        </div>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.rootsTitle)}>
          <div className="stage-chip-row">
            <button type="button" className="stage-chip" disabled={roots.length >= MAX_ROOTS} onClick={addRoot}>
              {t(L.addRoot)}
            </button>
            <button type="button" className="stage-chip" disabled={roots.length <= 2} onClick={() => removeRoot()}>
              {t(L.removeRoot)}
            </button>
            <button type="button" className="stage-chip" onClick={symmetric}>
              {t(L.symmetric)}
            </button>
          </div>
        </Group>
        <Group title={t(L.methodTitle)}>
          <Slider label={t(L.stepLabel)} value={a} min={0.2} max={1.95} step={0.01} onChange={setA} format={fmtA} hint={t(L.stepHint)} />
          <div className="actions">
            <ActionButton onClick={() => setA(1)} pressed={Math.abs(a - 1) < 1e-3}>
              a = 1
            </ActionButton>
          </div>
        </Group>
      </RoomSlot>
    </div>
  );
}
