import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { enumCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Text } from '../../i18n/lang';
import { DockTabs } from '../../ui/DockTabs';
import { LiveNumber } from '../../ui/LiveNumber';
import { Group, Toggle } from '../../ui/controls';
import {
  CANCEL_EPS,
  MAX_ROOTS,
  PRESETS,
  filterCanceled,
  type ComplexPoint,
  type DomainPreset,
} from './math';
import { DomainRenderer } from './renderer';

const presetCodec = enumCodec<DomainPreset['id']>(PRESETS.map((p) => p.id));

const HALF_SPAN = 2.15;

const L = {
  presets: { ru: 'Функции', en: 'Functions' },
  nextFn: { ru: 'Следующая функция →', en: 'Next function →' },
  tabGrid: { ru: 'Сетка и точки', en: 'Grid & points' },
  addZero: { ru: '+ Нуль', en: '+ Zero' },
  addPole: { ru: '+ Полюс', en: '+ Pole' },
  more: { ru: 'Ещё', en: 'More' },
  modLines: { ru: 'Изолинии модуля |f| = 2ᵏ', en: 'Modulus contours |f| = 2ᵏ' },
  phaseLines: { ru: 'Изолинии фазы (12 лучей)', en: 'Phase contours (12 rays)' },
  reset: { ru: 'Сбросить точки', en: 'Reset points' },
  removeSelected: { ru: 'Удалить выбранную', en: 'Remove selected' },
  zeroLabel: { ru: 'Нуль', en: 'Zero' },
  poleLabel: { ru: 'Полюс', en: 'Pole' },
  canceled: {
    ru: 'Нуль и полюс совпали — множители сократились, вихрь исчез.',
    en: 'Zero and pole coincided — factors canceled and the vortex vanished.',
  },
  hintRational: {
    ru: 'Тяните чёрную точку (нуль) к кольцу (полюсу) — вихри развернутся и погаснут.',
    en: 'Drag the ink dot (zero) onto an ink ring (pole) — the vortices unwind and vanish.',
  },
  hintFormula: {
    ru: 'Оттенок — фаза arg f(z), светлота — логарифм модуля log|f(z)|.',
    en: 'Hue shows phase arg f(z); lightness shows log modulus log|f(z)|.',
  },
  groupContours: { ru: 'Карта и сетка', en: 'Atlas grid' },
  groupRoots: { ru: 'Нули и полюса', en: 'Zeros & poles' },
  legend: {
    ru: '● нуль (тёмная воронка, обход +1) · ○ полюс (светлый пик, обход −1)',
    en: '● zero (dark sink, winding +1) · ○ pole (bright peak, winding −1)',
  },
  webglErr: {
    ru: 'Этому экспонату нужен WebGL2. В этом браузере он недоступен.',
    en: 'This exhibit requires WebGL2, which is unavailable in this browser.',
  },
} as const satisfies Record<string, Text>;

type Selection = { kind: 'zero' | 'pole'; index: number };

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function computePlate(w: number, h: number, sideOpen: boolean): [number, number, number, number] {
  const z = compositionZone(w, h, sideOpen);
  const padX = Math.max(14, w * 0.04);
  const padY = Math.max(12, h * 0.04);
  const x0 = Math.max(z.x, padX);
  const x1 = Math.min(z.x + z.w, w - padX);
  const y0 = Math.max(z.y, padY);
  const y1 = Math.min(z.y + z.h, h - padY);
  // Keep a generous balanced atlas proportion (up to 4:3 or square-ish)
  const availW = Math.max(120, x1 - x0);
  const availH = Math.max(120, y1 - y0);
  const maxW = Math.min(availW, availH * 1.48);
  const cx = (x0 + x1) * 0.5;
  const cy = (y0 + y1) * 0.5;
  return [cx - maxW * 0.5, cy - availH * 0.5, cx + maxW * 0.5, cy + availH * 0.5];
}

