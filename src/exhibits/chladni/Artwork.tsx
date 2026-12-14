import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { compositionZone, type Zone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { fitCanvas } from '../../gl/gl';
import { useFrameLoop } from '../../hooks/useFrameLoop';
import { boolCodec, enumCodec, numberCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, tr, useLang, type Localized } from '../../i18n/lang';
import { ArtworkError, Group, Slider, Toggle } from '../../ui/controls';
import { DockTabs } from '../../ui/DockTabs';
import { LiveNumber } from '../../ui/LiveNumber';
import type { ArtworkProps } from '../types';
import { dbToGain, FREQ_TAU, smooth, ToneEngine } from './audio';
import './chladni.css';
import { EIGHTH_TONE, FrequencyStrip, SEMITONE } from './FrequencyStrip';
import {
  crossWeight,
  DEFAULT_FORCE,
  DEFAULT_ZETA,
  dominantModes,
  F_BASE_MAX,
  F_MIN,
  F_TOP,
  FORCE_RANGE,
  G,
  nearestNote,
  nearestResonance,
  PlateResponse,
  resonances,
  SAND,
  ZETA_RANGE,
  type Tone,
} from './math';
import { DEFAULT_PRESET, presets } from './presets';
import { ChladniSim, pickPlate, plateCamera, projectPlate, type Camera } from './sim';

const L = {
  hint: {
    ru: 'Ведите по полосе частот внизу к золотым засечкам или перетащите шпильку на пластине.',
    en: 'Slide the frequency bar below to gold ticks or drag the brass pin on the plate.',
  },
  hintSound: {
    ru: 'Включите звук: вы услышите ту же частоту, на которой дрожит пластина.',
    en: 'Turn on the sound: you will hear the same frequency the plate vibrates at.',
  },
  canvas: {
    ru: 'Стальная пластина с песком. Песок собирается в линии там, где пластина при этой частоте почти не движется.',
    en: 'A steel plate with sand. The sand gathers into lines where the plate barely moves at this frequency.',
  },
  frequency: { ru: 'Частота', en: 'Frequency' },
  hz: { ru: 'Гц', en: 'Hz' },
  soundOn: { ru: 'Включить звук', en: 'Turn on sound' },
  soundOff: { ru: 'Выключить звук', en: 'Turn off sound' },
  volume: { ru: 'Громкость', en: 'Volume' },
  pause: { ru: 'Пауза', en: 'Pause' },
  play: { ru: 'Продолжить', en: 'Resume' },
  scatter: { ru: 'Рассыпать песок', en: 'Pour fresh sand' },
  resonance: { ru: 'К резонансу', en: 'Next resonance' },
  presets: { ru: 'Фигуры', en: 'Figures' },
  nextFigure: { ru: 'Следующая фигура →', en: 'Next figure →' },
  source: { ru: 'Точка возбуждения', en: 'Drive point' },
  sourceHelp: { ru: 'Стрелки двигают шпильку, Shift — быстрее', en: 'Arrow keys move the pin, Shift moves faster' },
  showVib: { ru: 'Показать колебание (замедлено)', en: 'Show the vibration (slowed down)' },
  slowed: { ru: 'Колебание замедлено примерно в {n} раз', en: 'Vibration slowed down about {n} times' },
  nowSounding: { ru: 'Сейчас звучат формы', en: 'Shapes sounding now' },
  plateModel: {
    ru: 'Модель: тонкая стальная пластина 30 × 30 см, толщина 1 мм, края опёрты. 144 формы колебания, затухание ζ. Песок — приближённая модель: зёрна подбрасывает там, где ускорение пластины больше g, и они медленно уходят туда, где оно меньше.',
    en: 'Model: a thin steel plate 30 × 30 cm, 1 mm thick, supported edges. 144 vibration shapes, damping ζ. The sand is an approximate model: grains are thrown where the plate accelerates faster than g and slowly drift to where it is slower.',
  },
  second: { ru: 'Второй тон', en: 'Second tone' },
  secondOffset: { ru: 'Отстройка второго тона', en: 'Second tone offset' },
  secondLevel: { ru: 'Уровень второго тона', en: 'Second tone level' },
  force: { ru: 'Сила возбуждения', en: 'Drive force' },
  forceHint: { ru: 'Влияет на пластину. Громкость динамика — отдельно.', en: 'Affects the plate. Speaker volume is separate.' },
  damping: { ru: 'Затухание ζ', en: 'Damping ζ' },
  fullRange: { ru: 'Весь диапазон базиса, до 7,7 кГц', en: 'Full basis range, up to 7.7 kHz' },
  fullRangeHint: {
    ru: 'Выше 2,6 кГц чистый тон резкий: громкость автоматически снижается на 12 дБ.',
    en: 'Above 2.6 kHz a pure tone is piercing: volume drops by 12 dB automatically.',
  },
  playSettled: { ru: 'Воспроизвести', en: 'Play' },
  tabPlate: { ru: 'Пластина', en: 'Plate' },
  tabSound: { ru: 'Звук', en: 'Sound' },
  cents: { ru: 'ц', en: '¢' },
} satisfies Record<string, Localized>;

const fCodec = numberCodec(F_MIN, F_TOP, 2);
const posCodec = numberCodec(0.02, 0.98, 3);
const zetaCodec = numberCodec(ZETA_RANGE[0], ZETA_RANGE[1], 4);
const forceCodec = numberCodec(FORCE_RANGE[0], FORCE_RANGE[1], 3);
const dfCodec = numberCodec(-20, 20, 2);
const presetCodec = enumCodec(presets.map((p) => p.id));

const VIB_DISPLAY_HZ = 0.5;

function grainBudget(): number {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.screen.width, window.screen.height) < 700;
  return coarse || small ? 20480 : 81920;
}

