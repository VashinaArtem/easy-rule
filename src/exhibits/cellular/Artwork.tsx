import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { enumCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Text } from '../../i18n/lang';
import { LiveNumber } from '../../ui/LiveNumber';
import { Choice, Group, Slider } from '../../ui/controls';
import {
  DEFAULT_PARTICLE_PARAMS,
  ORBIUM_PARAMS,
  createConway,
  createLenia,
  createParticleLenia,
  seedConwayShowcase,
  seedOrbium,
  stepConway,
  stepLenia,
  stepParticleLenia,
  type ConwayState,
  type LeniaState,
  type LifeMode,
  type ParticleLeniaState,
} from './math';

const WALL = '#15120F';
const modeCodec = enumCodec<LifeMode>(['lenia', 'conway', 'particle']);

const L = {
  modes: { ru: 'Режим', en: 'Mode' },
  lenia: { ru: 'Lenia', en: 'Lenia' },
  conway: { ru: 'Conway', en: 'Conway' },
  particle: { ru: 'Particle Lenia', en: 'Particle Lenia' },
  leniaNote: { ru: 'непрерывный клеточный автомат · Orbium', en: 'continuous CA · Orbium glider' },
  conwayNote: { ru: 'двоичная сетка B3/S23 на торе', en: 'binary B3/S23 on a torus' },
  particleNote: { ru: 'система 200 частиц (не клеточный автомат)', en: '200-particle system (not a CA)' },
  restore: { ru: 'Вернуть организм', en: 'Restore organism' },
  save: { ru: 'Сохранить существо', en: 'Save creature' },
  loadSaved: { ru: 'Загрузить снимок', en: 'Restore saved' },
  savedOk: { ru: 'Существо сохранено', en: 'Creature saved' },
  pause: { ru: 'Пауза', en: 'Pause' },
  resume: { ru: 'Продолжить', en: 'Resume' },
  stepOnce: { ru: 'Шаг', en: 'Step' },
  brush: { ru: 'Кисть', en: 'Brush' },
  eraser: { ru: 'Ластик', en: 'Eraser' },
  more: { ru: 'Ещё', en: 'More' },
  speed: { ru: 'Скорость', en: 'Speed' },
  envLabel: { ru: 'окружение μ', en: 'environment μ' },
  growthLabel: { ru: 'условия σ', en: 'growth σ' },
  extinct: {
    ru: 'Организм вымер — честный исход при этих μ и σ. Нажмите «Вернуть организм».',
    en: 'The organism went extinct under these μ and σ. Press “Restore organism”.',
  },
  hintLenia: {
    ru: 'Нажмите, чтобы добавить материю; удерживайте, чтобы направить организм. Тяните μ и σ в формуле.',
    en: 'Tap to add matter; hold to guide the organism. Scrub μ and σ right in the formula.',
  },
  hintConway: {
    ru: 'Рисуйте клетки прямо на поле (рисование не делает скрытых шагов). За глайдером остаётся жаркий след.',
    en: 'Draw cells directly on the grid (no hidden steps while drawing). Gliders leave an ember trail.',
  },
  hintParticle: {
    ru: 'Частичная система (не клеточный автомат): 200 бусин ищут равновесие R − G(U). Удерживайте, чтобы направить стаю.',
    en: 'Particle system (not a CA): 200 beads minimize R − G(U). Press and hold to steer the cluster.',
  },
  groupExplore: { ru: 'Управление миром', en: 'Simulation' },
  aliveCells: { ru: 'Живых клеток: {n}', en: 'Live cells: {n}' },
  particlesStatus: { ru: '200 частиц · система R − G(U) (не КА)', en: '200 particles · R − G(U) system (not a CA)' },
  leniaStatus: { ru: 'Orbium (Берт Чан) · ядро R = 13, ΣK = 1', en: 'Orbium (Bert Chan) · ring kernel R = 13, ΣK = 1' },
} as const satisfies Record<string, Text>;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Build 256-entry Lenia color LUT: charcoal #15120F -> lichen #8FA77A -> warm bone #E9E2D2. */
function buildLeniaLut(): Uint32Array {
  const lut = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let r: number, g: number, b: number;
    if (t < 0.52) {
      const u = Math.pow(t / 0.52, 0.9);
      r = 21 + (143 - 21) * u;
      g = 18 + (167 - 18) * u;
      b = 15 + (122 - 15) * u;
    } else {
      const u = (t - 0.52) / 0.48;
      r = 143 + (233 - 143) * u;
      g = 167 + (226 - 167) * u;
      b = 122 + (210 - 122) * u;
    }
    lut[i] = (255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r);
  }
  return lut;
}

