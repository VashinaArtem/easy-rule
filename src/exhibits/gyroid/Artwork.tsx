import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { enumCodec, numberCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Text } from '../../i18n/lang';
import { LiveNumber } from '../../ui/LiveNumber';
import { Group, Slider } from '../../ui/controls';
import { buildGyroidMesh, type GyroidMeshData } from './math';

type PresetId = 'cell' | 'labyrinth' | 'cut';

interface GyroidPreset {
  id: PresetId;
  name: { ru: string; en: string };
  note: { ru: string; en: string };
  halfExtent: number;
  res: number;
  t: number;
  delta: number;
  cutZ: number;
  yaw: number;
  pitch: number;
}

const PRESETS: readonly GyroidPreset[] = [
  {
    id: 'cell',
    name: { ru: 'Одна ячейка', en: 'Single cell' },
    note: { ru: 'период 2π · фарфор и кобальт', en: '2π period · porcelain & cobalt' },
    halfExtent: Math.PI,
    res: 32,
    t: 0,
    delta: 0.14,
    cutZ: 1,
    yaw: 0.62,
    pitch: 0.42,
  },
  {
    id: 'labyrinth',
    name: { ru: 'Лабиринт 2×2×2', en: '2×2×2 Labyrinth' },
    note: { ru: 'два переплетённых канала', en: 'two intertwined channels' },
    halfExtent: Math.PI * 2,
    res: 38,
    t: 0,
    delta: 0.12,
    cutZ: 1,
    yaw: 0.54,
    pitch: 0.36,
  },
  {
    id: 'cut',
    name: { ru: 'Срез', en: 'Cross-section' },
    note: { ru: 'матовый бисквит на разрезе', en: 'matte biscuit cross-section' },
    halfExtent: Math.PI * 1.4,
    res: 34,
    t: 0,
    delta: 0.16,
    cutZ: 0.22,
    yaw: 0.38,
    pitch: 0.28,
  },
];

const presetCodec = enumCodec<PresetId>(['cell', 'labyrinth', 'cut']);
const tCodec = numberCodec(-0.5, 0.5, 2);
const deltaCodec = numberCodec(0.03, 0.25, 2);

const L = {
  presets: { ru: 'Пресеты', en: 'Presets' },
  sliceBtn: { ru: 'Срез', en: 'Slice' },
  fullBtn: { ru: 'Целый', en: 'Whole' },
  more: { ru: 'Ещё', en: 'More' },
  cutPlane: { ru: 'Плоскость среза', en: 'Section cut' },
  scaleLabel: { ru: 'Масштаб', en: 'Scale' },
  levelT: { ru: 'уровень t', en: 'level t' },
  shellDelta: { ru: 'оболочка δ', en: 'shell δ' },
  hint: {
    ru: 'Вращайте скульптуру рукой, приближайте и отдаляйте колёсиком. Фарфор (F > t) и кобальт (F < t) не встречаются.',
    en: 'Drag to rotate, scroll or pinch to zoom. Porcelain (F > t) and cobalt (F < t) form two labyrinths that never meet.',
  },
  noteApprox: {
    ru: 'Тригонометрическое приближение гироида (период 2π), не точная минимальная поверхность; δ — уровень поля.',
    en: 'Trigonometric gyroid approximation (period 2π), not the exact minimal surface; δ is a field level, not wall thickness.',
  },
  groupExplore: { ru: 'Сечение и уровень', en: 'Section & field' },
} as const satisfies Record<string, Text>;

const CERAMIC_VS = `
attribute float aMat;
varying vec3 vNormal;
varying vec3 vViewPos;
varying float vMat;

void main() {
  vMat = aMat;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mv.xyz;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}
`;