export default function ChladniArtwork({ reducedMotion }: ArtworkProps) {
  const lang = useLang();
  const t = (x: Localized) => tr(x, lang);
  const room = useRoom();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const studRef = useRef<HTMLButtonElement>(null);
  const sim = useRef<ChladniSim | null>(null);
  const engine = useRef<ToneEngine | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [presetId] = useUrlState('p', DEFAULT_PRESET.id, presetCodec);
  const start = presets.find((p) => p.id === presetId) ?? DEFAULT_PRESET;
  const [f, setF] = useUrlState('f', start.f, fCodec);
  const [sx, setSx] = useUrlState('sx', start.source[0], posCodec);
  const [sy, setSy] = useUrlState('sy', start.source[1], posCodec);
  const [second, setSecond] = useUrlState('t2', !!start.second, boolCodec);
  const [df, setDf] = useUrlState('df', start.second?.df ?? 0.6, dfCodec);
  const [level2, setLevel2] = useState(start.second?.level ?? 1);
  const [zeta, setZeta] = useUrlState('z', start.zeta ?? DEFAULT_ZETA, zetaCodec);
  const [force, setForce] = useUrlState('force', start.force ?? DEFAULT_FORCE, forceCodec);
  const [fullRange, setFullRange] = useState(f > F_BASE_MAX);
  const [sound, setSound] = useState(false);
  const [volumeDb, setVolumeDb] = useState(-24);
  const [paused, setPaused] = useState(reducedMotion);
  const [showVib, setShowVib] = useState(false);
  const [dockTab, setDockTab] = useState<'plate' | 'sound'>('plate');
  const [touched, setTouched] = useState(false);
  const [studFocus, setStudFocus] = useState(false);
  const [modes, setModes] = useState<{ m: number; n: number; share: number }[]>([]);

  const fMax = fullRange ? F_TOP : F_BASE_MAX;
  const resList = useMemo(() => resonances(fMax), [fMax]);
  const source: [number, number] = [sx, sy];

  const live = useRef({ f, df, second, level2, zeta, force, source, paused, showVib, studFocus, sheet: room.sheet });
  useEffect(() => {
    live.current = { f, df, second, level2, zeta, force, source: [sx, sy], paused, showVib, studFocus, sheet: room.sheet };
  }, [f, df, second, level2, zeta, force, sx, sy, paused, showVib, studFocus, room.sheet]);

  const state = useRef({
    response: new PlateResponse(),
    f1: f,
    f2: f + df,
    beat: 0,
    acc: 0,
    frame: 0,
    vibPhase: 0,
    zone: null as Zone | null,
    cam: null as Camera | null,
    size: [0, 0] as [number, number],
    studDrag: null as number | null,
    lastModes: 0,
  });

  const tones = (f1: number, f2: number): (Tone | null)[] => {
    const lv = live.current;
    return [{ f: f1, force: lv.force }, lv.second ? { f: f2, force: lv.force * lv.level2 } : null];
  };

  // ---- GPU set-up and a settled starting composition ----
  useEffect(() => {
    const canvas = canvasRef.current!;
    try {
      const s = new ChladniSim(canvas, grainBudget());
      sim.current = s;
      const st = state.current;
      const lv = live.current;
      st.f1 = lv.f;
      st.f2 = lv.f + lv.df;
      st.response.settle(tones(st.f1, st.f2), lv.source, lv.zeta);
      s.updateField(st.response.amp, 0, lv.second ? crossWeight(st.f1, st.f2) : 0);
      // About six seconds of sand settling before the first frame.
      for (let i = 0; i < 6; i++) s.stepSand(120);
      s.updateHeap();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    const onLost = (e: Event) => {
      e.preventDefault();
      setError(tr({ ru: 'Видеокарта сбросила контекст. Обновите страницу, чтобы продолжить.', en: 'The GPU reset its context. Reload the page to continue.' }, lang));
    };
    canvas.addEventListener('webglcontextlost', onLost);
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      sim.current?.dispose();
      sim.current = null;
    };
    // Set up once; parameters are read from refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Audio: one source of parameters for sound and plate ----
  const voices = () => {
    const lv = live.current;
    const norm = lv.second ? 1 / (1 + lv.level2) : 1;
    return [{ f: lv.f, level: norm }, lv.second ? { f: lv.f + lv.df, level: lv.level2 * norm } : { f: lv.f, level: 0 }];
  };
  const outputGain = (freq: number) => dbToGain(volumeDb) * (freq > F_BASE_MAX ? dbToGain(-12) : 1);

  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    if (sound && !paused) e.update(voices(), outputGain(Math.max(f, second ? f + df : 0)));
    else e.silence();
    // voices() reads the ref that mirrors these values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sound, paused, f, df, second, level2, volumeDb]);

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden' && engine.current) {
        engine.current.silence();
        setSound(false);
      }
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      engine.current?.dispose();
      engine.current = null;
    };
  }, []);

  const toggleSound = async () => {
    if (sound) {
      engine.current?.silence();
      setSound(false);
      return;
    }
    engine.current ??= new ToneEngine();
    await engine.current.start(voices(), paused ? 0 : outputGain(f));
    setSound(true);
    if (paused) setPaused(false);
  };

  // ---- Reserve space for the desktop strip. On mobile it flows with the actions. ----
  useEffect(() => {
    const el = canvasRef.current?.closest<HTMLElement>('.room');
    el?.style.setProperty('--strip-h', '64px');
    return () => {
      el?.style.removeProperty('--strip-h');
    };
  }, []);

  // ---- Frame loop ----
  useFrameLoop(canvasRef, (dt) => {
    const s = sim.current;
    const canvas = canvasRef.current;
    if (!s || !canvas) return;
    const st = state.current;
    const lv = live.current;
    fitCanvas(canvas, 2);
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    const dpr = canvas.width / Math.max(1, cssW);

    // The composition zone eases when the side sheet opens, so the plate re-frames instead of being covered.
    const target = compositionZone(cssW, cssH, !!lv.sheet);
    if (!st.zone || st.size[0] !== cssW || st.size[1] !== cssH || reducedMotion) st.zone = target;
    else {
      const k = 1 - Math.exp(-dt / 0.08);
      st.zone = {
        x: st.zone.x + (target.x - st.zone.x) * k,
        y: st.zone.y + (target.y - st.zone.y) * k,
        w: st.zone.w + (target.w - st.zone.w) * k,
        h: st.zone.h + (target.h - st.zone.h) * k,
      };
    }
    st.size = [cssW, cssH];
    const z = st.zone;
    const cam = plateCamera(canvas.width, canvas.height, { x: z.x * dpr, y: z.y * dpr, w: z.w * dpr, h: z.h * dpr });
    st.cam = cam;

    if (!lv.paused) {
      // Same exponential law and time constant as the audio graph.
      st.f1 = smooth(st.f1, lv.f, dt, FREQ_TAU);
      st.f2 = smooth(st.f2, lv.f + lv.df, dt, FREQ_TAU);
      st.response.step(dt, tones(st.f1, st.f2), lv.source, lv.zeta);
      if (lv.second) st.beat = (st.beat + 2 * Math.PI * (st.f1 - st.f2) * dt) % (2 * Math.PI);
      s.updateField(st.response.amp, st.beat, lv.second ? crossWeight(st.f1, st.f2) : 0);
      st.acc = Math.min(st.acc + dt, SAND.dt * 6);
      const steps = Math.floor(st.acc / SAND.dt);
      st.acc -= steps * SAND.dt;
      s.stepSand(steps);
      s.updateHeap();
    }
    if (lv.showVib) st.vibPhase += dt * 2 * Math.PI * VIB_DISPLAY_HZ;

    let bound = 0;
    for (let i = 0; i < st.response.amp.length; i += 2) bound += Math.hypot(st.response.amp[i], st.response.amp[i + 1]);
    s.render({
      cam,
      source: lv.source,
      studState: lv.studFocus || st.studDrag !== null ? 2 : 0,
      showVib: lv.showVib ? 1 : 0,
      vibPhase: st.vibPhase,
      vibScale: bound > 0 ? (1.6 * G) / bound : 0,
      grainPx: 1.35 * dpr,
      frame: st.frame++,
    });

    const [px, py] = projectPlate(cam, lv.source, cssW, cssH);
    if (studRef.current) studRef.current.style.transform = `translate(${px - 22}px, ${py - 22}px)`;

    const now = performance.now();
    if (now - st.lastModes > 300) {
      st.lastModes = now;
      setModes(dominantModes(st.response.amp, 4));
    }
  });

  // ---- Interaction ----
  const changeF = (v: number) => {
    setF(Math.min(fMax, Math.max(F_MIN, v)));
    setTouched(true);
  };
  const setSource = (p: [number, number]) => {
    setSx(Math.min(0.98, Math.max(0.02, p[0])));
    setSy(Math.min(0.98, Math.max(0.02, p[1])));
    setTouched(true);
  };

  const onStudPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    state.current.studDrag = e.pointerId;
  };
  const onStudPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const st = state.current;
    if (st.studDrag !== e.pointerId || !st.cam) return;
    const r = canvasRef.current!.getBoundingClientRect();
    const p = pickPlate(st.cam, e.clientX - r.left, e.clientY - r.top, r.width, r.height);
    if (p) setSource(p);
  };
  const onStudPointerUp = () => {
    state.current.studDrag = null;
  };
  const onStudKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const d = e.shiftKey ? 0.05 : 0.01;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    setSource([sx + m[0], sy + m[1]]);
  };

  const applyPreset = (id: string) => {
    const p = presets.find((x) => x.id === id)!;
    if (p.f > F_BASE_MAX) setFullRange(true);
    setF(p.f);
    setSx(p.source[0]);
    setSy(p.source[1]);
    setZeta(p.zeta ?? DEFAULT_ZETA);
    setForce(p.force ?? DEFAULT_FORCE);
    setSecond(!!p.second);
    if (p.second) {
      setDf(p.second.df);
      setLevel2(p.second.level);
    }
    setTouched(true);
    sim.current?.scatter((Math.random() * 2 ** 31) | 0);
  };

  const goResonance = () => changeF(nearestResonance(f, resList).f);

  // ---- Formatting ----
  const fmtF = (v: number) => formatNumber(v, v < 100 ? 1 : 0, lang);
  const note = nearestNote(f, lang);
  const noteText = `${note.name} ${note.cents > 0 ? '+' : note.cents < 0 ? '−' : '±'}${Math.abs(note.cents)} ${t(L.cents)}`;
  const valueText = (v: number) => `${fmtF(v)} ${t(L.hz)}`;
  const ticks = resList.map((r) => ({ value: r.f, size: (r.modes.length >= 3 ? 3 : r.modes.length) as 1 | 2 | 3 }));
  const stepF = (v: number, dir: 1 | -1, big: boolean) => v * (big ? SEMITONE : EIGHTH_TONE) ** dir;
  const parseF = (raw: string) => {
    const v = Number(raw.replace(/[\s\u2009\u00a0]/g, '').replace(',', '.'));
    return Number.isFinite(v) ? v : undefined;
  };
  const activePreset = presets.find((p) => Math.abs(p.f - f) < 0.01 && Math.abs(p.source[0] - sx) < 1e-3 && Math.abs(p.source[1] - sy) < 1e-3 && !!p.second === second);
  const slowdown = Math.round(f / VIB_DISPLAY_HZ / 100) * 100;

  if (error) return <ArtworkError message={error} />;

  return (
    <div className="art chladni">
      <canvas ref={canvasRef} className="art-canvas chladni__canvas" role="img" aria-label={t(L.canvas)} />
      <button
        ref={studRef}
        type="button"
        className="chladni__stud"
        data-untouched={!touched || undefined}
        aria-label={`${t(L.source)}: x ${formatNumber(sx, 2, lang)}, y ${formatNumber(sy, 2, lang)}. ${t(L.sourceHelp)}`}
        onPointerDown={onStudPointerDown}
        onPointerMove={onStudPointerMove}
        onPointerUp={onStudPointerUp}
        onPointerCancel={onStudPointerUp}
        onKeyDown={onStudKey}
        onFocus={() => setStudFocus(true)}
        onBlur={() => setStudFocus(false)}
      />

      <RoomSlot slot="rule">
        <span className="chladni__rule">
          <i>f</i> ={' '}
          <LiveNumber
            value={f}
            min={F_MIN}
            max={fMax}
            scale="log"
            onChange={changeF}
            format={fmtF}
            label={t(L.frequency)}
            valueText={valueText}
            step={stepF}
            parse={parseF}
            ticks={ticks}
            width={5}
          />{' '}
          <span className="chladni__unit">{t(L.hz)}</span>
          <span className="chladni__note num">{noteText}</span>
        </span>
      </RoomSlot>
      <RoomSlot slot="hint">{touched ? (sound ? null : t(L.hintSound)) : t(L.hint)}</RoomSlot>

      <RoomSlot slot="action">
        <div className="chladni__strip">
          <FrequencyStrip
            f={f}
            f2={second ? f + df : null}
            min={F_MIN}
            max={fMax}
            resonances={resList}
            onChange={changeF}
            label={t(L.frequency)}
            valueText={valueText}
            tickLabel={(r) => formatNumber(r.f, 0, lang)}
          />
          <button type="button" className="hbtn hbtn--quiet chladni__res" onClick={goResonance}>
            {t(L.resonance)}
          </button>
        </div>
        <div className="console" role="toolbar" aria-label={t(L.presets)}>
          <button
            type="button"
            className="hbtn hbtn--primary"
            onClick={() => {
              const i = Math.max(0, presets.findIndex((p) => p.id === activePreset?.id));
              applyPreset(presets[(i + 1) % presets.length].id);
            }}
          >
            {t(L.nextFigure)}
          </button>
        </div>
      </RoomSlot>

      <RoomSlot slot="understand">
        <Group title={t(L.nowSounding)}>
          <ul className="chladni__modes">
            {modes.map((m) => (
              <li key={`${m.m},${m.n}`}>
                <span className="num">
                  ({m.m}, {m.n})
                </span>
                <span className="chladni__bar" style={{ width: `${Math.round(m.share * 100)}%` }} />
                <span className="num">{Math.round(m.share * 100)}%</span>
              </li>
            ))}
          </ul>
        </Group>
        <p className="chladni__model">{t(L.plateModel)}</p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <DockTabs
          value={dockTab}
          onChange={setDockTab}
          tabs={[
            { id: 'plate', label: t(L.tabPlate) },
            { id: 'sound', label: t(L.tabSound) },
          ]}
        />
        {dockTab === 'plate' ? (
          <>
            <Group title={t(L.presets)}>
              <div className="mode-list" role="group" aria-label={t(L.presets)}>
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="mode-card"
                    aria-pressed={activePreset?.id === p.id}
                    onClick={() => applyPreset(p.id)}
                  >
                    <span className="mode-card__title">{t(p.name)}</span>
                    <span className="mode-card__note">{t(p.note)}</span>
                  </button>
                ))}
              </div>
              <div className="stage-chip-row">
                <button type="button" className="stage-chip stage-chip--strong" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
                  {t(paused ? L.play : L.pause)}
                </button>
                <button type="button" className="stage-chip stage-chip--strong" onClick={() => sim.current?.scatter((Math.random() * 2 ** 31) | 0)}>
                  {t(L.scatter)}
                </button>
              </div>
            </Group>
            <Group title={t(L.force)}>
              <Toggle label={t(L.showVib)} checked={showVib} onChange={setShowVib} />
              {showVib ? <p className="slider__hint">{t(L.slowed).replace('{n}', formatNumber(slowdown, 0, lang))}</p> : null}
              <Slider label={t(L.force)} value={force} min={FORCE_RANGE[0]} max={FORCE_RANGE[1]} step={0.05} onChange={setForce} format={(v) => `${formatNumber(v, 2, lang)} N`} hint={t(L.forceHint)} />
              <Slider label={t(L.damping)} value={zeta} min={ZETA_RANGE[0]} max={ZETA_RANGE[1]} step={0.001} onChange={setZeta} format={(v) => formatNumber(v, 3, lang)} />
              <p className="slider__hint">
                {t(L.source)}: x = {formatNumber(sx, 2, lang)}, y = {formatNumber(sy, 2, lang)}
              </p>
            </Group>
          </>
        ) : (
          <>
            <Group title={t(L.volume)}>
              <div className="stage-chip-row">
                <button type="button" className="stage-chip" aria-pressed={sound} onClick={toggleSound}>
                  {t(sound ? L.soundOff : L.soundOn)}
                </button>
              </div>
              <Slider label={t(L.volume)} value={volumeDb} min={-48} max={-6} step={1} onChange={setVolumeDb} format={(v) => `${v} dB`} />
              <Toggle
                label={t(L.fullRange)}
                checked={fullRange}
                onChange={(v) => {
                  setFullRange(v);
                  if (!v && f > F_BASE_MAX) setF(F_BASE_MAX);
                }}
              />
              <p className="slider__hint">{t(L.fullRangeHint)}</p>
            </Group>
            <Group title={t(L.second)}>
              <Toggle label={t(L.second)} checked={second} onChange={setSecond} />
              {second ? (
                <>
                  <Slider label={t(L.secondOffset)} value={df} min={-20} max={20} step={0.1} onChange={setDf} format={(v) => `${formatNumber(v, 1, lang)} ${t(L.hz)}`} />
                  <Slider label={t(L.secondLevel)} value={level2} min={0} max={1} step={0.05} onChange={setLevel2} format={(v) => `${Math.round(v * 100)}%`} />
                </>
              ) : null}
            </Group>
          </>
        )}
      </RoomSlot>
    </div>
  );
}