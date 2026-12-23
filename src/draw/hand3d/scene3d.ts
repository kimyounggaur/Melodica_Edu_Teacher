// 3D 장면 (6차시 건반 칸, B안): 멜로디카 + 오른손 + 조명 하나를 캔버스 한 장에 그린다.
//  · 왼쪽 큰 칸은 건반 너머 위에서 내려다본 시점, 오른쪽 칸은 옆모습이다. 같은 장면을 겹치지 않는 두 자리(stageLayout)에 나눠 그린다.
//  · 상태(손가락 누름, 건반 누름)는 목표값을 받아 움직임 규칙(hand3dModel)대로 조금씩 옮긴다. 시간은 화면 쪽 루프가 넘겨준다.
//  · 장면은 캔버스마다 한 번만 만든다. 건반 범위가 바뀌면 건반 모형만 갈아 끼운다(setRange): 캔버스의 WebGL 은 한 번 닫으면 다시 열 수 없다.
import * as THREE from 'three';
import type { Position } from '../../music/domain';
import type { HandAssets } from './assets';
import {
  clamp01, contactAmount, fingerOf, FINGER_COUNT, handInRange, middleKeyOf, pressTargets, stepPress,
  type Contact,
} from './hand3dModel';
import { createHandRig, type HandRig } from './handRig';
import { buildMelodica3D } from './melodica3d';
import { BLACK_LEN, BLACK_W, CM, KEY, stageLayout, WHITE_LEN, type ScreenRect, type StageLayout } from './stageLayout';

const RAD = Math.PI / 180;
/** 손 뿌리 그룹을 손목 쪽으로 기울이는 양(라디안, 누름 값 1일 때) — 시안과 같다 */
const WRIST_TILT = 0.01;
/** 손끝에서 번호표 가운데까지의 거리(cm, 건반 안쪽으로). 손톱과 이름표 사이에 번호표가 들어간다 */
const BADGE_LIFT = 1.72;

/** 시점. 고도가 90을 넘으면 건반 너머에서 내려다본다(좌우는 연주자와 같다). width·center 는 cm, 장면은 미터다. */
type ViewSpec = { el: number; az: number; width: number; center: readonly [number, number]; follow?: boolean };
/** 큰 칸: 폭과 가운데는 자리 나누기(stageLayout)가 정한다 */
const TOP_ANGLE = { el: 115, az: 0 };
/** 옆모습: 손을 따라간다 */
const SIDE_VIEW: ViewSpec = { el: 17, az: -118, width: 11.8, center: [0.9, 2.1], follow: true };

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
  /** 건반 범위를 바꾼다. 건반 모형만 다시 만든다 */
  setRange: (low: number, high: number) => void;
  /** 목표값을 적는다. 움직임은 step 이 조금씩 옮긴다. */
  setFrame: (frame: HandFrame) => void;
  /** 한 걸음 움직인다. 아직 움직이고 있으면 true */
  step: (dt: number) => boolean;
  /** 3D 칸의 크기(무대 px)와 그림 배율을 정한다 */
  resize: (width: number, height: number, dpr: number) => void;
  /** 지금 상태를 그린다 */
  render: () => void;
  /** 두 칸의 자리와 배율 */
  layout: () => StageLayout;
  /** 건반 한 개가 화면에서 차지하는 네모(3D 칸 안의 무대 px) */
  keyRect: (midi: number) => ScreenRect;
  /** 건반 가운데 줄에서 앞 끝부터 안쪽으로 `depth` cm 들어간 곳의 화면 자리. 이름표를 놓는 데 쓴다 */
  keyPoint: (midi: number, depth: number) => { x: number; y: number };
  /** 손가락 1~5의 번호표 자리. 손이 안 보이면 null */
  badgeAt: (finger: number) => { x: number; y: number } | null;
  dispose: () => void;
};

