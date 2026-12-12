import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { enumCodec, numberCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Text } from '../../i18n/lang';
import { S } from '../../i18n/strings';
import { LiveNumber } from '../../ui/LiveNumber';
import { StageWidget } from '../../ui/StageWidget';
import { ActionButton, ArtworkError, Choice, Group, Slider, Toggle } from '../../ui/controls';
import { EBRU_PIGMENTS } from './math';
import { FluidSimulation, type FluidLook, type FluidPresetId } from './simulation';

interface PresetSpec {
  id: FluidPresetId;
  name: { ru: string; en: string };
  note: { ru: string; en: string };
  look: FluidLook;
  viscosity: number;
}

const PRESETS: readonly PresetSpec[] = [
  {
    id: 'peacock',
    name: { ru: 'Павлиний хвост', en: 'Peacock marbling' },
    note: { ru: 'эбру на бумаге · прочёсанный гребнем', en: 'ebru on paper · combed drops' },
    look: 'ebru',
    viscosity: 0.0012,
  },
  {
    id: 'ink',
    name: { ru: 'Чернила в воде', en: 'Ink in depth' },
    note: { ru: 'глубина · светящиеся струи', en: 'deep water · luminous currents' },
    look: 'ink',
    viscosity: 0.0005,
  },
  {
    id: 'battal',
    name: { ru: 'Капли эбру', en: 'Battal drops' },
    note: { ru: 'готово под первый взмах гребня', en: 'ready for the first comb stroke' },
    look: 'ebru',
    viscosity: 0.0014,
  },
];

const presetCodec = enumCodec<FluidPresetId>(['peacock', 'ink', 'battal']);
const lookCodec = enumCodec<FluidLook>(['ebru', 'ink']);
const viscCodec = numberCodec(0.0001, 0.01, 4);

