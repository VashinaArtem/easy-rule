import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { boolCodec, enumCodec, numberCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Text } from '../../i18n/lang';
import { S } from '../../i18n/strings';
import { LiveNumber } from '../../ui/LiveNumber';
import { StageWidget } from '../../ui/StageWidget';
import { ActionButton, ArtworkError, Group, Slider, Toggle } from '../../ui/controls';
import { CausticsSimulation, type CausticsPresetId } from './simulation';

interface CausticsPreset {
  id: CausticsPresetId;
  name: { ru: string; en: string };
  note: { ru: string; en: string };
  depth: number;
  sunAz: number;
  sunTilt: number;
}

const PRESETS: readonly CausticsPreset[] = [
  {
    id: 'two-drops',
    name: { ru: 'Две капли', en: 'Two drops' },
    note: { ru: 'пересечение колец и сетка света', en: 'colliding rings & light lattice' },
    depth: 0.78,
    sunAz: 0.65,
    sunTilt: 0.24,
  },
  {
    id: 'waves',
    name: { ru: 'Волны', en: 'Gentle waves' },
    note: { ru: 'живая зыбь на мелководье', en: 'living shallow-pool swells' },
    depth: 0.92,
    sunAz: 0.95,
    sunTilt: 0.30,
  },
  {
    id: 'calm',
    name: { ru: 'Тихая вода', en: 'Calm water' },
    note: { ru: 'ровный свет · коснитесь глади', en: 'even light · touch the surface' },
    depth: 0.65,
    sunAz: 0.55,
    sunTilt: 0.18,
  },
];

const presetCodec = enumCodec<CausticsPresetId>(['two-drops', 'waves', 'calm']);
const depthCodec = numberCodec(0.25, 2.0, 2);