export default function ArtificialLife() {
  const t = useT();
  const lang = useLang();
  const room = useRoom();
  const sideOpen = room.sheet !== null;

  const [mode, setMode] = useUrlState<LifeMode>('m', 'lenia', modeCodec);
  const [muLenia, setMuLenia] = useState(ORBIUM_PARAMS.mu);
  const [sigmaLenia, setSigmaLenia] = useState(ORBIUM_PARAMS.sigma);
  const [muPart, setMuPart] = useState(DEFAULT_PARTICLE_PARAMS.muG);
  const [sigmaPart, setSigmaPart] = useState(DEFAULT_PARTICLE_PARAMS.sigmaG);
  const [conwayTool, setConwayTool] = useState<'brush' | 'eraser'>('brush');
  const [conwayFps, setConwayFps] = useState(12);
  const [paused, setPaused] = useState(false);
  const [menu, setMenu] = useState(false);
  const [extinct, setExtinct] = useState(false);
  const [aliveCount, setAliveCount] = useState(0);
  const [hasSaved, setHasSaved] = useState(false);
  const [saveToast, setSaveToast] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<ImageData | null>(null);
  const leniaLut = useMemo(() => buildLeniaLut(), []);

  // Persistent per-mode worlds (switching modes keeps each world's snapshot intact!)
  const leniaRef = useRef<LeniaState | null>(null);
  const conwayRef = useRef<ConwayState | null>(null);
  const particleRef = useRef<{ st: ParticleLeniaState; vx: Float64Array; vy: Float64Array } | null>(null);
  const savedSnapRef = useRef<{
    lenia?: Float32Array;
    conway?: { cells: Uint8Array; heat: Float32Array };
    particle?: { x: Float64Array; y: Float64Array };
  }>({});

  if (!leniaRef.current) {
    const st = createLenia(ORBIUM_PARAMS);
    // Warm up 18 steps so Orbium is mid-glide on mount
    for (let i = 0; i < 18; i++) stepLenia(st, ORBIUM_PARAMS);
    leniaRef.current = st;
  }
  if (!conwayRef.current) {
    const st = createConway(112, 84);
    seedConwayShowcase(st);
    for (let i = 0; i < 16; i++) stepConway(st);
    conwayRef.current = st;
  }
  if (!particleRef.current) {
    const st = createParticleLenia(200, 2026);
    const vx = new Float64Array(st.n);
    const vy = new Float64Array(st.n);
    // Warm up 95 steps so particles self-organize into beaded cellular clusters immediately
    for (let i = 0; i < 95; i++) stepParticleLenia(st, DEFAULT_PARTICLE_PARAMS, vx, vy);
    particleRef.current = { st, vx, vy };
  }

  // Pointer interaction state
  const pointerRef = useRef<{ active: boolean; x: number; y: number; downAt: number }>({
    active: false,
    x: 0,
    y: 0,
    downAt: 0,
  });

  // Keep live params in ref for animation loop
  const liveRef = useRef({
    mode,
    muLenia,
    sigmaLenia,
    muPart,
    sigmaPart,
    conwayFps,
    paused,
    sideOpen,
  });
  liveRef.current = { mode, muLenia, sigmaLenia, muPart, sigmaPart, conwayFps, paused, sideOpen };

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    fitCanvas(c);
    const ro = new ResizeObserver(() => fitCanvas(c));
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  // Space bar pauses/resumes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Main simulation & rendering loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let conwayAcc = 0;
    let statusAcc = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const lv = liveRef.current;

      const canvas = canvasRef.current;
      if (canvas && canvas.clientWidth > 0) {
        const W = canvas.clientWidth;
        const H = canvas.clientHeight;
        const z = compositionZone(W, H, lv.sideOpen);

        if (lv.mode === 'lenia') {
          const st = leniaRef.current!;
          if (!lv.paused) {
            const p = { ...ORBIUM_PARAMS, mu: lv.muLenia, sigma: lv.sigmaLenia };
            const mass = stepLenia(st, p);
            statusAcc += dt;
            if (statusAcc > 0.25) {
              statusAcc = 0;
              setExtinct(mass < 1.5);
            }
          }
          // Held pointer softly feeds / guides Lenia toward pointer
          if (pointerRef.current.active) {
            const side = Math.min(z.w, z.h) * 0.92;
            const x0 = z.x + (z.w - side) * 0.5;
            const y0 = z.y + (z.h - side) * 0.5;
            const gx = ((pointerRef.current.x - x0) / side) * st.size;
            const gy = ((pointerRef.current.y - y0) / side) * st.size;
            if (gx >= 0 && gx < st.size && gy >= 0 && gy < st.size) {
              const rad = 5;
              for (let dy = -rad; dy <= rad; dy++) {
                for (let dx = -rad; dx <= rad; dx++) {
                  const d = Math.hypot(dx, dy);
                  if (d > rad) continue;
                  const ix = ((Math.round(gx) + dx) % st.size + st.size) % st.size;
                  const iy = ((Math.round(gy) + dy) % st.size + st.size) % st.size;
                  const add = 0.14 * Math.exp(-(d * d) / 7);
                  st.grid[iy * st.size + ix] = Math.min(1, st.grid[iy * st.size + ix] + add);
                }
              }
              setExtinct(false);
            }
          }

          if (!offRef.current || offRef.current.width !== st.size) {
            const off = document.createElement('canvas');
            off.width = st.size;
            off.height = st.size;
            offRef.current = off;
            imgRef.current = off.getContext('2d')!.createImageData(st.size, st.size);
          }
          drawLenia(canvas, st, offRef.current, imgRef.current!, leniaLut, z);
        } else if (lv.mode === 'conway') {
          const st = conwayRef.current!;
          if (!lv.paused && !pointerRef.current.active) {
            conwayAcc += dt;
            const stepDur = 1 / lv.conwayFps;
            if (conwayAcc >= stepDur) {
              conwayAcc %= stepDur;
              stepConway(st);
            }
          }
          statusAcc += dt;
          if (statusAcc > 0.25) {
            statusAcc = 0;
            let cnt = 0;
            for (let i = 0; i < st.cells.length; i++) cnt += st.cells[i];
            setAliveCount(cnt);
          }
          drawConway(canvas, st, z);
        } else {
          const { st, vx, vy } = particleRef.current!;
          if (!lv.paused) {
            let pull: { x: number; y: number; strength: number } | null = null;
            if (pointerRef.current.active) {
              const side = Math.min(z.w, z.h) * 0.92;
              const cx = z.x + z.w * 0.5;
              const cy = z.y + z.h * 0.5;
              const worldSpan = 20;
              pull = {
                x: ((pointerRef.current.x - cx) / side) * worldSpan,
                y: ((pointerRef.current.y - cy) / side) * worldSpan,
                strength: 1.6,
              };
            }
            const p = { ...DEFAULT_PARTICLE_PARAMS, muG: lv.muPart, sigmaG: lv.sigmaPart };
            stepParticleLenia(st, p, vx, vy, pull);
            stepParticleLenia(st, p, vx, vy, pull);
          }
          drawParticleLenia(canvas, st, z);
        }
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [leniaLut]);

  // Pointer drawing / guiding on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let activeId: number | null = null;

    const paintConway = (clientX: number, clientY: number) => {
      const st = conwayRef.current;
      if (!st) return;
      const r = canvas.getBoundingClientRect();
      const z = compositionZone(r.width, r.height, liveRef.current.sideOpen);
      const cellPx = Math.min((z.w * 0.94) / st.w, (z.h * 0.94) / st.h);
      const x0 = z.x + (z.w - cellPx * st.w) * 0.5;
      const y0 = z.y + (z.h - cellPx * st.h) * 0.5;
      const gx = Math.floor((clientX - r.left - x0) / cellPx);
      const gy = Math.floor((clientY - r.top - y0) / cellPx);
      if (gx >= 0 && gx < st.w && gy >= 0 && gy < st.h) {
        const val = conwayTool === 'brush' ? 1 : 0;
        st.cells[gy * st.w + gx] = val;
        if (val) st.heat[gy * st.w + gx] = 1;
      }
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      activeId = e.pointerId;
      const r = canvas.getBoundingClientRect();
      pointerRef.current = { active: true, x: e.clientX - r.left, y: e.clientY - r.top, downAt: performance.now() };
      if (liveRef.current.mode === 'conway') paintConway(e.clientX, e.clientY);
    };
    const onMove = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      const r = canvas.getBoundingClientRect();
      pointerRef.current.x = e.clientX - r.left;
      pointerRef.current.y = e.clientY - r.top;
      if (liveRef.current.mode === 'conway') paintConway(e.clientX, e.clientY);
    };
    const onUp = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      activeId = null;
      pointerRef.current.active = false;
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
  }, [conwayTool]);

  const restoreOrganism = () => {
    if (mode === 'lenia') {
      setMuLenia(ORBIUM_PARAMS.mu);
      setSigmaLenia(ORBIUM_PARAMS.sigma);
      seedOrbium(leniaRef.current!, 2);
      setExtinct(false);
    } else if (mode === 'conway') {
      seedConwayShowcase(conwayRef.current!);
    } else {
      setMuPart(DEFAULT_PARTICLE_PARAMS.muG);
      setSigmaPart(DEFAULT_PARTICLE_PARAMS.sigmaG);
      const st = createParticleLenia(200, Math.floor(Math.random() * 10000));
      const vx = new Float64Array(st.n);
      const vy = new Float64Array(st.n);
      for (let i = 0; i < 90; i++) stepParticleLenia(st, DEFAULT_PARTICLE_PARAMS, vx, vy);
      particleRef.current = { st, vx, vy };
    }
    setPaused(false);
  };

  const saveCreature = () => {
    if (mode === 'lenia') {
      savedSnapRef.current.lenia = new Float32Array(leniaRef.current!.grid);
    } else if (mode === 'conway') {
      const c = conwayRef.current!;
      savedSnapRef.current.conway = { cells: new Uint8Array(c.cells), heat: new Float32Array(c.heat) };
    } else {
      const p = particleRef.current!.st;
      savedSnapRef.current.particle = { x: new Float64Array(p.x), y: new Float64Array(p.y) };
    }
    setHasSaved(true);
    setSaveToast(true);
    window.setTimeout(() => setSaveToast(false), 1800);
  };

  const loadSaved = () => {
    if (mode === 'lenia' && savedSnapRef.current.lenia) {
      leniaRef.current!.grid.set(savedSnapRef.current.lenia);
      setExtinct(false);
    } else if (mode === 'conway' && savedSnapRef.current.conway) {
      conwayRef.current!.cells.set(savedSnapRef.current.conway.cells);
      conwayRef.current!.heat.set(savedSnapRef.current.conway.heat);
    } else if (mode === 'particle' && savedSnapRef.current.particle) {
      particleRef.current!.st.x.set(savedSnapRef.current.particle.x);
      particleRef.current!.st.y.set(savedSnapRef.current.particle.y);
    }
  };

  const hintText =
    mode === 'lenia'
      ? extinct
        ? t(L.extinct)
        : t(L.hintLenia)
      : mode === 'conway'
        ? t(L.hintConway)
        : t(L.hintParticle);

  const modeList: { id: LifeMode; name: Text; note: Text }[] = [
    { id: 'lenia', name: L.lenia, note: L.leniaNote },
    { id: 'conway', name: L.conway, note: L.conwayNote },
    { id: 'particle', name: L.particle, note: L.particleNote },
  ];

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" aria-label={`Artificial life: ${mode}`} />

      <RoomSlot slot="rule">
        {mode === 'lenia' ? (
          <span className="hlabel__formula">
            A ← clip(A + dt·G(K∗A))
            <span className="hlabel__meta">
              {' · '}μ ={' '}
              <LiveNumber
                value={muLenia}
                min={0.08}
                max={0.28}
                step={(v, dir, big) => Number(clamp(v + dir * (big ? 0.01 : 0.002), 0.08, 0.28).toFixed(3))}
                width={5}
                label={t(L.envLabel)}
                onChange={setMuLenia}
                format={(v) => formatNumber(v, 3, lang)}
              />
              {', '}σ ={' '}
              <LiveNumber
                value={sigmaLenia}
                min={0.008}
                max={0.045}
                step={(v, dir, big) => Number(clamp(v + dir * (big ? 0.003 : 0.001), 0.008, 0.045).toFixed(3))}
                width={5}
                label={t(L.growthLabel)}
                onChange={setSigmaLenia}
                format={(v) => formatNumber(v, 3, lang)}
              />
            </span>
          </span>
        ) : mode === 'conway' ? (
          <span className="hlabel__formula">
            Conway B3/S23
            <span className="hlabel__meta">{' · '}{t(L.aliveCells).replace('{n}', String(aliveCount))}</span>
          </span>
        ) : (
          <span className="hlabel__formula">
            ṗ = −∇[R − G(U)]
            <span className="hlabel__meta">
              {' · '}μ<sub>G</sub> ={' '}
              <LiveNumber
                value={muPart}
                min={0.25}
                max={1.1}
                step={(v, dir, big) => Number(clamp(v + dir * (big ? 0.05 : 0.01), 0.25, 1.1).toFixed(2))}
                width={4}
                label={t(L.envLabel)}
                onChange={setMuPart}
                format={(v) => formatNumber(v, 2, lang)}
              />
              {', '}σ<sub>G</sub> ={' '}
              <LiveNumber
                value={sigmaPart}
                min={0.05}
                max={0.35}
                step={(v, dir, big) => Number(clamp(v + dir * (big ? 0.02 : 0.005), 0.05, 0.35).toFixed(3))}
                width={5}
                label={t(L.growthLabel)}
                onChange={setSigmaPart}
                format={(v) => formatNumber(v, 3, lang)}
              />
            </span>
          </span>
        )}
      </RoomSlot>

      <RoomSlot slot="hint">{saveToast ? t(L.savedOk) : hintText}</RoomSlot>

      <div className="console" role="toolbar" aria-label={t(L.modes)}>
        <div className="menu">
          <button type="button" className="hbtn" aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu((m) => !m)}>
            {t(L[mode])}
          </button>
          {menu ? (
            <div className="menu__list" role="menu">
              {modeList.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  aria-current={mode === item.id || undefined}
                  onClick={() => {
                    setMode(item.id);
                    setMenu(false);
                  }}
                >
                  {t(item.name)}
                  <small>{t(item.note)}</small>
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button type="button" className="hbtn" onClick={restoreOrganism}>
          {t(L.restore)}
        </button>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(L.more)}
        </button>
      </div>

      <RoomSlot slot="understand">
        <div className="btn-row">
          <button type="button" className="btn" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
            {t(paused ? L.resume : L.pause)}
          </button>
          {mode === 'conway' ? (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setPaused(true);
                stepConway(conwayRef.current!);
              }}
            >
              {t(L.stepOnce)}
            </button>
          ) : null}
          <button type="button" className="btn" onClick={saveCreature}>
            {t(L.save)}
          </button>
          {hasSaved ? (
            <button type="button" className="btn" onClick={loadSaved}>
              {t(L.loadSaved)}
            </button>
          ) : null}
        </div>
        {mode === 'conway' ? (
          <Choice
            label={t(L.brush)}
            value={conwayTool}
            onChange={setConwayTool}
            options={[
              { value: 'brush', label: t(L.brush) },
              { value: 'eraser', label: t(L.eraser) },
            ]}
          />
        ) : null}
        <p className="panel__status">
          {mode === 'lenia'
            ? t(L.leniaStatus)
            : mode === 'particle'
              ? t(L.particlesStatus)
              : t(L.aliveCells).replace('{n}', String(aliveCount))}
        </p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.groupExplore)}>
          {mode === 'conway' ? (
            <Slider
              label={t(L.speed)}
              value={conwayFps}
              min={2}
              max={30}
              step={1}
              onChange={setConwayFps}
              format={(v) => `${Math.round(v)} /s`}
            />
          ) : null}
          <Choice
            label={t(L.modes)}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'lenia', label: 'Lenia' },
              { value: 'conway', label: 'Conway' },
              { value: 'particle', label: 'Particle' },
            ]}
            columns={3}
          />
        </Group>
      </RoomSlot>
    </div>
  );
}

