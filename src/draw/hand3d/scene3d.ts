// 3D 장면 (6차시 건반 칸, B안): 멜로디카 + 오른손 + 조명 하나를 캔버스 한 장에 그린다.
//  · 큰 그림은 건반 위에서 내려다본 시점(TOP), 오른쪽 위 작은 칸은 옆모습(SIDE)이다. 같은 캔버스를 두 번 나눠 그린다.
//  · 상태(손가락 누름, 건반 누름)는 목표값을 받아 움직임 규칙(hand3dModel)대로 조금씩 옮긴다. 시간은 화면 쪽 루프가 넘겨준다.
//  · 건반은 광선으로 가리킨다: 손가락 눌림과 같은 건반 모양으로 누름을 알린다(키 입력은 화면 쪽 명령이 보낸다).
import * as THREE from 'three';
import type { Position } from '../../music/domain';
import type { HandAssets } from './assets';
import {
  clamp01, contactAmount, fingerOf, FINGER_COUNT, middleKeyOf, pressTargets, stepPress,
  type Contact,
} from './hand3dModel';
import { createHandRig, type HandRig } from './handRig';
import { buildMelodica3D, CM, type Melodica3D } from './melodica3d';

const RAD = Math.PI / 180;
/** 손 뿌리 그룹을 손목 쪽으로 기울이는 양(라디안, 누름 값 1일 때) — 시안과 같다 */
const WRIST_TILT = 0.01;
/** 옆모습 칸의 가로 비율(캔버스 가로에 대한) */
const INSET_SHARE = 0.36;
const INSET_ASPECT = 0.72;
const INSET_MAX_HEIGHT = 0.64;
const INSET_MARGIN = 0.02;
const INSET_BACKGROUND = '#fbf8f0';

/** 시점. 고도가 90을 넘으면 건반 너머에서 내려다본다(좌우는 연주자와 같다). width·center 는 cm, 장면은 미터다. */
type ViewSpec = { el: number; az: number; width: number; center: readonly [number, number]; follow?: boolean; hideLeftEnd?: boolean };
export const TOP_VIEW: ViewSpec = { el: 115, az: 0, width: 20.5, center: [0, 1.95] };
export const SIDE_VIEW: ViewSpec = { el: 17, az: -118, width: 11.8, center: [0.9, 2.1], follow: true, hideLeftEnd: true };

export type ScreenRect = { x: number; y: number; width: number; height: number };

export type HandFrame = {
  position: Position;
  /** 눌린 음(손이 따라 누른다) */
  pressed: number | null;
  /** 누르는 모양만 취할 음(고른 음). 눌린 음이 없을 때 쓴다 */
  resting: number | null;
  /** 건반이 내려가 있어야 할 음(눌림 표시와 지금 음) */
  down: readonly number[];
  /** 이 차시에 쓰는 음(옅은 색) */
  lesson: readonly number[];
  /** 설정한 실제 악기의 음역. 밖의 건반은 흐린 색 */
  range: { low: number; high: number } | null;
  handVisible: boolean;
  reduced: boolean;
};

export type Hand3DScene = {
  /** 목표값을 적는다. 움직임은 step 이 조금씩 옮긴다. */
  setFrame: (frame: HandFrame) => void;
  /** 한 걸음 움직인다. 아직 움직이고 있으면 true */
  step: (dt: number) => boolean;
  /** 캔버스 크기(CSS 픽셀)와 그림 배율을 정한다 */
  resize: (width: number, height: number, dpr: number) => void;
  /** 지금 상태를 그린다 */
  render: () => void;
  /** 건반 한 개가 큰 칸에서 차지하는 화면 네모(CSS 픽셀) */
  keyRect: (midi: number) => ScreenRect;
  /** 3D 점의 화면 자리(CSS 픽셀). 이름표와 손가락 번호표를 얹는 데 쓴다 */
  project: (x: number, y: number, z: number) => { x: number; y: number };
  /** 건반 가운데의 x(미터) */
  keyX: (midi: number) => number;
  /** 옆모습 칸의 화면 네모 */
  inset: () => ScreenRect;
  /** 손가락 1~5의 손끝 자리(화면 픽셀). 손이 안 보이면 null */
  tipOf: (finger: number) => { x: number; y: number } | null;
  dispose: () => void;
};