const CERAMIC_FS = `
precision highp float;
varying vec3 vNormal;
varying vec3 vViewPos;
varying float vMat;

const vec3 PORCELAIN = vec3(0.9569, 0.9529, 0.9373); // #F4F3EF (F > t)
const vec3 COBALT    = vec3(0.1216, 0.2471, 0.8196); // #1F3FD1 (F < t)
const vec3 BISCUIT   = vec3(0.9059, 0.8902, 0.8549); // #E7E3DA (unglazed cut)

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewPos);
  bool front = gl_FrontFacing;
  if (!front) N = -N;

  // Fixed studio three-point lighting (top-left key, soft cyclorama fill, cool rim)
  vec3 L1 = normalize(vec3(-0.55, 0.78, 0.62));
  vec3 L2 = normalize(vec3( 0.70, 0.15, 0.45));
  vec3 L3 = normalize(vec3( 0.00,-0.85, 0.30));

  float diff1 = max(dot(N, L1), 0.0);
  float diff2 = max(dot(N, L2), 0.0);
  float bounce = max(dot(N, L3), 0.0);

  if (vMat > 1.5) {
    // Matte unglazed ceramic biscuit along the cross-section cut
    float shade = 0.48 + 0.46 * diff1 + 0.14 * diff2 + 0.06 * bounce;
    vec3 col = BISCUIT * shade;
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    return;
  }

  // Meaningful two-sided coloring:
  // vMat == 0 -> F = t + δ (porcelain labyrinth), vMat == 1 -> F = t - δ (cobalt glaze labyrinth)
  bool isPorcelain = (vMat < 0.5) ? front : !front;
  vec3 base = isPorcelain ? PORCELAIN : COBALT;
  float ambient = isPorcelain ? 0.34 : 0.24;
  float diffuse = (isPorcelain ? 0.58 : 0.68) * diff1 + 0.18 * diff2 + 0.10 * bounce;

  // Pearlescent ceramic clearcoat specular + soft grazing Fresnel
  vec3 H = normalize(L1 + V);
  float spec = pow(max(dot(N, H), 0.0), isPorcelain ? 56.0 : 72.0) * (isPorcelain ? 0.32 : 0.46);
  float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  vec3 sheen = isPorcelain ? vec3(0.92, 0.95, 1.0) * fresnel * 0.14 : vec3(0.45, 0.65, 1.0) * fresnel * 0.28;

  vec3 col = base * (ambient + diffuse) + vec3(spec) + sheen;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export default function GyroidExhibit() {
  const t = useT();
  const lang = useLang();
  const room = useRoom();
  const sideOpen = room.sheet !== null;

  const [presetId, setPresetId] = useUrlState<PresetId>('p', 'cell', presetCodec);
  const preset = useMemo(() => PRESETS.find((p) => p.id === presetId) ?? PRESETS[0], [presetId]);

  const [isoT, setIsoT] = useUrlState('t', preset.t, tCodec);
  const [delta, setDelta] = useUrlState('d', preset.delta, deltaCodec);
  const [cutZ, setCutZ] = useState(preset.cutZ);
  const [zoom, setZoom] = useState(1.0);
  const [menu, setMenu] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camRef = useRef({ yaw: preset.yaw, pitch: preset.pitch, zoom: 1.0 });
  camRef.current.zoom = zoom;

  const prevPresetRef = useRef(preset.id);
  if (prevPresetRef.current !== preset.id) {
    prevPresetRef.current = preset.id;
    setIsoT(preset.t);
    setDelta(preset.delta);
    setCutZ(preset.cutZ);
    camRef.current = { yaw: preset.yaw, pitch: preset.pitch, zoom: camRef.current.zoom };
  }

  // Three.js scene refs
  const threeRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    group: THREE.Group;
    mesh: THREE.Mesh;
    shadow: THREE.Mesh;
  } | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);

  // Initialize Three.js studio cyclorama scene
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0xd4d6d2, 1); // Hall IV architectural concrete

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0, 7.6);

    const group = new THREE.Group();
    scene.add(group);

    const geom = new THREE.BufferGeometry();
    const mat = new THREE.ShaderMaterial({
      vertexShader: CERAMIC_VS,
      fragmentShader: CERAMIC_FS,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geom, mat);
    group.add(mesh);

    // Subtle soft studio contact shadow below the ceramic sculpture
    const shCanvas = document.createElement('canvas');
    shCanvas.width = 128;
    shCanvas.height = 128;
    const sctx = shCanvas.getContext('2d')!;
    const grad = sctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(27, 30, 36, 0.24)');
    grad.addColorStop(0.6, 'rgba(27, 30, 36, 0.08)');
    grad.addColorStop(1, 'rgba(27, 30, 36, 0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 128, 128);
    const shTex = new THREE.CanvasTexture(shCanvas);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.4),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -2.25;
    scene.add(shadow);

    threeRef.current = { renderer, scene, camera, group, mesh, shadow };

    const syncSize = () => {
      const w = canvas.clientWidth || 1200;
      const h = canvas.clientHeight || 800;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      drawThree();
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);

    return () => {
      ro.disconnect();
      workerRef.current?.terminate();
      workerRef.current = null;
      geom.dispose();
      mat.dispose();
      shTex.dispose();
      (shadow.material as THREE.Material).dispose();
      shadow.geometry.dispose();
      renderer.dispose();
      threeRef.current = null;
    };
  }, []);

  const sideOpenRef = useRef(sideOpen);
  sideOpenRef.current = sideOpen;

  const drawThree = () => {
    const tr = threeRef.current;
    const canvas = canvasRef.current;
    if (!tr || !canvas) return;
    const W = canvas.clientWidth || 1200;
    const H = canvas.clientHeight || 800;
    const z = compositionZone(W, H, sideOpenRef.current);
    // Offset camera view center into compositionZone cleanly; comfortable base distance divided by user zoom
    const offX = (z.x + z.w * 0.5) - W * 0.5;
    const offY = (z.y + z.h * 0.5) - H * 0.5;
    const baseDist = W < H ? 13.0 : 9.6;
    tr.camera.position.z = baseDist / clamp(camRef.current.zoom, 0.4, 2.4);
    tr.camera.setViewOffset(W, H, -offX, -offY, W, H);
    tr.group.rotation.set(camRef.current.pitch, camRef.current.yaw, 0);
    tr.renderer.render(tr.scene, tr.camera);
  };

  const applyMesh = (data: GyroidMeshData) => {
    const tr = threeRef.current;
    if (!tr) return;
    const oldGeom = tr.mesh.geometry;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(data.material, 1));
    // Normalize box scale so any cell count fits neatly with generous breathing room
    const s = 1.24 / preset.halfExtent;
    tr.mesh.scale.setScalar(s);
    tr.mesh.geometry = g;
    oldGeom.dispose();
    drawThree();
  };

  // Rebuild gyroid mesh: synchronous on initial mount for instant frame 1,
  // then off-main-thread via Web Worker on interactive parameter/slider changes.
  const builtOnceRef = useRef(false);
  useEffect(() => {
    const opts = {
      halfExtent: preset.halfExtent,
      res: window.innerWidth < 700 ? Math.min(28, preset.res) : preset.res,
      t: isoT,
      delta,
      cutZ,
    };
    const id = ++reqIdRef.current;

    if (!builtOnceRef.current) {
      builtOnceRef.current = true;
      applyMesh(buildGyroidMesh(opts));
      return;
    }

    if (!workerRef.current) {
      try {
        const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
        w.onmessage = (e: MessageEvent<{ id: number; mesh: GyroidMeshData }>) => {
          if (e.data.id !== reqIdRef.current) return;
          applyMesh(e.data.mesh);
        };
        workerRef.current = w;
      } catch {
        workerRef.current = null;
      }
    }

    if (workerRef.current) {
      workerRef.current.postMessage({ id, opts });
    } else {
      applyMesh(buildGyroidMesh(opts));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, isoT, delta, cutZ]);

  useEffect(() => {
    drawThree();
  }, [sideOpen, zoom]);

  // Manual pointer orbit + wheel & two-finger pinch zoom (no auto-rotation per spec §3.10)
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let prevPinchDist = 0;

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      c.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        prevPinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (prevPinchDist > 8 && dist > 8) {
          const factor = dist / prevPinchDist;
          const nextZoom = Number(clamp(camRef.current.zoom * factor, 0.4, 2.4).toFixed(3));
          camRef.current.zoom = nextZoom;
          setZoom(nextZoom);
          drawThree();
        }
        prevPinchDist = dist;
        return;
      }

      if (pointers.size === 1) {
        camRef.current = {
          ...camRef.current,
          yaw: camRef.current.yaw + dx * 0.008,
          pitch: clamp(camRef.current.pitch + dy * 0.008, -1.35, 1.35),
        };
        drawThree();
      }
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) prevPinchDist = 0;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0014);
      const nextZoom = Number(clamp(camRef.current.zoom * factor, 0.4, 2.4).toFixed(3));
      camRef.current.zoom = nextZoom;
      setZoom(nextZoom);
      drawThree();
    };

    c.addEventListener('pointerdown', onDown);
    c.addEventListener('pointermove', onMove);
    c.addEventListener('pointerup', onUp);
    c.addEventListener('pointercancel', onUp);
    c.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      c.removeEventListener('pointerdown', onDown);
      c.removeEventListener('pointermove', onMove);
      c.removeEventListener('pointerup', onUp);
      c.removeEventListener('pointercancel', onUp);
      c.removeEventListener('wheel', onWheel);
    };
  }, []);

  const isCut = cutZ < 0.92;

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" aria-label="Gyroid ceramic sculpture" />

      <RoomSlot slot="rule">
        <span className="hlabel__formula">
          |F(x,y,z) −{' '}
          <LiveNumber
            value={isoT}
            min={-0.5}
            max={0.5}
            step={(v, dir, big) => Number(clamp(v + dir * (big ? 0.1 : 0.02), -0.5, 0.5).toFixed(2))}
            width={5}
            label={t(L.levelT)}
            onChange={setIsoT}
            format={(v) => formatNumber(v, 2, lang)}
          />
          | ≤{' '}
          <LiveNumber
            value={delta}
            min={0.03}
            max={0.25}
            step={(v, dir, big) => Number(clamp(v + dir * (big ? 0.04 : 0.01), 0.03, 0.25).toFixed(2))}
            width={4}
            label={t(L.shellDelta)}
            onChange={setDelta}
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
        <button
          type="button"
          className="hbtn"
          aria-pressed={isCut}
          onClick={() => setCutZ(isCut ? 1 : 0.22)}
        >
          {t(isCut ? L.fullBtn : L.sliceBtn)}
        </button>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(L.more)}
        </button>
      </div>

      <RoomSlot slot="understand">
        <Slider
          label={t(L.scaleLabel)}
          value={zoom}
          min={0.4}
          max={2.4}
          step={0.05}
          onChange={setZoom}
          format={(v) => `${formatNumber(v, 2, lang)}×`}
        />
        <Slider
          label={t(L.cutPlane)}
          value={cutZ}
          min={-0.65}
          max={1.0}
          step={0.02}
          onChange={setCutZ}
          format={(v) => `${Math.round(((v + 1) * 50))}%`}
        />
        <p className="panel__status">{t(L.noteApprox)}</p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.groupExplore)}>
          <Slider
            label={t(L.scaleLabel)}
            value={zoom}
            min={0.4}
            max={2.4}
            step={0.05}
            onChange={setZoom}
            format={(v) => `${formatNumber(v, 2, lang)}×`}
          />
          <Slider
            label={t(L.cutPlane)}
            value={cutZ}
            min={-0.65}
            max={1.0}
            step={0.02}
            onChange={setCutZ}
            format={(v) => `${Math.round(((v + 1) * 50))}%`}
          />
        </Group>
      </RoomSlot>
    </div>
  );
}
