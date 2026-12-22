// 손 모형 장치: GLB 의 뼈대와 피부를 장면에 얹고, 손가락 다섯 개의 누름 값으로 자세를 맞춘다.
// 누름 자세는 GLB 의 누름 동작(press-1~5)에서 가져온다. 누름 값 t 는 뼈를 쉬는 자세에서 누른 자세까지 섞는다.
// 살이 눌리는 모양(모프)은 손끝이 건반에 닿은 뒤부터 움직인다(contactAmount).
// 단위는 미터다(GLB 표준). 소매는 시안에서 cm 로 만들어 0.01배 하여 맞춘다.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { HandAssets } from './assets';
import { contactAmount, FINGER_COUNT, type Contact } from './hand3dModel';
import { applySkinShader } from './skinShader';

export type HandRig = {
  /** 손 전체: 뼈대, 피부, 소매 */
  root: THREE.Object3D;
  /** 손끝 자리(미터): 손가락 1~5의 쉬는 자리에서 누른 자리 사이를 `t`(0~1)로 옮긴 점. 원점은 손 3번 건반 가운데·앞 끝·윗면 */
  tipAt: (finger: number, t: number) => { x: number; y: number; z: number };
  /** 손가락 press 값(0~1)을 자세에 얹는다. press[i] 는 손가락 i+1 */
  setPose: (press: readonly number[]) => void;
};

const SLEEVE_SCALE = 0.01;
const MM = 0.001;

/** 자세 자료를 손 장치 하나로 묶는다. 같은 자료로 여러 번 불러도 장치마다 따로 만든다. */
export function createHandRig(assets: HandAssets): HandRig {
  const root = cloneSkinned(assets.gltf.scene);
  const bones = new Map<string, THREE.Bone>();
  const skins: THREE.SkinnedMesh[] = [];
  root.traverse((node) => {
    if (node instanceof THREE.Bone) bones.set(node.name, node);
    if (node instanceof THREE.SkinnedMesh) skins.push(node);
  });
  const skin = skins[0];
  if (!skin) throw new Error('손 모형에 피부 메시가 없어요');
  const forearm = bones.get('forearm');
  if (!forearm) throw new Error('손 모형에 팔뚝 뼈(forearm)가 없어요');

  const rest = new Map<string, THREE.Quaternion>();
  for (const [name, bone] of bones) rest.set(name, bone.quaternion.clone());
  const press = pressPoses(assets.gltf.animations, bones);
  const contacts = byFinger(assets.contacts);
  const morphOf = (finger: number): number | undefined => skin.morphTargetDictionary?.[`press-${finger}`];

  // 피부 재질: 그림과 법선은 GLB 것을 쓰고, 빛의 번짐과 피부결은 셰이더로 더한다
  const source = skin.material as THREE.MeshStandardMaterial;
  const texture = source.roughnessMap ?? source.metalnessMap ?? null;
  const material = new THREE.MeshPhysicalMaterial({
    map: source.map,
    normalMap: source.normalMap,
    roughnessMap: texture,
    roughness: 1,
    metalness: 0,
    vertexColors: true,
    specularIntensity: 0.55,
    sheen: 0.18,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color('#ff9d80'),
  });
  material.normalScale.set(1, 1);
  applySkinShader(material, assets.skinTile);
  skin.material = material;
  skin.castShadow = true;
  skin.receiveShadow = true;
  skin.frustumCulled = false;
  forearm.add(sleeve());

  function setPose(values: readonly number[]): void {
    for (const [name, bone] of bones) bone.quaternion.copy(rest.get(name) ?? bone.quaternion);
    for (let i = 0; i < FINGER_COUNT; i++) {
      const t = values[i] ?? 0;
      const index = morphOf(i + 1);
      const influences = skin.morphTargetInfluences;
      if (index !== undefined && influences) {
        const contact = contacts.get(i + 1);
        influences[index] = contact ? contactAmount(contact, t) : 0;
      }
      if (t <= 0) continue;
      for (const [name, target] of press[i] ?? new Map<string, THREE.Quaternion>()) {
        bones.get(name)?.quaternion.slerp(target, t);
      }
    }
  }

  const tipAt = (finger: number, t: number) => {
    const contact = contacts.get(finger);
    if (!contact) return { x: 0, y: 0, z: 0 };
    const [ax, ay, az] = contact.rest;
    const [bx, by, bz] = contact.down;
    return {
      x: (ax + (bx - ax) * t) * MM,
      y: (ay + (by - ay) * t) * MM,
      z: (az + (bz - az) * t) * MM,
    };
  };

  setPose([]);
  return { root, tipAt, setPose };
}

/** 누름 동작 다섯 개: 뼈마다 누른 자세(마지막 키 값)의 회전만 모은다. 쉬는 자세는 장치가 따로 기억한다. */
function pressPoses(clips: THREE.AnimationClip[], bones: Map<string, THREE.Bone>): Map<string, THREE.Quaternion>[] {
  const suffix = '.quaternion';
  return Array.from({ length: FINGER_COUNT }, (_, i) => {
    const map = new Map<string, THREE.Quaternion>();
    const clip = clips.find((c) => c.name === `press-${i + 1}`);
    for (const track of clip?.tracks ?? []) {
      if (!track.name.endsWith(suffix)) continue;
      const bone = track.name.slice(0, -suffix.length);
      if (!bones.has(bone)) continue;
      const values = Array.from(track.values);
      const last = values.length - 4;
      if (last < 0) continue;
      map.set(bone, new THREE.Quaternion().fromArray(values, last));
    }
    return map;
  });
}

function byFinger(contacts: readonly Contact[]): Map<number, Contact> {
  return new Map(contacts.map((c) => [c.finger, c]));
}

/** 팔 끝을 덮는 소매. 팔뚝 뼈에 붙어 손목이 움직여도 어긋나지 않는다(시안과 같은 모양, cm 로 만들어 줄인다). */
function sleeve(): THREE.Mesh {
  const R = 48;
  const N = 60;
  const len = 26;
  const p: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const y = 1.4 - t * len;
    for (let j = 0; j <= R; j++) {
      const a = (j / R) * Math.PI * 2;
      const d = 1.4 - y;
      const cuff = d < 2.2 ? 0.17 : 0.17 * Math.exp(-(d - 2.2) * 3);
      const k = Math.min(1, Math.max(0, d - 2.4) / 2);
      const fold = k * (0.13 * Math.sin(y * 0.82 + 1.5 * Math.sin(a + 0.7)) + 0.06 * Math.sin(y * 1.9 - 1.1 * Math.cos(a * 2 + 0.4) + 2));
      const flare = 1 + 0.42 * t;
      const lip = i === 0 ? -0.26 : 0;
      p.push(Math.cos(a) * (3.28 * flare + cuff + fold + lip), y, Math.sin(a) * (2.62 * flare + cuff + fold + lip));
      uv.push((j / R) * 6, t * 9);
    }
  }
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < R; j++) {
      const a = i * (R + 1) + j;
      const b = a + R + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  const cloth = new THREE.MeshStandardMaterial({ color: '#4f7186', roughness: 0.92, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, cloth);
  mesh.scale.setScalar(SLEEVE_SCALE);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
