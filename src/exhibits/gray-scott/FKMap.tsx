import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { useT } from '../../i18n/lang';
import { F_RANGE, K_RANGE, presets, saddleNodeK } from './math';

const W = 100;
const H = 72;

const fx = (F: number) => ((F - F_RANGE[0]) / (F_RANGE[1] - F_RANGE[0])) * W;
const ky = (k: number) => H - ((k - K_RANGE[0]) / (K_RANGE[1] - K_RANGE[0])) * H;

const curve = Array.from({ length: 60 }, (_, i) => {
  const F = F_RANGE[0] + ((F_RANGE[1] - F_RANGE[0]) * i) / 59;
  return `${fx(F).toFixed(2)},${ky(saddleNodeK(F)).toFixed(2)}`;
}).join(' ');

interface Props {
  F: number;
  k: number;
  onChange: (F: number, k: number) => void;
  /** Called on click / release so the simulation can cleanly reseed & warm up the chosen pattern. */
  onCommit?: (F: number, k: number) => void;
}

const LABELED_IDS = new Set(['mitosis', 'coral', 'maze', 'stripes']);

/** A plane of the two rule parameters: click or drag to move through all patterns. */
export function FKMap({ F, k, onChange, onCommit }: Props) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const down = useRef(false);
  const lastPicked = useRef<{ F: number; k: number } | null>(null);

  const resolvePoint = (e: PointerEvent, snapPreset: boolean) => {
    const r = ref.current!.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    if (snapPreset) {
      let best: { F: number; k: number; dist: number } | null = null;
      for (const p of presets) {
        const px = fx(p.F) / W;
        const py = ky(p.k) / H;
        const dist = Math.hypot((x - px) * r.width, (y - py) * r.height);
        if (dist < 14 && (!best || dist < best.dist)) {
          best = { F: p.F, k: p.k, dist };
        }
      }
      if (best) return { F: best.F, k: best.k };
    }
    return {
      F: F_RANGE[0] + x * (F_RANGE[1] - F_RANGE[0]),
      k: K_RANGE[0] + (1 - y) * (K_RANGE[1] - K_RANGE[0]),
    };
  };

  const onKey = (e: KeyboardEvent) => {
    const dF = ((F_RANGE[1] - F_RANGE[0]) / 90) * (e.shiftKey ? 5 : 1);
    const dk = ((K_RANGE[1] - K_RANGE[0]) / 50) * (e.shiftKey ? 5 : 1);
    const d: Record<string, [number, number]> = { ArrowLeft: [-dF, 0], ArrowRight: [dF, 0], ArrowUp: [0, dk], ArrowDown: [0, -dk] };
    if (!d[e.key]) return;
    e.preventDefault();
    const nf = Math.min(F_RANGE[1], Math.max(F_RANGE[0], F + d[e.key][0]));
    const nk = Math.min(K_RANGE[1], Math.max(K_RANGE[0], k + d[e.key][1]));
    onChange(nf, nk);
    onCommit?.(nf, nk);
  };

  return (
    <div
      ref={ref}
      className="fkmap"
      role="slider"
      tabIndex={0}
      aria-label={t({ ru: 'Карта параметров F и k', en: 'F and k parameter map' })}
      aria-valuetext={`F = ${F.toFixed(4)}, k = ${k.toFixed(4)}`}
      onKeyDown={onKey}
      onPointerDown={(e) => {
        down.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        const pt = resolvePoint(e, true);
        lastPicked.current = pt;
        onChange(pt.F, pt.k);
      }}
      onPointerMove={(e) => {
        if (!down.current) return;
        const pt = resolvePoint(e, false);
        lastPicked.current = pt;
        onChange(pt.F, pt.k);
      }}
      onPointerUp={(e) => {
        if (!down.current) return;
        down.current = false;
        const pt = lastPicked.current ?? resolvePoint(e, true);
        onCommit?.(pt.F, pt.k);
      }}
      onPointerCancel={() => {
        down.current = false;
      }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <polyline points={curve} className="fkmap__curve" vectorEffect="non-scaling-stroke" />
      </svg>
      {presets.map((p) => (
        <span key={p.id} className="fkmap__preset" aria-hidden="true"
          style={{ left: `${fx(p.F)}%`, top: `${(ky(p.k) / H) * 100}%` }} />
      ))}
      {presets
        .filter((p) => LABELED_IDS.has(p.id))
        .map((p) => (
          <span
            key={p.id}
            className="fkmap__zone"
            data-pattern={p.id}
            style={{ left: `${(fx(p.F) / W) * 100}%`, top: `${(ky(p.k) / H) * 100}%` }}
            aria-hidden="true"
          >
            {t(p.name)}
          </span>
        ))}
      <span className="fkmap__point" style={{ left: `${(fx(F) / W) * 100}%`, top: `${(ky(k) / H) * 100}%` }} aria-hidden="true" />
      <span className="fkmap__axis fkmap__axis--x" aria-hidden="true">
        F →
      </span>
      <span className="fkmap__axis fkmap__axis--y" aria-hidden="true">
        k ↑
      </span>
    </div>
  );
}