const L = {
  presets: { ru: 'Пресеты', en: 'Presets' },
  comb: { ru: 'Гребень', en: 'Comb' },
  pullPrintShort: { ru: 'Оттиск', en: 'Save PNG' },
  paletteTitle: { ru: 'Палитра и вода', en: 'Pigments & basin' },
  paletteChip: { ru: 'Цвета', en: 'Colors' },
  lookLabel: { ru: 'Материал', en: 'Medium' },
  lookEbru: { ru: 'Эбру', en: 'Ebru' },
  lookInk: { ru: 'Вода', en: 'Deep water' },
  pigmentLabel: { ru: 'Пигмент', en: 'Pigment' },
  brushSize: { ru: 'Размер кисти', en: 'Brush size' },
  fadeLabel: { ru: 'Постепенное затухание красителя', en: 'Gradual dye fade' },
  pullPrint: { ru: 'Снять оттиск (PNG)', en: 'Pull print (PNG)' },
  clear: { ru: 'Очистить', en: 'Clear' },
  viscLabel: { ru: 'вязкость ν', en: 'viscosity ν' },
  hintBrush: {
    ru: 'Нажмите, чтобы уронить каплю пигмента; тяните, чтобы закрутить поток. Включите «Гребень» для узора эбру.',
    en: 'Tap to drop a bead of pigment; drag to stir the fluid. Toggle “Comb” to draw marbling feathers.',
  },
  hintComb: {
    ru: 'Режим гребня: проведите через капли, и семь зубьев вытянут их в «павлиний хвост».',
    en: 'Comb active: sweep across the drops and seven teeth pull them into a peacock feather.',
  },
  groupTools: { ru: 'Пигмент и оттиск', en: 'Pigment & print' },
  errTitle: { ru: 'Требуется WebGL2 с плавающими текстурами', en: 'WebGL2 float textures required' },
  errBody: {
    ru: 'Этот браузер не поддерживает EXT_color_buffer_float, необходимый для расчёта уравнений Навье–Стокса.',
    en: 'This browser does not expose EXT_color_buffer_float required for the Navier–Stokes solver.',
  },
} as const satisfies Record<string, Text>;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export default function FluidExhibit() {
  const t = useT();
  const lang = useLang();
  const room = useRoom();
  const sideOpen = room.sheet !== null;

  const [presetId, setPresetId] = useUrlState<FluidPresetId>('p', 'peacock', presetCodec);
  const preset = useMemo(() => PRESETS.find((p) => p.id === presetId) ?? PRESETS[0], [presetId]);

  const [look, setLook] = useUrlState<FluidLook>('look', preset.look, lookCodec);
  const [viscosity, setViscosity] = useUrlState('nu', preset.viscosity, viscCodec);
  const [combMode, setCombMode] = useState(false);
  const [pigmentIdx, setPigmentIdx] = useState(0);
  const [brushRadius, setBrushRadius] = useState(0.032);
  const [fadeOn, setFadeOn] = useState(false);
  const [menu, setMenu] = useState(false);
  const [glError, setGlError] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<FluidSimulation | null>(null);
  const paperRectRef = useRef<[number, number, number, number]>([0, 0, 1, 1]);

  const stateRef = useRef({
    presetId,
    look,
    viscosity,
    combMode,
    pigmentIdx,
    brushRadius,
    fadeOn,
    sideOpen,
  });
  stateRef.current = { presetId, look, viscosity, combMode, pigmentIdx, brushRadius, fadeOn, sideOpen };

  const prevPresetRef = useRef(preset.id);
  if (prevPresetRef.current !== preset.id) {
    prevPresetRef.current = preset.id;
    setLook(preset.look);
    setViscosity(preset.viscosity);
  }

  // Compute paper sheet rectangle inside compositionZone (in WebGL UV coordinates, y = 0 at bottom)
  const computePaperRect = (w: number, h: number, open: boolean): [number, number, number, number] => {
    const z = compositionZone(w, h, open);
    // Keep generous 4:3 or landscape tray sheet centered in compositionZone
    const padX = Math.min(28, z.w * 0.04);
    const padY = Math.min(22, z.h * 0.04);
    const availW = Math.max(120, z.w - padX * 2);
    const availH = Math.max(120, z.h - padY * 2);
    const targetAspect = w < 700 ? 0.92 : 1.38;
    let rw = availW;
    let rh = rw / targetAspect;
    if (rh > availH) {
      rh = availH;
      rw = rh * targetAspect;
    }
    const left = z.x + (z.w - rw) * 0.5;
    const top = z.y + (z.h - rh) * 0.5;
    const u0 = left / w;
    const u1 = (left + rw) / w;
    const v0 = 1 - (top + rh) / h; // bottom in WebGL UV
    const v1 = 1 - top / h;        // top in WebGL UV
    return [u0, v0, u1, v1];
  };

  // Initialize WebGL2 Navier–Stokes simulation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let sim: FluidSimulation;
    try {
      sim = new FluidSimulation(canvas, window.innerWidth < 720);
      simRef.current = sim;
    } catch {
      setGlError(true);
      return;
    }

    const syncSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 1200;
      const h = canvas.clientHeight || 800;
      canvas.width = Math.max(2, Math.round(w * dpr));
      canvas.height = Math.max(2, Math.round(h * dpr));
      const rect = computePaperRect(w, h, stateRef.current.sideOpen);
      paperRectRef.current = rect;
      const activeAspect =
        stateRef.current.look === 'ebru'
          ? ((rect[2] - rect[0]) * w) / Math.max(1, (rect[3] - rect[1]) * h)
          : w / h;
      sim.setAspect(activeAspect);
    };
    syncSize();
    sim.seedPreset(stateRef.current.presetId, stateRef.current.viscosity);

    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      const st = stateRef.current;
      const w = canvas.clientWidth || 1200;
      const h = canvas.clientHeight || 800;
      const rect = computePaperRect(w, h, st.sideOpen);
      paperRectRef.current = rect;
      const activeAspect =
        st.look === 'ebru'
          ? ((rect[2] - rect[0]) * w) / Math.max(1, (rect[3] - rect[1]) * h)
          : w / h;
      sim.setAspect(activeAspect);

      sim.step(dt, st.viscosity, st.fadeOn ? 0.14 : 0);
      sim.render(st.look, canvas.width, canvas.height, rect);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      sim.dispose();
      simRef.current = null;
    };
  }, []);

  // Re-seed whenever preset changes
  const initSeedRef = useRef(true);
  useEffect(() => {
    if (initSeedRef.current) {
      initSeedRef.current = false;
      return;
    }
    simRef.current?.seedPreset(preset.id, preset.viscosity);
  }, [preset]);

  // Pointer interaction: tap = Ebru drop; drag = brush stream or 7-tooth comb!
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;

    let activeId: number | null = null;
    let lastU = 0;
    let lastV = 0;
    let startX = 0;
    let startY = 0;
    let moved = false;

    const clientToSimUv = (clientX: number, clientY: number): [number, number] | null => {
      const r = c.getBoundingClientRect();
      const nu = (clientX - r.left) / r.width;
      const nv = 1 - (clientY - r.top) / r.height;
      if (stateRef.current.look === 'ebru') {
        const [x0, y0, x1, y1] = paperRectRef.current;
        if (nu < x0 || nu > x1 || nv < y0 || nv > y1) return null;
        return [(nu - x0) / (x1 - x0), (nv - y0) / (y1 - y0)];
      }
      return [clamp(nu, 0.005, 0.995), clamp(nv, 0.005, 0.995)];
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const uv = clientToSimUv(e.clientX, e.clientY);
      if (!uv) return;
      c.setPointerCapture(e.pointerId);
      activeId = e.pointerId;
      [lastU, lastV] = uv;
      startX = e.clientX;
      startY = e.clientY;
      moved = false;
    };

    const onMove = (e: PointerEvent) => {
      if (activeId !== e.pointerId || !simRef.current) return;
      const uv = clientToSimUv(e.clientX, e.clientY);
      if (!uv) return;
      const [u, v] = uv;
      const du = u - lastU;
      const dv = v - lastV;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 4) moved = true;
      if (Math.hypot(du, dv) < 1e-4) return;

      const st = stateRef.current;
      // Sub-step large pointer jumps so thin streaks stay silky continuous (spec §5.21)
      const steps = Math.min(8, Math.max(1, Math.ceil(Math.hypot(du, dv) / 0.015)));
      const rgb = EBRU_PIGMENTS[st.pigmentIdx]?.rgb ?? EBRU_PIGMENTS[0].rgb;

      for (let s = 1; s <= steps; s++) {
        const f = s / steps;
        const su = lastU + du * f;
        const sv = lastV + dv * f;
        if (st.combMode) {
          simRef.current.addCombStroke(su, sv, du / steps, dv / steps, 28);
        } else {
          simRef.current.addImpulse(
            su,
            sv,
            (du / steps) * 26,
            (dv / steps) * 26,
            st.brushRadius,
            rgb,
            0.72,
          );
        }
      }
      lastU = u;
      lastV = v;
    };

    const onUp = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      activeId = null;
      // Short click drops a crisp concentric Ebru pigment bead!
      if (!moved && simRef.current && !stateRef.current.combMode) {
        const uv = clientToSimUv(e.clientX, e.clientY);
        if (uv) {
          const rgb = EBRU_PIGMENTS[stateRef.current.pigmentIdx]?.rgb ?? EBRU_PIGMENTS[0].rgb;
          simRef.current.addDrop(uv[0], uv[1], stateRef.current.brushRadius * 2.1, rgb);
          // Auto-advance pigment on tap so repeated drops form rich concentric marbling rings!
          setPigmentIdx((idx) => (idx + 1) % EBRU_PIGMENTS.length);
        }
      }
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

  /** "Pull print" — saves a museum-grade PNG postcard of the marbled sheet with exhibition caption. */
  const pullPrintPng = () => {
    const src = canvasRef.current;
    if (!src) return;
    const out = document.createElement('canvas');
    const padFooter = 84;
    out.width = src.width;
    out.height = src.height + padFooter;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = look === 'ebru' ? '#ECE7DC' : '#071A1F';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0);

    // Subtle museum postcard footer
    ctx.fillStyle = look === 'ebru' ? '#15171D' : '#E6EDF0';
    ctx.font = `400 ${Math.round(out.width * 0.015)}px Literata, Georgia, serif`;
    ctx.textBaseline = 'middle';
    const title = lang === 'ru' ? 'Жидкость и эбру' : 'Fluid and ebru';
    const footerY = src.height + padFooter * 0.5;
    ctx.fillText(`${title}  ·  ν = ${formatNumber(viscosity, 4, lang)}`, 40, footerY);
    ctx.textAlign = 'right';
    ctx.globalAlpha = 0.65;
    ctx.fillText(lang === 'ru' ? 'Простое правило' : 'Easy Rule', out.width - 40, footerY);

    const a = document.createElement('a');
    a.download = `ebru-${preset.id}.png`;
    a.href = out.toDataURL('image/png');
    a.click();
  };

  if (glError) {
    return <ArtworkError message={t(L.errBody)} />;
  }

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" aria-label="2D Navier–Stokes fluid and Ebru marbling" />

      <RoomSlot slot="rule">
        <span className="hlabel__formula">
          ∂u/∂t + (u·∇)u = −∇p +{' '}
          <LiveNumber
            value={viscosity}
            min={0.0001}
            max={0.01}
            step={(v, dir, big) => Number(clamp(v + dir * (big ? 0.001 : 0.0002), 0.0001, 0.01).toFixed(4))}
            width={6}
            label={t(L.viscLabel)}
            onChange={setViscosity}
            format={(v) => formatNumber(v, 4, lang)}
          />
          Δu
        </span>
      </RoomSlot>

      <RoomSlot slot="hint">{t(combMode ? L.hintComb : L.hintBrush)}</RoomSlot>

      <div className="console" role="toolbar" aria-label={t(L.presets)}>
        <div className="menu">
          <button type="button" className="hbtn" aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu((m) => !m)}>
            {t(L.presets)}
          </button>
          {menu ? (
            <div className="menu__list" role="menu">
              {PRESETS.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  role="menuitem"
                  aria-current={preset.id === pr.id || undefined}
                  onClick={() => {
                    setPresetId(pr.id);
                    setMenu(false);
                  }}
                >
                  {t(pr.name)}
                  <small>{t(pr.note)}</small>
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className="hbtn"
          aria-pressed={combMode}
          onClick={() => setCombMode((c) => !c)}
        >
          {t(L.comb)}
        </button>
        <button type="button" className="hbtn" onClick={pullPrintPng}>
          {t(L.pullPrintShort)}
        </button>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(S.aboutBtn)}
        </button>
      </div>

      <StageWidget title={t(L.paletteTitle)} chipLabel={t(L.paletteChip)}>
        <div className="swatch-row" role="group" aria-label={t(L.pigmentLabel)}>
          {EBRU_PIGMENTS.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              className="swatch"
              style={{ background: p.hex }}
              aria-label={t(p.name)}
              title={t(p.name)}
              aria-pressed={pigmentIdx === idx}
              onClick={() => setPigmentIdx(idx)}
            />
          ))}
        </div>
        <div className="stage-chip-row">
          <button type="button" className="stage-chip" aria-pressed={look === 'ebru'} onClick={() => setLook('ebru')}>
            {t(L.lookEbru)}
          </button>
          <button type="button" className="stage-chip" aria-pressed={look === 'ink'} onClick={() => setLook('ink')}>
            {t(L.lookInk)}
          </button>
          <button type="button" className="stage-chip" onClick={() => simRef.current?.clear()}>
            {t(L.clear)}
          </button>
        </div>
      </StageWidget>

      <RoomSlot slot="understand">
        <Choice
          label={t(L.lookLabel)}
          value={look}
          onChange={setLook}
          options={[
            { value: 'ebru', label: t(L.lookEbru) },
            { value: 'ink', label: t(L.lookInk) },
          ]}
        />
        <Choice
          label={t(L.pigmentLabel)}
          value={String(pigmentIdx)}
          onChange={(v) => setPigmentIdx(Number(v))}
          options={EBRU_PIGMENTS.map((p, idx) => ({ value: String(idx), label: t(p.name) }))}
        />
        <div className="control-row">
          <ActionButton onClick={pullPrintPng}>{t(L.pullPrint)}</ActionButton>
          <ActionButton onClick={() => simRef.current?.clear()}>{t(L.clear)}</ActionButton>
        </div>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.groupTools)}>
          <Slider
            label={t(L.brushSize)}
            value={brushRadius}
            min={0.012}
            max={0.07}
            step={0.002}
            onChange={setBrushRadius}
            format={(v) => `${Math.round(v * 1000)}`}
          />
          <Toggle label={t(L.fadeLabel)} checked={fadeOn} onChange={setFadeOn} />
          <div className="control-row">
            <ActionButton onClick={pullPrintPng}>{t(L.pullPrint)}</ActionButton>
            <ActionButton onClick={() => simRef.current?.clear()}>{t(L.clear)}</ActionButton>
          </div>
        </Group>
      </RoomSlot>
    </div>
  );
}