function drawLenia(
  canvas: HTMLCanvasElement,
  st: LeniaState,
  off: HTMLCanvasElement,
  img: ImageData,
  lut: Uint32Array,
  z: { x: number; y: number; w: number; h: number },
) {
  const px32 = new Uint32Array(img.data.buffer);
  const g = st.grid;
  for (let i = 0; i < g.length; i++) {
    px32[i] = lut[(g[i] * 255) | 0];
  }
  off.getContext('2d')!.putImageData(img, 0, 0);

  const ctx = canvas.getContext('2d')!;
  const dpr = canvas.width / canvas.clientWidth;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = WALL;
  ctx.fillRect(0, 0, W, H);

  const side = Math.min(z.w, z.h) * 0.92;
  const x0 = z.x + (z.w - side) * 0.5;
  const y0 = z.y + (z.h - side) * 0.5;

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, x0, y0, side, side);

  // Subtle subsurface scattering glow (+15% blurred copy per spec §5.8)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.16;
  ctx.filter = 'blur(12px)';
  ctx.drawImage(off, x0, y0, side, side);
  ctx.restore();

  // Hairline frame around the torus field
  ctx.strokeStyle = 'rgba(233, 226, 210, 0.10)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + 0.5, y0 + 0.5, side - 1, side - 1);
}

