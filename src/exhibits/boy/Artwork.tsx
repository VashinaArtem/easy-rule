import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { compositionZone } from '../../app/composition';
import { RoomSlot, useRoom } from '../../app/room';
import { boolCodec, enumCodec, numberCodec, useUrlState } from '../../hooks/useUrlState';
import { formatNumber, useLang, useT, type Text } from '../../i18n/lang';
import { S } from '../../i18n/strings';
import { LiveNumber } from '../../ui/LiveNumber';
import { Group, Slider, Toggle } from '../../ui/controls';
import type { ArtworkProps } from '../types';
import { buildBoyMesh, nonOrientableLoopState } from './math';

type PresetId = 'boy' | 'mobius' | 'opaque';

interface BoyPreset {
  id: PresetId;
  name: { ru: string; en: string };
  note: { ru: string; en: string };
  width: number;
  translucent: boolean;
  yaw: number;
  pitch: number;
}

const PRESETS: readonly BoyPreset[] = [
  {
    id: 'boy',
    name: { ru: 'Поверхность Боя (прозрачная)', en: 'Boy’s surface (translucent)' },
    note: { ru: 'видны три листа и стрелка внутри', en: 'reveals inner sheets and the arrow' },
    width: 1.0,
    translucent: true,
    yaw: 0.72,
    pitch: 0.28,
  },
  {
    id: 'mobius',
    name: { ru: 'Лента Мёбиуса', en: 'Möbius strip' },
    note: { ru: 'узкая полоса с одним краем', en: 'narrow band with one edge' },
    width: 0.24,
    translucent: false,
    yaw: 0.38,
    pitch: 0.48,
  },
  {
    id: 'opaque',
    name: { ru: 'Плотный фарфор', en: 'Opaque porcelain' },
    note: { ru: 'сплошная атласная глазурь (w = 1)', en: 'solid satin glaze (w = 1)' },
    width: 1.0,
    translucent: false,
    yaw: 0.52,
    pitch: 0.32,
  },
];

const presetCodec = enumCodec<PresetId>(['boy', 'mobius', 'opaque']);
const widthCodec = numberCodec(0.18, 1.0, 2);

const L = {
  presets: { ru: 'Пресеты', en: 'Presets' },
  walk: { ru: 'Пустить стрелку', en: 'Walk normal' },
  stop: { ru: 'Пауза стрелки', en: 'Pause arrow' },
  translucentBtn: { ru: 'Прозрачность', en: 'Translucent' },
  widthLabel: { ru: 'Ширина ленты', en: 'Strip width' },
  translucentLabel: { ru: 'Полупрозрачный фарфор', en: 'Translucent porcelain' },
  loopPos: { ru: 'Положение стрелки', en: 'Normal position' },
  hint: {
    ru: 'Вращайте фарфор и следите за латунной стрелкой: за 1 круг она переворачивается вверх ногами.',
    en: 'Orbit the porcelain and follow the brass arrow: 1 loop flips it upside down.',
  },
  statusLoop1: { ru: 'Круг 1 из 2 · латунная стрелка обходит поверхность внутри', en: 'Loop 1 of 2 · brass normal traveling around the surface' },
  statusFlipped: { ru: '1 круг пройден · та же точка, но стрелка перевёрнута вверх ногами!', en: '1 loop complete · same point, normal arrow is upside down!' },
  statusLoop2: { ru: 'Круг 2 из 2 · стрелка возвращается в исходную сторону', en: 'Loop 2 of 2 · arrow returning to its starting orientation' },
  statusRestored: { ru: '2 круга пройдены · стрелка вернулась в исходное положение', en: '2 loops complete · normal arrow restored' },
  groupExplore: { ru: 'Топология и материал', en: 'Topology & porcelain' },
} as const satisfies Record<string, Text>;

const SATIN_VS = `
varying vec3 vNormal;
varying vec3 vViewPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mv.xyz;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}
`;