/** 장면을 만든다. 처음 건반 범위는 low~high 다. */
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

  let range = { low, high };
  let mel = buildMelodica3D(low, high);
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
  let shown: HandFrame | null = null;
  let handShown = true;
  let reduced = false;
  let holderX = 0;
  let layout = stageLayout(1, 1);
  let stageHeight = 1;
  let pixelRatio = 1;
  let topCamera = cameraFor({ ...TOP_ANGLE, width: 1, center: [0, 0] }, layout.main);
  const pointer = new THREE.Vector3();

  /**
   * 손가락과 건반을 목표 쪽으로 한 걸음 옮긴다. 손끝이 닿은 뒤부터 건반이 내려간다(시안과 같다).
   * 아직 목표에 닿지 않았으면 true. 값이 변했는지로 판단하지 않는다: 막 깨어난 첫 걸음은 지난 시간이 0이라 값이 그대로다.
   */
  function advance(dt: number): boolean {
    let moving = false;
    for (let i = 0; i < FINGER_COUNT; i++) {
      const target = fingerTargets[i] ?? 0;
      const next = stepPress(fingers[i] ?? 0, target, dt, reduced);
      if (next !== target) moving = true;
      fingers[i] = next;
    }
    for (const midi of mel.keys.keys()) {
      const finger = fingerOf(midi, position);
      const contact = finger !== null ? contactOf(finger) : undefined;
      if (downKeys.has(midi) && contact && finger !== null) {
        keyAmount.set(midi, contactAmount(contact, fingers[finger - 1] ?? 0)); // 손가락을 따라 내려간다
        continue;
      }
      const target = downKeys.has(midi) ? 1 : 0;
      const next = stepPress(keyAmount.get(midi) ?? 0, target, dt, reduced);
      if (next !== target) moving = true;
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
  function cameraFor(view: ViewSpec, rect: ScreenRect): THREE.OrthographicCamera {
    const a = view.az * RAD;
    const e = view.el * RAD;
    const dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    const half = (view.width * CM) / 2;
    const tall = (half * rect.height) / Math.max(1, rect.width);
    const camera = new THREE.OrthographicCamera(-half, half, tall, -tall, 0.05, 5);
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

  /** 한 칸에 그린다. 칸 밖은 건드리지 않는다. WebGL 의 y 는 아래에서 위로 센다 */
  function draw(rect: ScreenRect, camera: THREE.Camera): void {
    const [x, y, w, h] = [rect.x, stageHeight - rect.y - rect.height, rect.width, rect.height].map((v) => Math.round(v * pixelRatio));
    if (!w || !h) return;
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.setScissorTest(true);
    renderer.render(scene, camera);
  }

  /** 3D 점(미터)이 큰 칸에서 보이는 자리(3D 칸 안의 무대 px) */
  function toStage(x: number, y: number, z: number): { x: number; y: number } {
    pointer.set(x, y, z).project(topCamera);
    const { main } = layout;
    return { x: main.x + ((pointer.x + 1) / 2) * main.width, y: main.y + ((1 - pointer.y) / 2) * main.height };
  }

  function setFrame(frame: HandFrame): void {
    shown = frame;
    position = frame.position;
    reduced = frame.reduced;
    fingerTargets = pressTargets(frame.position, frame.pressed, frame.resting);
    downKeys = new Set(frame.down);
    lessonKeys = new Set(frame.lesson);
    playable = frame.range;
    holderX = mel.xOf(middleKeyOf(frame.position));
    handShown = frame.handVisible && handInRange(frame.position, range.low, range.high);
    apply();
  }

  return {
    setRange(nextLow, nextHigh) {
      if (nextLow === range.low && nextHigh === range.high) return;
      range = { low: nextLow, high: nextHigh };
      scene.remove(mel.root);
      mel.dispose();
      mel = buildMelodica3D(nextLow, nextHigh);
      scene.add(mel.root);
      keyAmount.clear();
      if (shown) setFrame(shown);
    },
    setFrame,
    step(dt) {
      const moving = advance(dt);
      apply();
      return moving;
    },
    resize(width, height, dpr) {
      stageHeight = height;
      pixelRatio = dpr;
      renderer.setSize(Math.max(1, Math.round(width * dpr)), Math.max(1, Math.round(height * dpr)), false);
      layout = stageLayout(width, height);
      const { main, origin, scale } = layout;
      const wide = main.width / scale;
      topCamera = cameraFor({ ...TOP_ANGLE, width: wide, center: [origin.x + wide / 2, origin.y - main.height / scale / 2] }, main);
    },
    render() {
      draw(layout.main, topCamera);
      mel.leftEnd.visible = false; // 옆모습은 왼쪽에서 본다: 왼쪽 끝 덮개가 손을 가리지 않게 뺀다
      draw(layout.side, cameraFor(SIDE_VIEW, layout.side));
      mel.leftEnd.visible = true;
    },
    layout: () => layout,
    keyRect(midi) {
      const key = mel.keys.get(midi);
      if (!key) return { x: 0, y: 0, width: 0, height: 0 };
      const half = (key.black ? BLACK_W : KEY) / 2;
      const front = key.black ? BLACK_LEN - WHITE_LEN : 0;
      const back = toStage((key.x - half) * CM, 0, -WHITE_LEN * CM);
      const near = toStage((key.x + half) * CM, 0, front * CM);
      return { x: back.x, y: back.y, width: near.x - back.x, height: near.y - back.y };
    },
    keyPoint: (midi, depth) => toStage(mel.xOf(midi), 0, -depth * CM),
    badgeAt(finger) {
      if (!handShown) return null;
      const tip = rig.tipAt(finger, fingers[finger - 1] ?? 0);
      return toStage(holderX + tip.x, tip.y, tip.z - BADGE_LIFT * CM);
    },
    dispose() {
      mel.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