function drawConway(
  canvas: HTMLCanvasElement,
  st: ConwayState,
  z: { x: number; y: number; w: number; h: number },
) {
  const ctx = canvas.getContext('2d')!;
  const dpr = canvas.width / canvas.clientWidth;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = WALL;
  ctx.fillRect(0, 0, W, H);

  const cellPx = Math.min((z.w * 0.94) / st.w, (z.h * 0.94) / st.h);
  const bw = cellPx * st.w;
  const bh = cellPx * st.h;
  const x0 = z.x + (z.w - bw) * 0.5;
  const y0 = z.y + (z.h - bh) * 0.5;

  const { w, h, cells, heat } = st;
  const pad = cellPx > 6 ? 0.6 : 0.25;

  for (let y = 0; y < h; y++) {
    const py = y0 + y * cellPx;
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const idx = row + x;
      if (cells[idx]) {
        ctx.fillStyle = '#E9E2D2';
        ctx.fillRect(x0 + x * cellPx + pad, py + pad, cellPx - pad * 2, cellPx - pad * 2);
      } else if (heat[idx] > 0.02) {
        ctx.fillStyle = `rgba(227, 168, 87, ${(heat[idx] * 0.42).toFixed(3)})`;
        ctx.fillRect(x0 + x * cellPx + pad, py + pad, cellPx - pad * 2, cellPx - pad * 2);
      }
    }
  }

  ctx.strokeStyle = 'rgba(233, 226, 210, 0.12)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + 0.5, y0 + 0.5, bw - 1, bh - 1);
}