const L = {
  presets: { ru: 'Пресеты', en: 'Presets' },
  twoDrops: { ru: 'Две капли', en: 'Two drops' },
  sunWidgetTitle: { ru: 'Солнце и вода', en: 'Sunlight & water' },
  sunChip: { ru: 'Солнце', en: 'Sunlight' },
  depthLabel: { ru: 'глубина H', en: 'depth H' },
  sunAngle: { ru: 'Направление солнца', en: 'Sun direction' },
  sunTilt: { ru: 'Наклон лучей', en: 'Sun tilt' },
  dispersionLabel: { ru: 'Дисперсия света (n = 1,331…1,337)', en: 'Chromatic dispersion (n = 1.331…1.337)' },
  stillBtn: { ru: 'Успокоить воду', en: 'Calm surface' },
  hint: {
    ru: 'Коснитесь воды или проведите пальцем — волны соберут солнечный свет в сетку на известняковом дне.',
    en: 'Touch or drag across the water — ripples bend sunlight into a caustic net across the limestone floor.',
  },
  groupExplore: { ru: 'Оптика и солнце', en: 'Optics & sunlight' },
  errTitle: { ru: 'Требуется WebGL2 с плавающими текстурами', en: 'WebGL2 float textures required' },
  errBody: {
    ru: 'Этот браузер не поддерживает EXT_color_buffer_float, необходимый для расчёта каустик.',
    en: 'This browser does not expose EXT_color_buffer_float required for ray-splatting caustics.',
  },
} as const satisfies Record<string, Text>;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export default function CausticsExhibit() {
  const t = useT();
  const lang = useLang();
  const room = useRoom();
  const sideOpen = room.sheet !== null;

  const [presetId, setPresetId] = useUrlState<CausticsPresetId>('p', 'two-drops', presetCodec);
  const preset = useMemo(() => PRESETS.find((p) => p.id === presetId) ?? PRESETS[0], [presetId]);

  const [depth, setDepth] = useUrlState('h', preset.depth, depthCodec);
  const [dispersion, setDispersion] = useUrlState('disp', true, boolCodec);
  const [sunAz, setSunAz] = useState(preset.sunAz);
  const [sunTilt, setSunTilt] = useState(preset.sunTilt);
  const [menu, setMenu] = useState(false);
  const [glError, setGlError] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<CausticsSimulation | null>(null);
  const poolRectRef = useRef<[number, number, number, number]>([0.1, 0.1, 0.9, 0.9]);
  const sunDraggingRef = useRef(false);

  const stateRef = useRef({
    presetId,
    depth,
    dispersion,
    sunAz,
    sunTilt,
    sideOpen,
  });
  stateRef.current = { presetId, depth, dispersion, sunAz, sunTilt, sideOpen };

  const prevPresetRef = useRef(preset.id);
  if (prevPresetRef.current !== preset.id) {
    prevPresetRef.current = preset.id;
    setDepth(preset.depth);
    setSunAz(preset.sunAz);
    setSunTilt(preset.sunTilt);
  }

  const computePoolRect = (w: number, h: number, open: boolean): [number, number, number, number] => {
    const z = compositionZone(w, h, open);
    const padX = Math.min(32, z.w * 0.045);
    const padY = Math.min(24, z.h * 0.045);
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
    return [left / w, 1 - (top + rh) / h, (left + rw) / w, 1 - top / h];
  };

  // Initialize WebGL2 wave + Snell caustics simulation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let sim: CausticsSimulation;
    try {
      sim = new CausticsSimulation(canvas, window.innerWidth < 720);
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
      const rect = computePoolRect(w, h, stateRef.current.sideOpen);
      poolRectRef.current = rect;
      sim.setAspect(((rect[2] - rect[0]) * w) / Math.max(1, (rect[3] - rect[1]) * h));
    };
    syncSize();
    sim.seedPreset(stateRef.current.presetId);

    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);

    let raf = 0;
    let last = performance.now();
    let waveTimer = 0;
    let waveIdx = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = stateRef.current;
      const w = canvas.clientWidth || 1200;
      const h = canvas.clientHeight || 800;
      const rect = computePoolRect(w, h, st.sideOpen);
      poolRectRef.current = rect;
      sim.setAspect(((rect[2] - rect[0]) * w) / Math.max(1, (rect[3] - rect[1]) * h));

      // Gentle ambient breeze swells only in the 'waves' preset
      if (st.presetId === 'waves') {
        waveTimer += dt;
        if (waveTimer > 0.72) {
          waveTimer = 0;
          waveIdx++;
          const u = 0.20 + 0.60 * ((Math.sin(waveIdx * 1.618) + 1) * 0.5);
          const v = 0.22 + 0.56 * ((Math.cos(waveIdx * 2.399) + 1) * 0.5);
          sim.addDrop(u, v, 0.068, (waveIdx % 2 === 0 ? 1 : -1) * 0.0075);
        }
      }

      sim.step(2);

      // Compute unit downward sun vector from azimuth & tilt
      const sinT = Math.sin(st.sunTilt);
      const sunDir: [number, number, number] = [
        sinT * Math.cos(st.sunAz),
        sinT * Math.sin(st.sunAz),
        -Math.cos(st.sunTilt),
      ];

      sim.render(sunDir, st.depth, st.dispersion, canvas.width, canvas.height, rect);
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

  // Re-seed on preset switch
  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    simRef.current?.seedPreset(preset.id);
  }, [preset]);

  // Pointer ripples directly on the water surface
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    let activeId: number | null = null;
    let lastU = 0;
    let lastV = 0;

    const toPoolUv = (clientX: number, clientY: number): [number, number] | null => {
      const r = c.getBoundingClientRect();
      const nu = (clientX - r.left) / r.width;
      const nv = 1 - (clientY - r.top) / r.height;
      const [x0, y0, x1, y1] = poolRectRef.current;
      if (nu < x0 || nu > x1 || nv < y0 || nv > y1) return null;
      return [(nu - x0) / (x1 - x0), (nv - y0) / (y1 - y0)];
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || sunDraggingRef.current) return;
      const uv = toPoolUv(e.clientX, e.clientY);
      if (!uv || !simRef.current) return;
      c.setPointerCapture(e.pointerId);
      activeId = e.pointerId;
      [lastU, lastV] = uv;
      simRef.current.addDrop(uv[0], uv[1], 0.048, 0.013);
    };

    const onMove = (e: PointerEvent) => {
      if (activeId !== e.pointerId || !simRef.current) return;
      const uv = toPoolUv(e.clientX, e.clientY);
      if (!uv) return;
      const dist = Math.hypot(uv[0] - lastU, uv[1] - lastV);
      if (dist > 0.012) {
        simRef.current.addDrop(uv[0], uv[1], 0.032, 0.0075);
        lastU = uv[0];
        lastV = uv[1];
      }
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

  const triggerTwoDrops = () => {
    simRef.current?.addDrop(0.36, 0.52, 0.054, 0.014);
    simRef.current?.addDrop(0.64, 0.48, 0.054, 0.014);
  };

  if (glError) {
    return <ArtworkError message={t(L.errBody)} />;
  }

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" aria-label="Water ripples and sunlight caustics on limestone" />

      <RoomSlot slot="rule">
        <span className="hlabel__formula">
          sin θ₁ = 1,333 sin θ₂ · H ={' '}
          <LiveNumber
            value={depth}
            min={0.25}
            max={2.0}
            step={(v, dir, big) => Number(clamp(v + dir * (big ? 0.2 : 0.05), 0.25, 2.0).toFixed(2))}
            width={5}
            label={t(L.depthLabel)}
            onChange={setDepth}
            format={(v) => formatNumber(v, 2, lang)}
          />
        </span>
      </RoomSlot>

      <RoomSlot slot="hint">{t(L.hint)}</RoomSlot>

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
        <button type="button" className="hbtn" onClick={triggerTwoDrops}>
          {t(L.twoDrops)}
        </button>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(S.aboutBtn)}
        </button>
      </div>

      <StageWidget title={t(L.sunWidgetTitle)} chipLabel={t(L.sunChip)}>
        <Slider
          label={t(L.sunAngle)}
          value={sunAz}
          min={0}
          max={Math.PI * 2}
          step={0.05}
          onChange={setSunAz}
          format={(v) => `${Math.round((v * 180) / Math.PI)}°`}
        />
        <Slider
          label={t(L.sunTilt)}
          value={sunTilt}
          min={0}
          max={0.55}
          step={0.02}
          onChange={setSunTilt}
          format={(v) => `${Math.round((v * 180) / Math.PI)}°`}
        />
        <div className="stage-chip-row">
          <button type="button" className="stage-chip" onClick={() => simRef.current?.clear()}>
            {t(L.stillBtn)}
          </button>
        </div>
      </StageWidget>

      <RoomSlot slot="understand">
        <Slider
          label={t(L.sunAngle)}
          value={sunAz}
          min={0}
          max={Math.PI * 2}
          step={0.05}
          onChange={setSunAz}
          format={(v) => `${Math.round((v * 180) / Math.PI)}°`}
        />
        <Slider
          label={t(L.sunTilt)}
          value={sunTilt}
          min={0}
          max={0.55}
          step={0.02}
          onChange={setSunTilt}
          format={(v) => `${Math.round((v * 180) / Math.PI)}°`}
        />
        <ActionButton onClick={() => simRef.current?.clear()}>{t(L.stillBtn)}</ActionButton>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.groupExplore)}>
          <Toggle label={t(L.dispersionLabel)} checked={dispersion} onChange={setDispersion} />
          <Slider
            label={t(L.sunAngle)}
            value={sunAz}
            min={0}
            max={Math.PI * 2}
            step={0.05}
            onChange={setSunAz}
            format={(v) => `${Math.round((v * 180) / Math.PI)}°`}
          />
          <Slider
            label={t(L.sunTilt)}
            value={sunTilt}
            min={0}
            max={0.55}
            step={0.02}
            onChange={setSunTilt}
            format={(v) => `${Math.round((v * 180) / Math.PI)}°`}
          />
        </Group>
      </RoomSlot>
    </div>
  );
}
