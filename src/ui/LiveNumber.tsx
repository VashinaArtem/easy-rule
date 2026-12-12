import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '../i18n/lang';
import { S } from '../i18n/strings';

export interface LiveTick {
  value: number;
  /** 1 short, 2 medium, 3 long. */
  size: 1 | 2 | 3;
}

interface LiveNumberProps {
  value: number;
  min: number;
  max: number;
  scale?: 'linear' | 'log';
  onChange: (v: number) => void;
  /** Text shown in the formula; keep its width stable (tabular digits). */
  format: (v: number) => string;
  /** Accessible name, e.g. "Frequency". */
  label: string;
  valueText?: (v: number) => string;
  /** Keyboard step: returns the next value for direction ±1, `big` with Shift or PageUp/Down. */
  step?: (v: number, dir: 1 | -1, big: boolean) => number;
  /** Parses typed input; return undefined to reject. */
  parse?: (raw: string) => number | undefined;
  ticks?: LiveTick[];
  /** Width reserved for the number, in ch. */
  width?: number;
}

const HOLD_MS = 200;
const DRAG_PX_PER_RANGE = 520;

/**
 * A number inside a formula that is also its control (spec v2 §3.6):
 * drag horizontally with a mouse; on touch, press and hold to get a scale under the finger;
 * tap or Enter to type a value; arrow keys step.
 */
export function LiveNumber({ value, min, max, scale = 'linear', onChange, format, label, valueText, step, parse, ticks, width }: LiveNumberProps) {
  const translate = useT();
  const toT = (v: number) => (scale === 'log' ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min));
  const fromT = (t: number) => {
    const c = Math.min(1, Math.max(0, t));
    return scale === 'log' ? min * (max / min) ** c : min + c * (max - min);
  };
  const clamp = (v: number) => Math.min(max, Math.max(min, v));

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [scrub, setScrub] = useState<{ x: number; y: number } | null>(null);
  const [active, setActive] = useState(false);
  const drag = useRef<{ id: number; x0: number; t0: number; touch: boolean; held: boolean; moved: boolean; timer: number } | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  const scaleBar = useRef<{ left: number; width: number } | null>(null);

  useEffect(() => () => window.clearTimeout(drag.current?.timer), []);

  const defaultStep = (v: number, dir: 1 | -1, big: boolean) => fromT(toT(v) + dir * (big ? 0.05 : 0.005));
  const doStep = step ?? defaultStep;

  const onPointerDown = (e: PointerEvent<HTMLSpanElement>) => {
    if (editing) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const touch = e.pointerType !== 'mouse';
    const d = { id: e.pointerId, x0: e.clientX, t0: toT(value), touch, held: !touch, moved: false, timer: 0 };
    drag.current = d;
    setActive(true);
    if (touch) {
      d.timer = window.setTimeout(() => {
        d.held = true;
        const w = Math.min(window.innerWidth - 32, 560);
        const left = Math.min(window.innerWidth - 16 - w, Math.max(16, e.clientX - d.t0 * w));
        scaleBar.current = { left, width: w };
        const r = ref.current!.getBoundingClientRect();
        setScrub({ x: e.clientX, y: r.top });
        navigator.vibrate?.(8);
      }, HOLD_MS);
    }
  };

  const onPointerMove = (e: PointerEvent<HTMLSpanElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0;
    if (Math.abs(dx) > 3) d.moved = true;
    if (!d.held) {
      // A touch that moves before the hold is a page gesture, not a scrub.
      if (d.touch && d.moved) {
        window.clearTimeout(d.timer);
        drag.current = null;
        setActive(false);
      }
      return;
    }
    e.preventDefault();
    if (d.touch && scaleBar.current) {
      const b = scaleBar.current;
      onChange(fromT((e.clientX - b.left) / b.width));
      setScrub((s) => (s ? { ...s, x: e.clientX } : s));
    } else {
      const fine = e.shiftKey ? 0.2 : e.altKey ? 4 : 1;
      onChange(fromT(d.t0 + (dx / DRAG_PX_PER_RANGE) * fine));
    }
  };

  const end = (e: PointerEvent<HTMLSpanElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    window.clearTimeout(d.timer);
    drag.current = null;
    setActive(false);
    setScrub(null);
    if (!d.moved && !(d.touch && d.held)) startEdit();
  };

  const startEdit = () => {
    setDraft(format(value));
    setEditing(true);
  };

  const commit = () => {
    const raw = draft.trim();
    const parsed = parse ? parse(raw) : Number(raw.replace(',', '.').replace(/[^\d.+-]/g, ''));
    if (parsed !== undefined && Number.isFinite(parsed)) onChange(clamp(parsed));
    setEditing(false);
    requestAnimationFrame(() => ref.current?.focus());
  };

  const onKeyDown = (e: KeyboardEvent<HTMLSpanElement>) => {
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = doStep(value, 1, e.shiftKey);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = doStep(value, -1, e.shiftKey);
    else if (e.key === 'PageUp') next = doStep(value, 1, true);
    else if (e.key === 'PageDown') next = doStep(value, -1, true);
    else if (e.key === 'Home') next = min;
    else if (e.key === 'End') next = max;
    else if (e.key === 'Enter') {
      e.preventDefault();
      startEdit();
      return;
    }
    if (next !== null) {
      e.preventDefault();
      onChange(clamp(next));
    }
  };

  if (editing) {
    return (
      <input
        className="live-number__input num"
        aria-label={label}
        autoFocus
        inputMode="decimal"
        value={draft}
        style={{ width: `${(width ?? 6) + 1}ch` }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') {
            setEditing(false);
            requestAnimationFrame(() => ref.current?.focus());
          }
        }}
      />
    );
  }

  const t = toT(value);
  return (
    <>
      <span
        ref={ref}
        className="live-number num"
        data-active={active}
        role="slider"
        tabIndex={0}
        title={translate(S.liveNumberTitle)}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(value.toFixed(4))}
        aria-valuetext={valueText ? valueText(value) : format(value)}
        style={width ? { minWidth: `${width}ch` } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={onKeyDown}
        onDoubleClick={startEdit}
      >
        {format(value)}
      </span>
      {scrub && scaleBar.current
        ? createPortal(
            <div className="live-scale" style={{ left: scaleBar.current.left, width: scaleBar.current.width, top: scrub.y - 64 }} aria-hidden="true">
              {ticks?.map((k, i) => (
                <span key={i} className="live-scale__tick" data-size={k.size} style={{ left: `${toT(k.value) * 100}%` }} />
              ))}
              <span className="live-scale__thumb" style={{ left: `${t * 100}%` }} />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
