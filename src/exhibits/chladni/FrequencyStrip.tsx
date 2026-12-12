import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import type { Resonance } from './math';

export const EIGHTH_TONE = 2 ** (1 / 48);
export const SEMITONE = 2 ** (1 / 12);

interface Props {
  f: number;
  f2?: number | null;
  min: number;
  max: number;
  resonances: Resonance[];
  onChange: (f: number) => void;
  label: string;
  valueText: (f: number) => string;
  tickLabel: (r: Resonance) => string;
}

/** Full-width logarithmic frequency strip with brass resonance ticks (spec v2 §4.1). */
export function FrequencyStrip({ f, f2, min, max, resonances, onChange, label, valueText, tickLabel }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const toT = (v: number) => Math.log(v / min) / Math.log(max / min);
  const fromT = (t: number) => min * (max / min) ** Math.min(1, Math.max(0, t));
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const dragging = useRef<number | null>(null);

  const setFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = ref.current!.getBoundingClientRect();
    onChange(fromT((e.clientX - r.left) / r.width));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = f * (e.shiftKey ? SEMITONE : EIGHTH_TONE);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = f / (e.shiftKey ? SEMITONE : EIGHTH_TONE);
    else if (e.key === 'PageUp') next = f * SEMITONE;
    else if (e.key === 'PageDown') next = f / SEMITONE;
    else if (e.key === 'Home') next = min;
    else if (e.key === 'End') next = max;
    if (next !== null) {
      e.preventDefault();
      onChange(clamp(next));
    }
  };

  return (
    <div
      ref={ref}
      className="fstrip"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={Math.round(min)}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(f)}
      aria-valuetext={valueText(f)}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragging.current = e.pointerId;
        setFromPointer(e);
      }}
      onPointerMove={(e) => {
        if (dragging.current === e.pointerId) setFromPointer(e);
      }}
      onPointerUp={() => (dragging.current = null)}
      onPointerCancel={() => (dragging.current = null)}
    >
      <span className="fstrip__base" aria-hidden="true" />
      {resonances.map((r) => {
        const size = r.modes.length >= 3 ? 3 : r.modes.length;
        return (
          <span key={r.s} className="fstrip__tick" data-size={size} style={{ left: `${toT(r.f) * 100}%` }} aria-hidden="true">
            {size === 3 ? <span className="fstrip__label">{tickLabel(r)}</span> : null}
          </span>
        );
      })}
      {f2 ? <span className="fstrip__thumb fstrip__thumb--second" style={{ left: `${toT(f2) * 100}%` }} aria-hidden="true" /> : null}
      <span className="fstrip__thumb" style={{ left: `${toT(f) * 100}%` }} aria-hidden="true" />
    </div>
  );
}
