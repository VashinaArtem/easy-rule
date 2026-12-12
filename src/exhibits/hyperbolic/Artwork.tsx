import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { intCodec, useUrlState } from '../../hooks/useUrlState';
import { useT, type Text } from '../../i18n/lang';
import { LiveNumber } from '../../ui/LiveNumber';
import { ActionButton, Group, Toggle } from '../../ui/controls';
import {
  IDENTITY_MOBIUS,
  PRESETS,
  applyMobius,
  composeMobius,
  foldToFundamental,
  isHyperbolic,
  tilingGeometry,
  type Mobius,
} from './math';
import { HyperbolicRenderer } from './renderer';

const pCodec = intCodec(3, 12);
const qCodec = intCodec(3, 12);

const L = {
  presets: { ru: 'Мозаики', en: 'Tilings' },
  nextPreset: { ru: 'Следующая мозаика →', en: 'Next tiling →' },
  center: { ru: 'В центр', en: 'Center' },
  more: { ru: 'Ещё', en: 'More' },
  showEdges: { ru: 'Выделять границы многоугольников', en: 'Emphasize polygon edges' },
  hint: {
    ru: 'Тяните диск или нажмите на крошечную плитку у края — она приплывёт в центр и станет такого же размера.',
    en: 'Drag the disk or tap a tiny tile near the rim — it glides to the center at the exact same size.',
  },
  groupExplore: { ru: 'Отображение', en: 'Display' },
  angleSum: {
    ru: 'Угол многоугольника: {deg}° (в евклидовой плоскости было бы {euc}°)',
    en: 'Polygon angle: {deg}° (Euclidean would be {euc}°)',
  },
  webglErr: {
    ru: 'Этому экспонату нужен WebGL2. В этом браузере он недоступен.',
    en: 'This exhibit requires WebGL2, which is unavailable in this browser.',
  },
} as const satisfies Record<string, Text>;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export default function HyperbolicPlane() {
  const t = useT();
  const room = useRoom();
  const sideOpen = room.sheet !== null;

  const [p, setP] = useUrlState('p', 7, pCodec);
  const [q, setQ] = useUrlState('q', 3, qCodec);
  const [showEdges, setShowEdges] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  // Guarantee (p - 2)(q - 2) > 4 even if URL had Euclidean/spherical numbers
  const validPair = useMemo<[number, number]>(() => {
    if (isHyperbolic(p, q)) return [p, q];
    // Bump q up until hyperbolic
    let nq = q;
    while (!isHyperbolic(p, nq) && nq < 12) nq++;
    return isHyperbolic(p, nq) ? [p, nq] : [7, 3];
  }, [p, q]);

  const geom = useMemo(() => tilingGeometry(validPair[0], validPair[1]), [validPair]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<HyperbolicRenderer | null>(null);
  const [size, setSize] = useState<[number, number]>([1200, 800]);

  const mobRef = useRef<Mobius>({ ...IDENTITY_MOBIUS });
  const tweenRef = useRef<{ from: Mobius; to: Mobius; t0: number; dur: number } | null>(null);
  const [renderTick, setRenderTick] = useState(0);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const sync = () => setSize([c.clientWidth || 1200, c.clientHeight || 800]);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    try {
      const r = new HyperbolicRenderer(c);
      rendererRef.current = r;
      setErr(null);
      return () => {
        r.destroy();
        rendererRef.current = null;
      };
    } catch {
      setErr(t(L.webglErr));
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Compute porcelain disk center and radius inside the composition zone
  const disk = useMemo(() => {
    const [W, H] = size;
    const z = compositionZone(W, H, sideOpen);
    const radius = Math.min(z.w, z.h) * 0.43;
    return { cx: z.x + z.w * 0.5, cy: z.y + z.h * 0.5, radius };
  }, [size, sideOpen]);

  // Render & smooth glide tween loop
  useEffect(() => {
    let raf = 0;
    const draw = (now: number) => {
      const r = rendererRef.current;
      if (!r || size[0] <= 0) return;

      let keepGoing = false;
      const tw = tweenRef.current;
      if (tw) {
        const u = clamp((now - tw.t0) / tw.dur, 0, 1);
        const e = 1 - Math.pow(1 - u, 3);
        let dTheta = tw.to.theta - tw.from.theta;
        while (dTheta > Math.PI) dTheta -= Math.PI * 2;
        while (dTheta < -Math.PI) dTheta += Math.PI * 2;
        mobRef.current = {
          ax: tw.from.ax + (tw.to.ax - tw.from.ax) * e,
          ay: tw.from.ay + (tw.to.ay - tw.from.ay) * e,
          theta: tw.from.theta + dTheta * e,
        };
        if (u >= 1) tweenRef.current = null;
        else keepGoing = true;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      r.render({
        width: size[0],
        height: size[1],
        dpr,
        center: [disk.cx, disk.cy],
        radius: disk.radius,
        mobius: mobRef.current,
        geom,
        showEdges,
      });

      if (keepGoing) raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size, disk, geom, showEdges, renderTick]);

  // Pointer drag (hyperbolic Möbius translation) & tap-to-center tile
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let activeId: number | null = null;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let prevW: { x: number; y: number } | null = null;

    const toDisk = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        x: (sx - disk.cx) / disk.radius,
        y: -(sy - disk.cy) / disk.radius,
      };
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const w = toDisk(e.clientX, e.clientY);
      if (Math.hypot(w.x, w.y) >= 0.985) return;
      canvas.setPointerCapture(e.pointerId);
      tweenRef.current = null;
      activeId = e.pointerId;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      prevW = w;
    };

    const onMove = (e: PointerEvent) => {
      if (activeId !== e.pointerId || !prevW) return;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 4) moved = true;
      const curW = toDisk(e.clientX, e.clientY);
      const rCur = Math.hypot(curW.x, curW.y);
      const safeCur = rCur > 0.94 ? { x: (curW.x / rCur) * 0.94, y: (curW.y / rCur) * 0.94 } : curW;

      // Move point `prevW` to `safeCur`: screen -> canonical applies delta^{-1}
      // Compute hyperbolic shift delta sending safeCur -> prevW
      const dx = safeCur.x - prevW.x;
      const dy = safeCur.y - prevW.y;
      const stepMag = Math.hypot(dx, dy);
      if (stepMag > 1e-4) {
        // Hyperbolic translation by (-dx, -dy) in local tangent space, clamped safely
        const scale = Math.min(1, 0.35 / stepMag);
        const shift: Mobius = { ax: -dx * scale, ay: -dy * scale, theta: 0 };
        mobRef.current = composeMobius(mobRef.current, shift);
        prevW = safeCur;
        setRenderTick((k) => k + 1);
      }
    };

    const onUp = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      activeId = null;
      prevW = null;
      if (!moved) {
        const w = toDisk(e.clientX, e.clientY);
        if (Math.hypot(w.x, w.y) < 0.97) {
          // Find the exact p-gon center containing the tapped point and glide it to the origin
          const canonical = applyMobius(mobRef.current, w);
          const { tileCenter } = foldToFundamental(canonical, geom);
          // We want M_new(0) = tileCenter. Since M(0) = -e^{i*theta} * a, setting a = -tileCenter, theta = 0 gives M_new(0) = tileCenter!
          const target: Mobius = {
            ax: -tileCenter.x,
            ay: -tileCenter.y,
            theta: 0,
          };
          // Re-express current M with minimal angle drift
          tweenRef.current = {
            from: { ...mobRef.current },
            to: target,
            t0: performance.now(),
            dur: 560,
          };
          setRenderTick((k) => k + 1);
        }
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
  }, [disk, geom]);

  const recenter = () => {
    tweenRef.current = {
      from: { ...mobRef.current },
      to: { ...IDENTITY_MOBIUS },
      t0: performance.now(),
      dur: 520,
    };
    setRenderTick((k) => k + 1);
  };

  const setPValid = (nextP: number) => {
    const np = clamp(Math.round(nextP), 3, 12);
    let nq = validPair[1];
    while (!isHyperbolic(np, nq) && nq < 12) nq++;
    setP(np);
    if (nq !== validPair[1]) setQ(nq);
  };

  const setQValid = (nextQ: number) => {
    const nq = clamp(Math.round(nextQ), 3, 12);
    let np = validPair[0];
    while (!isHyperbolic(np, nq) && np < 12) np++;
    setQ(nq);
    if (np !== validPair[0]) setP(np);
  };

  const hypDeg = Math.round(360 / validPair[1]);
  const eucDeg = Math.round(((validPair[0] - 2) * 180) / validPair[0]);

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" aria-label="Poincaré disk hyperbolic tiling" />

      {err ? <p className="panel__status" style={{ position: 'absolute', inset: '50% auto auto 50%', transform: 'translate(-50%,-50%)' }}>{err}</p> : null}

      <RoomSlot slot="rule">
        <span className="hlabel__formula">
          {'{'}
          <LiveNumber
            value={validPair[0]}
            min={3}
            max={12}
            step={(v, dir) => clamp(Math.round(v) + dir, 3, 12)}
            width={2}
            label="p"
            onChange={setPValid}
            format={(v) => String(Math.round(v))}
          />
          {', '}
          <LiveNumber
            value={validPair[1]}
            min={3}
            max={12}
            step={(v, dir) => clamp(Math.round(v) + dir, 3, 12)}
            width={2}
            label="q"
            onChange={setQValid}
            format={(v) => String(Math.round(v))}
          />
          {'}'}
          <span className="hlabel__meta">{' · '}K = −1</span>
        </span>
      </RoomSlot>

      <RoomSlot slot="hint">{t(L.hint)}</RoomSlot>

      <RoomSlot slot="action">
      <div className="console" role="toolbar" aria-label={t(L.presets)}>
        <button
          type="button"
          className="hbtn hbtn--primary"
          onClick={() => {
            const idx = Math.max(
              0,
              PRESETS.findIndex((pr) => pr.p === validPair[0] && pr.q === validPair[1]),
            );
            const next = PRESETS[(idx + 1) % PRESETS.length];
            setP(next.p);
            setQ(next.q);
            recenter();
          }}
        >
          {t(L.nextPreset)}
        </button>
      </div>
      </RoomSlot>

      <RoomSlot slot="understand">
        <p className="panel__status">
          {t(L.angleSum).replace('{deg}', String(hypDeg)).replace('{euc}', String(eucDeg))}
        </p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.presets)}>
          <div className="mode-list">
            {PRESETS.map((pr) => (
              <button
                key={pr.id}
                type="button"
                className="mode-card"
                aria-pressed={validPair[0] === pr.p && validPair[1] === pr.q}
                onClick={() => {
                  setP(pr.p);
                  setQ(pr.q);
                  recenter();
                }}
              >
                <span className="mode-card__title">{t(pr.name)}</span>
                <span className="mode-card__note">{t(pr.note)}</span>
              </button>
            ))}
          </div>
          <div className="actions">
            <ActionButton onClick={recenter}>{t(L.center)}</ActionButton>
          </div>
        </Group>
        <Group title={t(L.groupExplore)}>
          <Toggle label={t(L.showEdges)} checked={showEdges} onChange={setShowEdges} />
        </Group>
      </RoomSlot>
    </div>
  );
}
