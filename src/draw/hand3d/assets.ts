// 3D 손에 쓰는 자료를 한 번만 읽는다: 손 모형(GLB, 뼈·피부·누름 동작·접촉점), 미리 구운 주변 조명, 피부결 타일.
// three.js 는 이 파일을 거쳐서만 쓰이고, 이 파일은 건반 칸이 3D 로 바뀔 때만 불러온다(2D 화면은 three.js 를 받지 않는다).
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import handUrl from '../../assets/hand3d/right-hand.glb?url';
import envUrl from '../../assets/hand3d/env.webp?url';
import skinTileUrl from '../../assets/hand3d/skin-tile.webp?url';
import type { Contact } from './hand3dModel';

type ThreeModule = typeof import('three');

export type HandAssets = {
  /** 손 모형 전체: 뼈대(forearm 부터), 피부 메시(모프 5개), 누름 동작 클립 5개 */
  gltf: GLTF;
  /** 주변 조명(환경 맵). 기기에서 계산하지 않도록 미리 구워 둔 그림이다 */
  env: import('three').DataTexture;
  /** 살결을 더하는 반복 타일 */
  skinTile: import('three').Texture;
  /** 손끝 다섯 개의 쉬는 자리·누른 자리(mm). 손끝이 건반에 닿는 비율을 정한다 */
  contacts: Contact[];
};

let cached: Promise<HandAssets> | null = null;

/** 자료를 읽는다. 여러 번 불러도 한 번만 내려받는다. 실패하면 다음 번에 다시 시도한다. */
export function loadHandAssets(): Promise<HandAssets> {
  cached ??= load().catch((error: unknown) => {
    cached = null;
    throw error;
  });
  return cached;
}

async function load(): Promise<HandAssets> {
  const [THREE, { GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three'),
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const [gltf, env, skinTile] = await Promise.all([
    loader.loadAsync(handUrl),
    loadEnv(THREE, envUrl),
    loadTile(THREE, skinTileUrl),
  ]);
  const json = gltf.parser.json as { extras?: { contacts?: Contact[] } };
  const contacts = json.extras?.contacts ?? [];
  if (contacts.length !== 5) throw new Error(`손끝 접촉점이 5개가 아니에요 (${contacts.length}개)`);
  return { gltf, env, skinTile, contacts };
}

/** 위 절반은 색, 아래 절반은 밝기(로그 값)다. 색은 제곱해서, 밝기는 2의 거듭제곱으로 되돌린다. */
async function loadEnv(THREE: ThreeModule, url: string): Promise<import('three').DataTexture> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const w = image.naturalWidth;
  const h = image.naturalHeight / 2;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h * 2;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('그림 자리(2D)를 열 수 없어요');
  g.drawImage(image, 0, 0);
  const data = g.getImageData(0, 0, w, h * 2).data;
  const out = new Uint16Array(w * h * 4);
  const half = THREE.DataUtils.toHalfFloat;
  const one = half(1);
  for (let i = 0; i < w * h; i++) {
    const m = 2 ** ((data[(w * h + i) * 4] / 255) * 17 - 10);
    for (let k = 0; k < 3; k++) out[i * 4 + k] = half((data[i * 4 + k] / 255) ** 2 * m);
    out[i * 4 + 3] = one;
  }
  const texture = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.mapping = THREE.CubeUVReflectionMapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

async function loadTile(THREE: ThreeModule, url: string): Promise<import('three').Texture> {
  const texture = await new THREE.TextureLoader().loadAsync(url);
  texture.flipY = false;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 8;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
