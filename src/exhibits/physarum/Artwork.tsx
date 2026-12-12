import { useEffect, useMemo, useRef, useState } from 'react';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { enumCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Text } from '../../i18n/lang';
import { S } from '../../i18n/strings';
import { LiveNumber } from '../../ui/LiveNumber';
import { Group, Slider } from '../../ui/controls';
import { PRESETS, type PhysarumParams, type PhysarumPreset } from './math';
import { PhysarumSimulation } from './simulation';

const presetCodec = enumCodec<PhysarumPreset['id']>(['vessels', 'maze', 'islands']);

const L = {
  presets: { ru: 'Пресеты', en: 'Presets' },
  reseed: { ru: 'Рассеять заново', en: 'Reseed' },
  pause: { ru: 'Пауза', en: 'Pause' },
  resume: { ru: 'Продолжить', en: 'Resume' },
  more: { ru: 'Ещё', en: 'More' },
  sensorDist: { ru: 'Дальность взгляда s', en: 'Sensor reach s' },
  sensorAngle: { ru: 'Угол датчиков α', en: 'Sensor angle α' },
  turnAngle: { ru: 'Поворот β', en: 'Turn angle β' },
  trailLife: { ru: 'Жизнь следа 1/λ', en: 'Trail lifetime 1/λ' },
  speed: { ru: 'Скорость v', en: 'Speed v' },
  ruleHead: { ru: 'Взгляд на ', en: 'Looks ahead ' },
  ruleMid: { ru: ', поворот ', en: ', turns ' },
  ruleTail: { ru: ', след живёт ', en: ', trail lasts ' },
  sec: { ru: ' с', en: ' s' },
  hint: {
    ru: 'Поставьте две точки или проведите дорожку — сеть сама переложит кратчайший путь между ними.',
    en: 'Tap two spots or draw a path — the network reroutes the shortest bridge between them.',
  },
  groupExplore: { ru: 'Параметры агентов', en: 'Agent parameters' },
  status: { ru: '{n} тыс. агентов · сетка {g}×{g}', en: '{n}k agents · {g}×{g} trail grid' },
  webglErr: {
    ru: 'Этому экспонату нужен WebGL2 с float-текстурами. В этом браузере он недоступен.',
    en: 'This exhibit requires WebGL2 with float textures, which are unavailable in this browser.',
  },
} as const satisfies Record<string, Text>;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export default function Physarum() {
  const t = useT();
  const lang = useLang();
  const room = useRoom();
  const sideOpen = room.sheet !== null;

  const [presetId, setPresetId] = useUrlState<PhysarumPreset['id']>('p', 'vessels', presetCodec);
  const preset = useMemo(() => PRESETS.find((p) => p.id === presetId) ?? PRESETS[0], [presetId]);

  const [sensorDist, setSensorDist] = useState(preset.sensorDist);
  const [sensorAngleDeg, setSensorAngleDeg] = useState(preset.sensorAngleDeg);
  const [turnAngleDeg, setTurnAngleDeg] = useState(preset.turnAngleDeg);
  const [trailLife, setTrailLife] = useState(preset.trailLife);
  const [speed, setSpeed] = useState(preset.speed);
  const [paused, setPaused] = useState(false);
  const [menu, setMenu] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [gpuMeta, setGpuMeta] = useState<{ agentsK: number; grid: number }>({ agentsK: 115, grid: 512 });

  const prevPresetRef = useRef(preset.id);
  if (prevPresetRef.current !== preset.id) {
    prevPresetRef.current = preset.id;
    setSensorDist(preset.sensorDist);
    setSensorAngleDeg(preset.sensorAngleDeg);
    setTurnAngleDeg(preset.turnAngleDeg);
    setTrailLife(preset.trailLife);
    setSpeed(preset.speed);
  }

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<PhysarumSimulation | null>(null);
  const brushRef = useRef<[number, number, number, number] | null>(null);

  const paramsRef = useRef<PhysarumParams>(preset);
  paramsRef.current = {
    sensorDist,
    sensorAngleDeg,
    turnAngleDeg,
    speed,
    trailLife,
    deposit: preset.deposit,
    diffusion: preset.diffusion,
  };

  const uiRef = useRef({ paused, sideOpen });
  uiRef.current = { paused, sideOpen };

  const computeRect = (w: number, h: number, open: boolean): [number, number, number, number] => {
    const z = compositionZone(w, h, open);
    const side = Math.min(z.w, z.h) * 0.94;
    const x0 = z.x + (z.w - side) * 0.5;
    const y0 = z.y + (z.h - side) * 0.5;
    return [x0, y0, x0 + side, y0 + side];
  };

  // Initialize GPU ping-pong simulation and warm up 160 steps into a mature vascular network
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const isMobile = window.innerWidth < 700;
      const sim = new PhysarumSimulation(canvas, isMobile);
      // Warm up into mature living network on frame 1 (spec §5.10)
      for (let i = 0; i < 160; i++) sim.step(paramsRef.current, null, 1 / 60);
      simRef.current = sim;
      setGpuMeta({ agentsK: Math.round(sim.agentCount / 1000), grid: sim.trailSize });
      setErr(null);
      return () => {
        sim.dispose();
        simRef.current = null;
      };
    } catch {
      setErr(t(L.webglErr));
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Main 60fps simulation + display loop
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      const sim = simRef.current;
      const canvas = canvasRef.current;
      if (sim && canvas && canvas.clientWidth > 0) {
        if (!uiRef.current.paused) {
          sim.step(paramsRef.current, brushRef.current, 1 / 60);
        }
        const W = canvas.clientWidth;
        const H = canvas.clientHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        sim.render(W, H, dpr, computeRect(W, H, uiRef.current.sideOpen));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Pointer brush lays down invisible attractant channel so agents knit paths between drawn spots
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let activeId: number | null = null;

    const updateBrush = (clientX: number, clientY: number) => {
      const r = canvas.getBoundingClientRect();
      const rect = computeRect(r.width, r.height, uiRef.current.sideOpen);
      const u = (clientX - r.left - rect[0]) / Math.max(1, rect[2] - rect[0]);
      const v = 1 - (clientY - r.top - rect[1]) / Math.max(1, rect[3] - rect[1]);
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
        brushRef.current = [u, v, 0.038, 1.3];
      } else {
        brushRef.current = null;
      }
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      activeId = e.pointerId;
      updateBrush(e.clientX, e.clientY);
    };
    const onMove = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      updateBrush(e.clientX, e.clientY);
    };
    const onUp = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      activeId = null;
      brushRef.current = null;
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
  }, []);

  const reseed = () => {
    const sim = simRef.current;
    if (!sim) return;
    sim.reset(Math.floor(Math.random() * 100000));
    for (let i = 0; i < 60; i++) sim.step(paramsRef.current, null, 1 / 60);
    setPaused(false);
  };

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" aria-label="Physarum living transport network" />

      {err ? <p className="panel__status" style={{ position: 'absolute', inset: '50% auto auto 50%', transform: 'translate(-50%,-50%)' }}>{err}</p> : null}

      <RoomSlot slot="rule">
        <span className="hlabel__formula">
          {t(L.ruleHead)}
          <LiveNumber
            value={sensorDist * 100}
            min={0.6}
            max={7.0}
            step={(v, dir, big) => Number(clamp(v + dir * (big ? 0.5 : 0.1), 0.6, 7.0).toFixed(1))}
            width={4}
            label={t(L.sensorDist)}
            onChange={(v) => setSensorDist(v / 100)}
            format={(v) => `${formatNumber(v, 1, lang)}%`}
          />
          {t(L.ruleMid)}
          <LiveNumber
            value={turnAngleDeg}
            min={5}
            max={85}
            step={(v, dir, big) => clamp(Math.round(v) + dir * (big ? 5 : 1), 5, 85)}
            width={3}
            label={t(L.turnAngle)}
            onChange={(v) => setTurnAngleDeg(Math.round(v))}
            format={(v) => `${Math.round(v)}°`}
          />
          {t(L.ruleTail)}
          <LiveNumber
            value={trailLife}
            min={0.3}
            max={4.5}
            step={(v, dir, big) => Number(clamp(v + dir * (big ? 0.4 : 0.1), 0.3, 4.5).toFixed(1))}
            width={4}
            label={t(L.trailLife)}
            onChange={setTrailLife}
            format={(v) => `${formatNumber(v, 1, lang)}${t(L.sec)}`}
          />
        </span>
      </RoomSlot>

      <RoomSlot slot="hint">{t(L.hint)}</RoomSlot>

      <div className="console" role="toolbar" aria-label={t(L.presets)}>
        <div className="menu">
          <button type="button" className="hbtn hbtn--primary" aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu((m) => !m)}>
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
        <button type="button" className="hbtn" onClick={reseed}>
          {t(L.reseed)}
        </button>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(S.aboutBtn)}
        </button>
      </div>

      <RoomSlot slot="understand">
        <p className="panel__status">
          {t(L.status).replace('{n}', String(gpuMeta.agentsK)).replace(/\{g\}/g, String(gpuMeta.grid))}
        </p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.groupExplore)}>
          <div className="stage-chip-row">
            <button type="button" className="stage-chip" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
              {t(paused ? L.resume : L.pause)}
            </button>
          </div>
          <Slider
            label={t(L.sensorAngle)}
            value={sensorAngleDeg}
            min={8}
            max={85}
            step={1}
            onChange={setSensorAngleDeg}
            format={(v) => `${Math.round(v)}°`}
          />
          <Slider
            label={t(L.speed)}
            value={speed}
            min={0.04}
            max={0.28}
            step={0.01}
            onChange={setSpeed}
            format={(v) => formatNumber(v, 2, lang)}
          />
        </Group>
      </RoomSlot>
    </div>
  );
}
