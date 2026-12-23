// 멜로디카 3D 본체와 건반. 모형은 시안과 같은 cm 치수로 만들고, 뿌리 그룹을 0.01배 해서 장면을 미터로 맞춘다.
// 흰건반 윗면이 y=0, 흰건반 앞 끝이 z=0, 연주자는 +z 쪽에 있다. 건반은 뒤 끝을 축으로 앞이 내려간다.
// 취구·호스(왼쪽 끝)는 만들지 않는다: 건반 칸의 두 시점에서는 보이지 않는 부분이다.
import * as THREE from 'three';
import { isBlack } from '../../music/domain';
import { BLACK_LEN, BLACK_W, CM, END_LEFT, END_RIGHT, KEY, WHITE_LEN } from './stageLayout';

/** 눌린 건반이 앞 끝에서 내려가는 깊이(cm). 건반 치수(keyboard.py)와 같다. */
const DIP = 0.42;

export type MelodicaKey = {
  midi: number;
  black: boolean;
  /** 건반 가운데의 x (cm). 손가락 자리를 맞출 때 쓴다 */
  x: number;
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  base: THREE.Color;
};

export type Melodica3D = {
  root: THREE.Group;
  /** 왼쪽 끝 덮개. 옆모습에서는 가린다 */
  leftEnd: THREE.Group;
  keys: Map<number, MelodicaKey>;
  /** 건반 가운데의 x (미터) */
  xOf: (midi: number) => number;
  /** 0~1 만큼 누른다 */
  press: (midi: number, t: number) => void;
  /** 색을 덧칠한다. null 이면 본래 색 */
  tint: (midi: number, color: THREE.ColorRepresentation | null) => void;
  dispose: () => void;
};

/** 모서리를 둥글린 상자. 상자의 가운데가 원점이다. */
function roundedBox(w: number, h: number, d: number, r: number, seg = 3): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const x = -w / 2 + r;
  const y = -d / 2 + r;
  const W = w - 2 * r;
  const D = d - 2 * r;
  const k = Math.min(r, (0.999 * Math.min(w, d)) / 2);
  s.moveTo(x, y - k);
  s.lineTo(x + W, y - k);
  s.absarc(x + W, y, k, -Math.PI / 2, 0);
  s.lineTo(x + W + k, y + D);
  s.absarc(x + W, y + D, k, 0, Math.PI / 2);
  s.lineTo(x, y + D + k);
  s.absarc(x, y + D, k, Math.PI / 2, Math.PI);
  s.lineTo(x - k, y);
  s.absarc(x, y, k, Math.PI, 1.5 * Math.PI);
  const b = Math.min(r * 0.7, h * 0.32);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: seg, curveSegments: 6,
  });
  g.translate(0, 0, -(h - 2 * b) / 2);
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

/** 흰건반 옆모습: 앞이 살짝 둥글고 앞면이 아래로 내려온다 */
function whiteGeometry(w: number): THREE.BufferGeometry {
  return roundedBox(w, 1.15, WHITE_LEN, 0.14, 3).translate(0, -0.575, -WHITE_LEN / 2);
}

/** 검은건반: 위로 갈수록 좁아지고 앞이 비스듬하다 */
function blackGeometry(): THREE.BufferGeometry {
  const h = 1.0;
  const g = roundedBox(BLACK_W, h, BLACK_LEN, 0.16, 3).translate(0, h / 2, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / h;
    const z = p.getZ(i);
    p.setX(i, p.getX(i) * (1 - 0.14 * y));
    if (z > 0) p.setZ(i, z - 0.42 * y * (z / (BLACK_LEN / 2)));
  }
  g.computeVertexNormals();
  return g.translate(0, -0.02, 0);
}