export default function DomainColoring() {
  const t = useT();
  const lang = useLang();
  const room = useRoom();

  const [presetId, setPresetId] = useUrlState<DomainPreset['id']>('p', 'rational', presetCodec);
  const preset = useMemo(() => PRESETS.find((p) => p.id === presetId) ?? PRESETS[0], [presetId]);
  const sideOpen = room.sheet !== null;

  const [zeros, setZeros] = useState<ComplexPoint[]>(() => preset.zeros.map((p) => ({ ...p })));
  const [poles, setPoles] = useState<ComplexPoint[]>(() => preset.poles.map((p) => ({ ...p })));
  const [scale, setScale] = useState(preset.scale);
  const [selected, setSelected] = useState<Selection | null>(() =>
    preset.zeros.length > 0 ? { kind: 'zero', index: 0 } : preset.poles.length > 0 ? { kind: 'pole', index: 0 } : null,
  );
  const [modLines, setModLines] = useState(true);
  const [phaseLines, setPhaseLines] = useState(true);
  const [dockTab, setDockTab] = useState<'fn' | 'grid'>('fn');
  const [err, setErr] = useState<string | null>(null);

  const prevPresetRef = useRef(preset.id);
  if (prevPresetRef.current !== preset.id) {
    prevPresetRef.current = preset.id;
    setZeros(preset.zeros.map((p) => ({ ...p })));
    setPoles(preset.poles.map((p) => ({ ...p })));
    setScale(preset.scale);
    setSelected(
      preset.zeros.length > 0 ? { kind: 'zero', index: 0 } : preset.poles.length > 0 ? { kind: 'pole', index: 0 } : null,
    );
  }

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<DomainRenderer | null>(null);
  const [size, setSize] = useState<[number, number]>([1200, 800]);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const sync = () => setSize([c.clientWidth || 1200, c.clientHeight || 800]);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);
  const [cssW, cssH] = size;

  const plate = useMemo<[number, number, number, number]>(
    () => computePlate(Math.max(300, cssW), Math.max(300, cssH), sideOpen),
    [cssW, cssH, sideOpen],
  );

  // Filter exact/near-exact zero–pole cancellations so matching handles vanish smoothly
  const clean = useMemo(() => filterCanceled(zeros, poles, CANCEL_EPS), [zeros, poles]);

  // Initialize WebGL2 renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const r = new DomainRenderer(canvas);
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

  // Render whenever state or viewport changes
  useEffect(() => {
    const r = rendererRef.current;
    if (!r || cssW <= 0 || cssH <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    r.render({
      width: cssW,
      height: cssH,
      dpr,
      plate,
      center: [0, 0],
      halfSpan: HALF_SPAN,
      mode: preset.mode,
      scale,
      zeros: clean.zeros,
      poles: clean.poles,
      modLines,
      phaseLines,
    });
  }, [cssW, cssH, plate, preset.mode, scale, clean, modLines, phaseLines]);

  const plateCenterX = (plate[0] + plate[2]) * 0.5;
  const plateCenterY = (plate[1] + plate[3]) * 0.5;
  const plateHalfH = Math.max(1, (plate[3] - plate[1]) * 0.5);
  const pxPerUnit = plateHalfH / HALF_SPAN;

  const worldToScreen = (pt: ComplexPoint): [number, number] => [
    plateCenterX + pt.x * pxPerUnit,
    plateCenterY - pt.y * pxPerUnit,
  ];

  const screenToWorld = (sx: number, sy: number): ComplexPoint => {
    const halfW = ((plate[2] - plate[0]) * 0.5) / pxPerUnit;
    return {
      x: clamp((sx - plateCenterX) / pxPerUnit, -halfW + 0.08, halfW - 0.08),
      y: clamp((plateCenterY - sy) / pxPerUnit, -HALF_SPAN + 0.08, HALF_SPAN - 0.08),
    };
  };

  const updatePoint = (kind: 'zero' | 'pole', idx: number, pt: ComplexPoint) => {
    if (kind === 'zero') {
      setZeros((prev) => prev.map((p, i) => (i === idx ? pt : p)));
    } else {
      setPoles((prev) => prev.map((p, i) => (i === idx ? pt : p)));
    }
  };

  const startDrag = (kind: 'zero' | 'pole', idx: number, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    setSelected({ kind, index: idx });

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();

    const onMove = (ev: PointerEvent) => {
      const pt = screenToWorld(ev.clientX - rect.left, ev.clientY - rect.top);
      // Gentle magnetic snap onto a matching opposite handle within CANCEL_EPS so cancellation is effortless
      const opp = kind === 'zero' ? poles : zeros;
      for (const other of opp) {
        if (Math.hypot(pt.x - other.x, pt.y - other.y) < 0.09) {
          updatePoint(kind, idx, { x: other.x, y: other.y });
          return;
        }
      }
      updatePoint(kind, idx, pt);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const nudgePoint = (kind: 'zero' | 'pole', idx: number, e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.2 : 0.05;
    const list = kind === 'zero' ? zeros : poles;
    const cur = list[idx];
    if (!cur) return;
    let dx = 0, dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = step;
    else if (e.key === 'ArrowDown') dy = -step;
    else return;
    e.preventDefault();
    updatePoint(kind, idx, { x: clamp(cur.x + dx, -3, 3), y: clamp(cur.y + dy, -2, 2) });
  };

  const addPoint = (kind: 'zero' | 'pole') => {
    if (preset.mode !== 'rational') {
      setPresetId('rational');
      return;
    }
    if (kind === 'zero' && zeros.length < MAX_ROOTS) {
      const angle = (zeros.length + 1) * 1.3;
      const pt = { x: Number((0.65 * Math.cos(angle)).toFixed(2)), y: Number((0.65 * Math.sin(angle)).toFixed(2)) };
      setZeros((z) => [...z, pt]);
      setSelected({ kind: 'zero', index: zeros.length });
    } else if (kind === 'pole' && poles.length < MAX_ROOTS) {
      const angle = (poles.length + 2) * 1.1;
      const pt = { x: Number((0.95 * Math.cos(angle)).toFixed(2)), y: Number((0.75 * Math.sin(angle)).toFixed(2)) };
      setPoles((p) => [...p, pt]);
      setSelected({ kind: 'pole', index: poles.length });
    }
  };

  const removeSelected = () => {
    if (!selected) return;
    if (selected.kind === 'zero' && zeros.length > 0) {
      setZeros((prev) => prev.filter((_, i) => i !== selected.index));
      setSelected(null);
    } else if (selected.kind === 'pole' && poles.length > 0) {
      setPoles((prev) => prev.filter((_, i) => i !== selected.index));
      setSelected(null);
    }
  };

  const resetPoints = () => {
    setZeros(preset.zeros.map((p) => ({ ...p })));
    setPoles(preset.poles.map((p) => ({ ...p })));
    setScale(preset.scale);
  };

  // Resolve active point for the living formula readout
  const activePt: { kind: 'zero' | 'pole'; index: number; pt: ComplexPoint } | null = useMemo(() => {
    if (preset.mode !== 'rational') return null;
    if (selected) {
      const arr = selected.kind === 'zero' ? zeros : poles;
      if (arr[selected.index]) return { ...selected, pt: arr[selected.index] };
    }
    if (zeros.length > 0) return { kind: 'zero', index: 0, pt: zeros[0] };
    if (poles.length > 0) return { kind: 'pole', index: 0, pt: poles[0] };
    return null;
  }, [preset.mode, selected, zeros, poles]);

  const hintText =
    preset.mode !== 'rational'
      ? t(L.hintFormula)
      : clean.canceledCount > 0
        ? t(L.canceled)
        : t(L.hintRational);

  const fmtSign = (v: number) => (v >= 0 ? '+ ' : '− ');

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" aria-label="Complex domain coloring atlas" />

      {err ? <p className="panel__status" style={{ position: 'absolute', inset: '50% auto auto 50%', transform: 'translate(-50%,-50%)' }}>{err}</p> : null}

      {/* Draggable ink dot (zero) and ink ring (pole) handles */}
      {preset.mode === 'rational' && cssW > 0 ? (
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} aria-label={t(L.groupRoots)}>
          {zeros.map((pt, i) => {
            const [sx, sy] = worldToScreen(pt);
            const isSel = activePt?.kind === 'zero' && activePt.index === i;
            return (
              <button
                key={`z-${i}`}
                type="button"
                className="handle"
                aria-label={`${t(L.zeroLabel)} a${i + 1}`}
                onPointerDown={(e) => startDrag('zero', i, e)}
                onKeyDown={(e) => nudgePoint('zero', i, e)}
                style={{
                  position: 'absolute',
                  left: `${sx}px`,
                  top: `${sy}px`,
                  width: 32,
                  height: 32,
                  marginLeft: -16,
                  marginTop: -16,
                  padding: 0,
                  border: 'none',
                  background: 'transparent',
                  cursor: 'grab',
                  display: 'grid',
                  placeItems: 'center',
                  pointerEvents: 'auto',
                  touchAction: 'none',
                }}
              >
                <span
                  style={{
                    width: isSel ? 13 : 11,
                    height: isSel ? 13 : 11,
                    borderRadius: '50%',
                    background: '#15171D',
                    border: '2px solid #EDEFEB',
                    boxShadow: isSel ? '0 0 0 2px #15171D' : '0 1px 3px rgba(21,23,29,0.28)',
                    transition: 'width 120ms, height 120ms',
                  }}
                />
              </button>
            );
          })}
          {poles.map((pt, i) => {
            const [sx, sy] = worldToScreen(pt);
            const isSel = activePt?.kind === 'pole' && activePt.index === i;
            return (
              <button
                key={`p-${i}`}
                type="button"
                aria-label={`${t(L.poleLabel)} b${i + 1}`}
                onPointerDown={(e) => startDrag('pole', i, e)}
                onKeyDown={(e) => nudgePoint('pole', i, e)}
                style={{
                  position: 'absolute',
                  left: `${sx}px`,
                  top: `${sy}px`,
                  width: 32,
                  height: 32,
                  marginLeft: -16,
                  marginTop: -16,
                  padding: 0,
                  border: 'none',
                  background: 'transparent',
                  cursor: 'grab',
                  display: 'grid',
                  placeItems: 'center',
                  pointerEvents: 'auto',
                  touchAction: 'none',
                }}
              >
                <span
                  style={{
                    width: isSel ? 15 : 13,
                    height: isSel ? 15 : 13,
                    borderRadius: '50%',
                    background: '#EDEFEB',
                    border: '2.5px solid #15171D',
                    boxShadow: isSel ? '0 0 0 2px #8C9BFF' : '0 1px 3px rgba(21,23,29,0.22)',
                    transition: 'width 120ms, height 120ms',
                  }}
                />
              </button>
            );
          })}
        </div>
      ) : null}

      <RoomSlot slot="rule">
        {preset.mode === 'rational' ? (
          <span className="hlabel__formula">
            f(z) = ∏(z − a<sub>i</sub>) / ∏(z − b<sub>j</sub>)
            {activePt ? (
              <span className="hlabel__meta">
                {' · '}
                {activePt.kind === 'zero' ? 'a' : 'b'}
                <sub>{activePt.index + 1}</sub> ={' '}
                <LiveNumber
                  value={activePt.pt.x}
                  min={-2.8}
                  max={2.8}
                  step={(v, dir, big) => clamp(v + dir * (big ? 0.1 : 0.02), -2.8, 2.8)}
                  width={4}
                  label="Re"
                  onChange={(v) => updatePoint(activePt.kind, activePt.index, { x: v, y: activePt.pt.y })}
                  format={(v) => formatNumber(v, 2, lang)}
                />{' '}
                {fmtSign(activePt.pt.y)}
                <LiveNumber
                  value={Math.abs(activePt.pt.y)}
                  min={0}
                  max={2}
                  step={(v, dir, big) => clamp(v + dir * (big ? 0.1 : 0.02), 0, 2)}
                  width={4}
                  label="Im"
                  onChange={(v) =>
                    updatePoint(activePt.kind, activePt.index, {
                      x: activePt.pt.x,
                      y: (activePt.pt.y < 0 ? -1 : 1) * v,
                    })
                  }
                  format={(v) => formatNumber(v, 2, lang)}
                />
                i
              </span>
            ) : null}
          </span>
        ) : (
          <span className="hlabel__formula">
            f(z) = {preset.mode}(
            <LiveNumber
              value={scale}
              min={0.3}
              max={3}
              step={(v, dir, big) => clamp(v + dir * (big ? 0.2 : 0.05), 0.3, 3)}
              width={4}
              label="k"
              onChange={setScale}
              format={(v) => formatNumber(v, 2, lang)}
            />
            ·z)
          </span>
        )}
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
          {t(L.nextFn)}
        </button>
      </div>
      </RoomSlot>

      <RoomSlot slot="understand">
        <p className="panel__status">{t(L.legend)}</p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <DockTabs
          value={dockTab}
          onChange={setDockTab}
          tabs={[
            { id: 'fn', label: t(L.presets) },
            { id: 'grid', label: t(L.tabGrid) },
          ]}
        />
        {dockTab === 'fn' ? (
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
        ) : (
          <Group title={t(L.groupContours)}>
            <Toggle label={t(L.modLines)} checked={modLines} onChange={setModLines} />
            <Toggle label={t(L.phaseLines)} checked={phaseLines} onChange={setPhaseLines} />
            {preset.mode === 'rational' ? (
              <>
                <div className="stage-chip-row">
                  <button type="button" className="stage-chip" disabled={zeros.length >= MAX_ROOTS} onClick={() => addPoint('zero')}>
                    {t(L.addZero)}
                  </button>
                  <button type="button" className="stage-chip" disabled={poles.length >= MAX_ROOTS} onClick={() => addPoint('pole')}>
                    {t(L.addPole)}
                  </button>
                </div>
                <div className="stage-chip-row">
                  <button type="button" className="stage-chip" onClick={resetPoints}>
                    {t(L.reset)}
                  </button>
                  <button type="button" className="stage-chip" disabled={!selected} onClick={removeSelected}>
                    {t(L.removeSelected)}
                  </button>
                </div>
              </>
            ) : null}
          </Group>
        )}
      </RoomSlot>
    </div>
  );
}