function drawParticleLenia(
  canvas: HTMLCanvasElement,
  st: ParticleLeniaState,
  z: { x: number; y: number; w: number; h: number },
) {
  const ctx = canvas.getContext('2d')!;
  const dpr = canvas.width / canvas.clientWidth;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = WALL;
  ctx.fillRect(0, 0, W, H);

  const side = Math.min(z.w, z.h) * 0.92;
  const cx = z.x + z.w * 0.5;
  const cy = z.y + z.h * 0.5;
  const worldSpan = 20;
  const pxPerUnit = side / worldSpan;

  // Keep the cluster centered softly around its centroid so it never drifts off-stage
  let mx = 0, my = 0;
  for (let i = 0; i < st.n; i++) {
    mx += st.x[i];
    my += st.y[i];
  }
  mx /= st.n;
  my /= st.n;

  // 1. Soft potential field U halo around each bead (lichen/ember glow proportional to U)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < st.n; i++) {
    const sx = cx + (st.x[i] - mx) * pxPerUnit;
    const sy = cy + (st.y[i] - my) * pxPerUnit;
    const uNorm = clamp(st.U[i] / 0.85, 0, 1);
    const haloR = pxPerUnit * (1.2 + uNorm * 1.4);
    const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, haloR);
    grad.addColorStop(0, `rgba(143, 167, 122, ${(0.045 + uNorm * 0.055).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(143, 167, 122, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 2. Pearl-like bone beads with top-left specular highlight
  const beadR = clamp(pxPerUnit * 0.34, 3.2, 7.5);
  for (let i = 0; i < st.n; i++) {
    const sx = cx + (st.x[i] - mx) * pxPerUnit;
    const sy = cy + (st.y[i] - my) * pxPerUnit;
    const g = ctx.createRadialGradient(
      sx - beadR * 0.32,
      sy - beadR * 0.34,
      beadR * 0.08,
      sx,
      sy,
      beadR,
    );
    g.addColorStop(0, '#FFFDF7');
    g.addColorStop(0.55, '#E9E2D2');
    g.addColorStop(1, '#9E9382');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, beadR, 0, Math.PI * 2);
    ctx.fill();
  }
}