/** 글씨판 한 장 (MELODICA). 캔버스로 그린다. */
function labelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (g) {
    g.font = '700 74px "Helvetica Neue",Arial,sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#e9dfc6';
    if ('letterSpacing' in g) g.letterSpacing = '26px';
    g.fillText('MELODICA', 525, 66);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** 건반 범위 low~high(포함)의 멜로디카를 만든다. */
export function buildMelodica3D(low: number, high: number): Melodica3D {
  const root = new THREE.Group();
  root.scale.setScalar(CM);
  const whites: number[] = [];
  for (let m = low; m <= high; m++) if (!isBlack(m)) whites.push(m);
  const width = whites.length * KEY;
  const left = -width / 2;
  const bodyW = width + END_LEFT + END_RIGHT;
  const cx = (END_RIGHT - END_LEFT) / 2;
  const mat = {
    white: new THREE.MeshPhysicalMaterial({ color: '#f7f4ea', roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
    black: new THREE.MeshPhysicalMaterial({ color: '#15242a', roughness: 0.5, specularIntensity: 0.6, clearcoat: 0.12, clearcoatRoughness: 0.4 }),
    shell: new THREE.MeshPhysicalMaterial({ color: '#1f6d69', roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.25 }),
    dark: new THREE.MeshStandardMaterial({ color: '#0e2f35', roughness: 0.7 }),
    metal: new THREE.MeshStandardMaterial({ color: '#c9cbb8', roughness: 0.3, metalness: 0.75 }),
  };
  const geometries: THREE.BufferGeometry[] = [];
  const own = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const add = (geo: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = root) => {
    const o = new THREE.Mesh(own(geo), material);
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  };

  const keys = new Map<number, MelodicaKey>();
  const wg = whiteGeometry(KEY - 0.07);
  const bg = blackGeometry();
  const angle = Math.asin(DIP / WHITE_LEN);
  let wi = 0;
  for (let m = low; m <= high; m++) {
    const black = isBlack(m);
    const pivot = new THREE.Group();
    const x = black ? left + wi * KEY : left + (wi + 0.5) * KEY;
    pivot.position.set(x, 0, -WHITE_LEN);
    const material = (black ? mat.black : mat.white).clone();
    const mesh = add(black ? bg : wg, material, 0, 0, black ? BLACK_LEN / 2 : WHITE_LEN, pivot);
    root.add(pivot);
    keys.set(m, { midi: m, black, x, pivot, mesh, base: material.color.clone() });
    if (!black) wi++;
  }

  // 본체: 울림통, 바닥, 앞 턱, 양 끝, 소리 구멍, 글씨판
  add(roundedBox(bodyW, 2.5, 2.7, 0.42, 5), mat.shell, cx, -0.45, -WHITE_LEN - 1.32);
  add(roundedBox(bodyW, 2.1, WHITE_LEN + 1.3, 0.4, 4), mat.shell, cx, -2.45, -WHITE_LEN / 2 + 0.35);
  add(new THREE.BoxGeometry(width + 0.1, 0.6, WHITE_LEN), mat.dark, 0, -1.5, -WHITE_LEN / 2);
  const leftEnd = new THREE.Group();
  root.add(leftEnd);
  add(roundedBox(END_LEFT - 0.06, 2.55, WHITE_LEN + 1.1, 0.4, 4), mat.shell, left - END_LEFT / 2, -1.02, -WHITE_LEN / 2 + 0.42, leftEnd);
  add(roundedBox(END_RIGHT - 0.06, 2.55, WHITE_LEN + 1.1, 0.4, 4), mat.shell, -left + END_RIGHT / 2, -1.02, -WHITE_LEN / 2 + 0.42);
  const slot = roundedBox(0.16, 0.1, 0.9, 0.07, 2);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i++) add(slot, mat.dark, cx + side * (bodyW * 0.2 + i * 0.36), 0.79, -WHITE_LEN - 1.4).castShadow = false;
  }
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 20), mat.metal, left - END_LEFT / 2, 0.26, 0.35, leftEnd);
  // 옆모습에서는 이 덮개를 빼고 그린다: 그림자만 남아 도 건반 옆면에 얼룩이 지지 않게 한다
  for (const part of leftEnd.children) part.castShadow = false;
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 20), mat.metal, -left + END_RIGHT / 2, 0.26, 0.35);
  const label = new THREE.Mesh(
    own(new THREE.PlaneGeometry(6.4, 0.8)),
    new THREE.MeshBasicMaterial({ map: labelTexture(), transparent: true, depthWrite: false }),
  );
  label.rotation.x = -Math.PI / 2;
  label.position.set(cx, 0.812, -WHITE_LEN - 1.4);
  root.add(label);

  return {
    root,
    leftEnd,
    keys,
    xOf: (midi) => (keys.get(midi)?.x ?? 0) * CM,
    press(midi, t) {
      const k = keys.get(midi);
      if (k) k.pivot.rotation.x = angle * t;
    },
    tint(midi, color) {
      const k = keys.get(midi);
      if (!k) return;
      const m = k.mesh.material as THREE.MeshPhysicalMaterial;
      if (color === null) m.color.copy(k.base);
      else m.color.set(color);
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of Object.values(mat)) m.dispose();
      for (const k of keys.values()) (k.mesh.material as THREE.Material).dispose();
      label.material.map?.dispose();
      (label.material as THREE.Material).dispose();
    },
  };
}