/** 건반 범위 low~high 의 장면을 만든다. 손 모형과 조명은 자료에서 한 번씩 만든다. */
export function createHand3DScene(canvas: HTMLCanvasElement, assets: HandAssets, low: number, high: number): Hand3DScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.environment = assets.env;
  scene.environmentIntensity = 0.62;
  const sun = new THREE.DirectionalLight('#fff1df', 2.7);
  sun.position.set(-0.1, 0.24, -0.07);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 6;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.00035;
  Object.assign(sun.shadow.camera, { left: -0.17, right: 0.17, top: 0.17, bottom: -0.17, near: 0.01, far: 0.6 });
  const fill = new THREE.DirectionalLight('#e6f0ff', 0.45);
  fill.position.set(0.12, 0.1, -0.12);
  const leftLight = new THREE.DirectionalLight('#fff4ea', 0.55);
  leftLight.position.set(-0.14, 0.03, 0.02);
  scene.add(sun, sun.target, fill, leftLight);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.ShadowMaterial({ opacity: 0.17 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.0352;
  floor.receiveShadow = true;
  scene.add(floor);

  const mel: Melodica3D = buildMelodica3D(low, high);
  scene.add(mel.root);
  const rig: HandRig = createHandRig(assets);
  const holder = new THREE.Group();
  holder.add(rig.root);
  scene.add(holder);
  const contacts = assets.contacts;
  const contactOf = (finger: number): Contact | undefined => contacts.find((c) => c.finger === finger);

  const fingers = Array.from({ length: FINGER_COUNT }, () => 0);
  let fingerTargets = Array.from({ length: FINGER_COUNT }, () => 0);
  const keyAmount = new Map<number, number>();
  let downKeys = new Set<number>();
  let lessonKeys = new Set<number>();
  let playable: HandFrame['range'] = null;
  let position: Position = 'c-position';
  let handShown = true;
  let reduced = false;
  let holderX = 0;
  let cssWidth = 1;
  let cssHeight = 1;
  let cssInset = { x: 0, y: 0, width: 0, height: 0 };
  let topCamera: THREE.OrthographicCamera | null = null;
  const pointer = new THREE.Vector3();
  for (const k of mel.keys.values()) k.mesh.userData.midi = k.midi;

  /** 손가락과 건반을 목표 쪽으로 한 걸음 옮긴다. 손끝이 닿은 뒤부터 건반이 내려간다(시안과 같다). */
  function advance(dt: number): boolean {
    let moving = false;
    for (let i = 0; i < FINGER_COUNT; i++) {
      const next = stepPress(fingers[i] ?? 0, fingerTargets[i] ?? 0, dt, reduced);
      if (next !== fingers[i]) moving = true;
      fingers[i] = next;
    }
    for (const [midi] of mel.keys) {
      const before = keyAmount.get(midi) ?? 0;
      const finger = fingerOf(midi, position);
      const contact = finger !== null ? contactOf(finger) : undefined;
      const isDown = downKeys.has(midi);
      const next = isDown && contact && finger !== null
        ? contactAmount(contact, fingers[finger - 1] ?? 0)
        : stepPress(before, isDown ? 1 : 0, dt, reduced);
      if (Math.abs(next - before) > 1e-6) moving = true;
      keyAmount.set(midi, next);
    }
    return moving;
  }

  /** 지금 값을 모형과 장면에 얹는다 */
  function apply(): void {
    rig.setPose(fingers);
    const max = clamp01(Math.max(0, ...fingers));
    holder.position.set(holderX, 0, 0);
    holder.rotation.x = WRIST_TILT * max;
    rig.root.visible = handShown;
    for (const midi of mel.keys.keys()) {
      mel.press(midi, keyAmount.get(midi) ?? 0);
      mel.tint(midi, tintOf(midi));
    }
    scene.updateMatrixWorld(true);
    renderer.shadowMap.needsUpdate = true;
  }

  /** 건반 색: 눌림·지금 음 > 음역 밖 > 차시 음 (2D 건반의 색 변수와 같은 값) */
  function tintOf(midi: number): string | null {
    if (downKeys.has(midi)) return '#f3c45e';
    if (playable && (midi < playable.low || midi > playable.high)) return '#b9c0bd';
    return lessonKeys.has(midi) ? '#fff0c4' : null;
  }

  /** 시점의 카메라. 옆모습은 손을 따라 움직인다. */
  function cameraFor(view: ViewSpec, aspect: number): THREE.OrthographicCamera {
    const a = view.az * RAD;
    const e = view.el * RAD;
    const dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    const half = (view.width * CM) / 2;
    const camera = new THREE.OrthographicCamera(-half, half, half / aspect, -half / aspect, 0.05, 5);
    if (view.el > 89) camera.up.set(0, 0, -1);
    const target = new THREE.Vector3(view.follow ? holderX : 0, 0, 0);
    camera.position.copy(target).addScaledVector(dir, 0.8);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    camera.position.addScaledVector(right, view.center[0] * CM).addScaledVector(up, view.center[1] * CM);
    camera.updateMatrixWorld();
    return camera;
  }

  return {
    setFrame(frame) {
      position = frame.position;
      reduced = frame.reduced;
      fingerTargets = pressTargets(frame.position, frame.pressed, frame.resting);
      downKeys = new Set(frame.down);
      lessonKeys = new Set(frame.lesson);
      playable = frame.range;
      const mid = middleKeyOf(frame.position);
      holderX = mel.xOf(mid);
      handShown = frame.handVisible && mel.keys.has(mid);
    },
    step(dt) {
      const moving = advance(dt);
      apply();
      return moving;
    },
    resize(width, height, dpr) {
      cssWidth = Math.max(1, width);
      cssHeight = Math.max(1, height);
      renderer.setSize(Math.max(1, Math.round(cssWidth * dpr)), Math.max(1, Math.round(cssHeight * dpr)), false);
      // 칸이 납작하면(좁은 배치) 높이에 맞춰 줄인다: 오른쪽 건반의 앞부분과 이름이 가려지지 않게
      const ih = Math.min(cssWidth * INSET_SHARE * INSET_ASPECT, cssHeight * INSET_MAX_HEIGHT);
      const iw = ih / INSET_ASPECT;
      cssInset = { x: cssWidth - iw - cssWidth * INSET_MARGIN, y: cssHeight * INSET_MARGIN, width: iw, height: ih };
    },
    render() {
      const W = renderer.domElement.width;
      const H = renderer.domElement.height;
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, W, H);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, true);
      topCamera = cameraFor(TOP_VIEW, W / H);
      renderer.render(scene, topCamera);

      const k = W / cssWidth;
      const iw = Math.round(cssInset.width * k);
      const ih = Math.round(cssInset.height * k);
      const ix = Math.round(cssInset.x * k);
      // WebGL 의 y 는 아래에서 위로 센다(화면 좌표 inset 과 같은 자리)
      const iy = H - ih - Math.round(cssInset.y * k);
      renderer.setScissorTest(true);
      renderer.setScissor(ix, iy, iw, ih);
      renderer.setViewport(ix, iy, iw, ih);
      renderer.setClearColor(INSET_BACKGROUND, 1);
      renderer.clear(true, true, true);
      renderer.setClearColor(0x000000, 0);
      const hide = SIDE_VIEW.hideLeftEnd ? mel.leftEnd : null;
      if (hide) hide.visible = false;
      renderer.render(scene, cameraFor(SIDE_VIEW, iw / ih));
      if (hide) hide.visible = true;
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, W, H);
    },
    keyX: (midi) => mel.xOf(midi),
    inset: () => cssInset,
    keyRect(midi) {
      const mesh = mel.keys.get(midi)?.mesh;
      if (!mesh || !topCamera) return { x: 0, y: 0, width: 0, height: 0 };
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(mesh);
      const xs: number[] = [];
      const ys: number[] = [];
      for (const x of [box.min.x, box.max.x]) {
        for (const z of [box.min.z, box.max.z]) {
          pointer.set(x, box.max.y, z).project(topCamera);
          xs.push(((pointer.x + 1) / 2) * cssWidth);
          ys.push(((1 - pointer.y) / 2) * cssHeight);
        }
      }
      const left = Math.min(...xs);
      const top = Math.min(...ys);
      return { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
    },
    project(x, y, z) {
      if (!topCamera) return { x: 0, y: 0 };
      pointer.set(x, y, z).project(topCamera);
      return { x: ((pointer.x + 1) / 2) * cssWidth, y: ((1 - pointer.y) / 2) * cssHeight };
    },
    tipOf(finger) {
      if (!handShown || !topCamera) return null;
      const tip = rig.tipAt(finger, fingers[finger - 1] ?? 0);
      pointer.set(holderX + tip.x, tip.y, tip.z).project(topCamera);
      return { x: ((pointer.x + 1) / 2) * cssWidth, y: ((1 - pointer.y) / 2) * cssHeight };
    },
    dispose() {
      mel.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