// Uniform satin porcelain — intentionally ONE color on both gl_FrontFacing sides
// because a non-orientable surface has only ONE side!
const SATIN_FS = `
precision highp float;
uniform float uAlpha;
varying vec3 vNormal;
varying vec3 vViewPos;
varying vec2 vUv;

const vec3 PORCELAIN = vec3(0.9569, 0.9529, 0.9373); // #F4F3EF
const vec3 SHADOW_TINT = vec3(0.84, 0.85, 0.88);

void main() {
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(vViewPos);

  vec3 L1 = normalize(vec3(-0.52, 0.80, 0.58));
  vec3 L2 = normalize(vec3( 0.68, 0.14, 0.50));
  vec3 L3 = normalize(vec3( 0.00,-0.80, 0.35));

  float d1 = max(dot(N, L1), 0.0);
  float d2 = max(dot(N, L2), 0.0);
  float bounce = max(dot(N, L3), 0.0);

  // Subtle ceramic rib lines along r and theta so self-intersections read crisply
  float gR = abs(fract(vUv.y * 8.0) - 0.5);
  float gU = abs(fract(vUv.x * 18.0) - 0.5);
  float rib = 1.0 - 0.035 * (smoothstep(0.46, 0.50, gR) + smoothstep(0.47, 0.50, gU));

  vec3 H = normalize(L1 + V);
  float spec = pow(max(dot(N, H), 0.0), 48.0) * 0.28;
  float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);

  vec3 diffuseCol = mix(SHADOW_TINT, PORCELAIN, clamp(0.32 + 0.62 * d1 + 0.16 * d2 + 0.08 * bounce, 0.0, 1.0));
  vec3 col = diffuseCol * rib + vec3(spec) + vec3(0.88, 0.90, 0.95) * fresnel * 0.16;

  float alpha = mix(uAlpha, min(1.0, uAlpha + 0.28), fresnel);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
}
`;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export default function BoyExhibit({ reducedMotion }: ArtworkProps) {
  const t = useT();
  const lang = useLang();
  const room = useRoom();
  const sideOpen = room.sheet !== null;

  const [presetId, setPresetId] = useUrlState<PresetId>('p', 'boy', presetCodec);
  const preset = useMemo(() => PRESETS.find((p) => p.id === presetId) ?? PRESETS[0], [presetId]);

  const [width, setWidth] = useUrlState('w', preset.width, widthCodec);
  const [translucent, setTranslucent] = useUrlState('tr', preset.translucent, boolCodec);
  const [walking, setWalking] = useState(!reducedMotion);
  const [loopS, setLoopS] = useState(0.18); // start with the brass normal arrow facing the viewer!
  const [menu, setMenu] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camRef = useRef({ yaw: preset.yaw, pitch: preset.pitch });
  const loopSRef = useRef(0);
  loopSRef.current = loopS;

  const prevPresetRef = useRef(preset.id);
  if (prevPresetRef.current !== preset.id) {
    prevPresetRef.current = preset.id;
    setWidth(preset.width);
    setTranslucent(preset.translucent);
    camRef.current = { yaw: preset.yaw, pitch: preset.pitch };
  }

  const threeRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    group: THREE.Group;
    surfaceMesh: THREE.Mesh;
    surfaceMat: THREE.ShaderMaterial;
    edgeLine: THREE.Line;
    trailLine: THREE.Line;
    arrowGroup: THREE.Group;
    baseDot: THREE.Mesh;
    startArrowGroup: THREE.Group;
  } | null>(null);

  const sideOpenRef = useRef(sideOpen);
  sideOpenRef.current = sideOpen;

  const renderScene = () => {
    const tr = threeRef.current;
    const canvas = canvasRef.current;
    if (!tr || !canvas) return;
    const W = canvas.clientWidth || 1200;
    const H = canvas.clientHeight || 800;
    const z = compositionZone(W, H, sideOpenRef.current);
    const offX = (z.x + z.w * 0.5) - W * 0.5;
    const offY = (z.y + z.h * 0.5) - H * 0.5;
    tr.camera.position.z = W < H ? 9.2 : 6.2;
    tr.camera.setViewOffset(W, H, -offX, -offY, W, H);
    tr.group.rotation.set(camRef.current.pitch, camRef.current.yaw, 0);
    tr.renderer.render(tr.scene, tr.camera);
  };

  // Update brass normal arrow + cobalt trail along the equator loop
  const updateNormalArrow = (sVal: number) => {
    const tr = threeRef.current;
    if (!tr) return;
    const st = nonOrientableLoopState(sVal);
    const p = new THREE.Vector3(st.pos[0], st.pos[1], st.pos[2]);
    const n = new THREE.Vector3(st.normal[0], st.normal[1], st.normal[2]).normalize();
    tr.arrowGroup.position.copy(p);
    tr.arrowGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);

    // Update cobalt trail line up to current sVal (capped at 1.0 full geometric loop)
    const steps = 120;
    const maxS = Math.max(0.005, Math.min(2, sVal));
    const count = Math.max(2, Math.floor((Math.min(1, maxS) / 1) * steps) + 1);
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const si = (i / (count - 1)) * Math.min(1, maxS);
      const q = nonOrientableLoopState(si);
      // Lift trail a hair along normal to avoid z-fighting
      pts[i * 3] = q.pos[0] + q.normal[0] * 0.012;
      pts[i * 3 + 1] = q.pos[1] + q.normal[1] * 0.012;
      pts[i * 3 + 2] = q.pos[2] + q.normal[2] * 0.012;
    }
    const oldG = tr.trailLine.geometry;
    const newG = new THREE.BufferGeometry();
    newG.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    tr.trailLine.geometry = newG;
    oldG.dispose();
    tr.trailLine.visible = sVal > 0.005;

    // Ghost reference arrow at s = 0 so the 180° flip is unmistakable when s approaches 1!
    tr.startArrowGroup.visible = sVal > 0.06;
  };

  // Initialize Three.js scene
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0xd4d6d2, 1);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0.1, 6.2);

    const group = new THREE.Group();
    scene.add(group);

    // Satin porcelain Boy's surface
    const surfaceMat = new THREE.ShaderMaterial({
      vertexShader: SATIN_VS,
      fragmentShader: SATIN_FS,
      uniforms: { uAlpha: { value: 1.0 } },
      side: THREE.DoubleSide,
      transparent: false,
      depthWrite: true,
    });
    const surfaceMesh = new THREE.Mesh(new THREE.BufferGeometry(), surfaceMat);
    group.add(surfaceMesh);

    // Cobalt boundary curve when cut open into a Möbius strip (w < 1)
    const edgeLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x1f3fd1, transparent: true, opacity: 0.9 }),
    );
    group.add(edgeLine);

    // Cobalt trail left behind by the gliding normal arrow
    const trailLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x1f3fd1, transparent: true, opacity: 0.95 }),
    );
    group.add(trailLine);

    // Helper to build a 3D brass normal arrow (length ~0.58)
    const makeArrow = (color: number, opacity: number) => {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color,
        metalness: 0.45,
        roughness: 0.32,
        transparent: opacity < 1,
        opacity,
      });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 16), mat);
      shaft.position.y = 0.21;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.16, 18), mat);
      tip.position.y = 0.49;
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.044, 16, 12), mat);
      g.add(shaft, tip, foot);
      return g;
    };

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(-2, 4, 3);
    const fillLight = new THREE.AmbientLight(0xeeeae0, 1.1);
    scene.add(keyLight, fillLight);

    // Active brass normal arrow (#B8913A)
    const arrowGroup = makeArrow(0xb8913a, 1.0);
    group.add(arrowGroup);

    // Translucent reference arrow parked at s = 0 so viewer immediately sees 180° flip!
    const startArrowGroup = makeArrow(0x1f3fd1, 0.42);
    const s0 = nonOrientableLoopState(0);
    startArrowGroup.position.set(s0.pos[0], s0.pos[1], s0.pos[2]);
    startArrowGroup.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(s0.normal[0], s0.normal[1], s0.normal[2]).normalize(),
    );
    startArrowGroup.visible = false;
    group.add(startArrowGroup);

    // Soft studio contact shadow
    const shCanvas = document.createElement('canvas');
    shCanvas.width = 128;
    shCanvas.height = 128;
    const sctx = shCanvas.getContext('2d')!;
    const grad = sctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(27, 30, 36, 0.22)');
    grad.addColorStop(0.6, 'rgba(27, 30, 36, 0.07)');
    grad.addColorStop(1, 'rgba(27, 30, 36, 0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 128, 128);
    const shTex = new THREE.CanvasTexture(shCanvas);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 3.8),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -1.75;
    scene.add(shadow);

    const baseDot = new THREE.Mesh();
    threeRef.current = {
      renderer, scene, camera, group,
      surfaceMesh, surfaceMat, edgeLine, trailLine,
      arrowGroup, baseDot, startArrowGroup,
    };

    const syncSize = () => {
      const w = canvas.clientWidth || 1200;
      const h = canvas.clientHeight || 800;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderScene();
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);

    return () => {
      ro.disconnect();
      surfaceMesh.geometry.dispose();
      surfaceMat.dispose();
      edgeLine.geometry.dispose();
      trailLine.geometry.dispose();
      shTex.dispose();
      (shadow.material as THREE.Material).dispose();
      shadow.geometry.dispose();
      renderer.dispose();
      threeRef.current = null;
    };
  }, []);

  // Rebuild Boy / Möbius geometry whenever width changes
  useEffect(() => {
    const tr = threeRef.current;
    if (!tr) return;
    const data = buildBoyMesh(width, 52, 120);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
    g.setIndex(new THREE.BufferAttribute(data.indices, 1));
    tr.surfaceMesh.geometry.dispose();
    tr.surfaceMesh.geometry = g;

    const eg = new THREE.BufferGeometry();
    if (data.edgePositions.length > 0) {
      eg.setAttribute('position', new THREE.BufferAttribute(data.edgePositions, 3));
      tr.edgeLine.visible = true;
    } else {
      tr.edgeLine.visible = false;
    }
    tr.edgeLine.geometry.dispose();
    tr.edgeLine.geometry = eg;

    updateNormalArrow(loopSRef.current);
    renderScene();
  }, [width]);

  // Update porcelain translucency
  useEffect(() => {
    const tr = threeRef.current;
    if (!tr) return;
    tr.surfaceMat.uniforms.uAlpha.value = translucent ? 0.44 : 1.0;
    tr.surfaceMat.transparent = translucent;
    tr.surfaceMat.depthWrite = !translucent;
    tr.surfaceMat.needsUpdate = true;
    renderScene();
  }, [translucent]);

  // Sync manual loopS slider
  useEffect(() => {
    updateNormalArrow(loopS);
    renderScene();
  }, [loopS, sideOpen]);

  // Animate normal arrow continuously along the 2-circuit non-orientable loop
  useEffect(() => {
    if (!walking) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const next = (loopSRef.current + dt * 0.22) % 2;
      setLoopS(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [walking]);

  // Manual pointer orbit (no auto-rotation)
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    let activeId: number | null = null;
    let lx = 0, ly = 0;

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      c.setPointerCapture(e.pointerId);
      activeId = e.pointerId;
      lx = e.clientX;
      ly = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      camRef.current = {
        yaw: camRef.current.yaw + dx * 0.008,
        pitch: clamp(camRef.current.pitch + dy * 0.008, -1.35, 1.35),
      };
      renderScene();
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

  const loopStatus =
    loopS >= 1.9
      ? t(L.statusRestored)
      : loopS >= 0.92 && loopS <= 1.25
        ? t(L.statusFlipped)
        : loopS > 1.25
          ? t(L.statusLoop2)
          : t(L.statusLoop1);

  return (
    <div className="art">
      <canvas ref={canvasRef} className="art-canvas" aria-label="Boy's surface ceramic sculpture" />

      <RoomSlot slot="rule">
        <span className="hlabel__formula">
          ℝP² · z ∼ −z · w ={' '}
          <LiveNumber
            value={width}
            min={0.18}
            max={1.0}
            step={(v, dir, big) => Number(clamp(v + dir * (big ? 0.1 : 0.04), 0.18, 1.0).toFixed(2))}
            width={4}
            label={t(L.widthLabel)}
            onChange={setWidth}
            format={(v) => formatNumber(v, 2, lang)}
          />
        </span>
      </RoomSlot>

      <RoomSlot slot="hint">{walking ? loopStatus : t(L.hint)}</RoomSlot>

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
          aria-pressed={translucent}
          onClick={() => setTranslucent(!translucent)}
        >
          {t(L.translucentBtn)}
        </button>
        <button
          type="button"
          className="hbtn"
          aria-pressed={walking}
          onClick={() => setWalking((w) => !w)}
        >
          {t(walking ? L.stop : L.walk)}
        </button>
        <button type="button" className="hbtn" aria-expanded={room.sheet !== null} onClick={() => room.setSheet(room.sheet ? null : 'understand')}>
          {t(S.aboutBtn)}
        </button>
      </div>

      <RoomSlot slot="understand">
        <Slider
          label={t(L.widthLabel)}
          value={width}
          min={0.18}
          max={1.0}
          step={0.02}
          onChange={setWidth}
          format={(v) => (v >= 0.99 ? 'ℝP²' : `${Math.round(v * 100)}%`)}
        />
        <Slider
          label={t(L.loopPos)}
          value={loopS}
          min={0}
          max={2}
          step={0.01}
          onChange={(v) => {
            setWalking(false);
            setLoopS(v);
          }}
          format={(v) => `${formatNumber(v, 2, lang)}×`}
        />
        <p className="panel__status">{loopStatus}</p>
      </RoomSlot>

      <RoomSlot slot="explore">
        <Group title={t(L.groupExplore)}>
          <Toggle
            label={t(L.translucentLabel)}
            checked={translucent}
            onChange={setTranslucent}
          />
          <Slider
            label={t(L.widthLabel)}
            value={width}
            min={0.18}
            max={1.0}
            step={0.02}
            onChange={setWidth}
            format={(v) => (v >= 0.99 ? 'ℝP²' : `${Math.round(v * 100)}%`)}
          />
        </Group>
      </RoomSlot>
    </div>
  );
}
