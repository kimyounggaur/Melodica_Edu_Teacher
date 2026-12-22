import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// 3D 오른손 모형 파일의 약속. 화면은 뼈·동작·모양의 이름과 접촉점만 믿고 쓰므로, 모형을 다른 손으로 바꿔도
// 이 시험을 통과하면 화면 코드는 고치지 않아도 된다. 만드는 법은 tools/hand3d/README.md.

const root = join(import.meta.dirname, '..', '..');
const file = readFileSync(join(root, 'src/assets/hand3d/right-hand.glb'));

interface Contact {
  finger: number;
  rest: [number, number, number];
  down: [number, number, number];
  key: number;
}
interface HandFile {
  nodes: { name?: string; mesh?: number }[];
  meshes: { extras: { targetNames: string[] }; primitives: { targets: Record<string, number>[]; indices: number }[] }[];
  accessors: { count: number; max?: number[] }[];
  skins: { joints: number[] }[];
  animations: {
    name: string;
    channels: { sampler: number; target: { node: number; path: string } }[];
    samplers: { input: number }[];
  }[];
  extensionsRequired: string[];
  extras: { keyboard: { keyWidth: number; whiteLength: number; dip: number }; squash: number; contacts: Contact[] };
}

/** GLB 머리말 12바이트 뒤의 첫 덩어리가 JSON 이다 */
function readJson(bytes: Buffer): HandFile {
  expect(bytes.toString('latin1', 0, 4)).toBe('glTF');
  expect(bytes.readUInt32LE(4)).toBe(2);
  return JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12))) as HandFile;
}

const hand = readJson(file);
const FINGERS = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
const nameOf = (node: number) => hand.nodes[node]?.name ?? '';

describe('3D 오른손 파일', () => {
  it('오프라인 용량 한도 안이다 (420KB)', () => {
    expect(file.length).toBeLessThanOrEqual(420_000);
  });

  it('뼈 이름은 WebXR 손 관절 이름이고, 소매를 붙일 forearm 하나가 더 있다', () => {
    const long = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'];
    const expected = [
      'forearm',
      'wrist',
      ...FINGERS.flatMap((finger) =>
        long.filter((part) => finger !== 'thumb' || part !== 'phalanx-intermediate').map((part) => `${finger}-${part}`),
      ),
    ];
    expect(hand.skins[0]?.joints.map(nameOf).sort()).toEqual(expected.sort());
  });

  it('누르는 동작 press-1~5 는 그 손가락과 그 손가락의 살 눌림만 움직인다', () => {
    expect(hand.animations.map((clip) => clip.name)).toEqual([1, 2, 3, 4, 5].map((n) => `press-${n}`));
    expect(hand.meshes[0]?.extras.targetNames).toEqual([1, 2, 3, 4, 5].map((n) => `press-${n}`));
    hand.animations.forEach((clip, i) => {
      const turning = clip.channels.filter((channel) => channel.target.path === 'rotation');
      expect(turning.length).toBeGreaterThanOrEqual(3);
      for (const channel of turning) expect(nameOf(channel.target.node).startsWith(FINGERS[i] ?? '-')).toBe(true);
      const flesh = clip.channels.filter((channel) => channel.target.path === 'weights');
      expect(flesh).toHaveLength(1);
      expect(hand.nodes[flesh[0]?.target.node ?? -1]?.mesh).toBe(0);
      for (const sampler of clip.samplers) expect(hand.accessors[sampler.input]?.max?.[0]).toBe(1);
    });
  });

  it('손끝 다섯 개가 이웃한 흰건반 다섯 개의 가운데에 있고, 누르면 건반이 내려간 만큼 따라간다', () => {
    const { keyWidth, whiteLength, dip } = hand.extras.keyboard;
    expect(hand.extras.contacts.map((contact) => contact.finger)).toEqual([1, 2, 3, 4, 5]);
    for (const { finger, rest, down, key } of hand.extras.contacts) {
      expect(Math.abs(rest[0] - (finger - 3) * keyWidth), `손 ${finger}: 가로`).toBeLessThan(0.7);
      expect(rest[1], `손 ${finger}: 쉴 때는 건반 바로 위`).toBeGreaterThan(1);
      expect(rest[1], `손 ${finger}: 쉴 때는 건반 바로 위`).toBeLessThan(3.5);
      expect(key, `손 ${finger}: 건반이 기울어 내려가는 깊이`).toBeCloseTo((-dip * (whiteLength + rest[2])) / whiteLength, 1);
      expect(Math.abs(down[1] - (key - hand.extras.squash)), `손 ${finger}: 누른 깊이`).toBeLessThan(0.15);
    }
  });

  it('three.js 가 읽는 확장만 쓴다', () => {
    const known = ['EXT_meshopt_compression', 'EXT_texture_webp', 'KHR_mesh_quantization'];
    expect(hand.extensionsRequired.filter((name) => !known.includes(name))).toEqual([]);
  });

  it('겹침 검사 기록이 바로 이 파일의 것이고, 파고든 곳이 없다', () => {
    const check = JSON.parse(readFileSync(join(root, 'tools/hand3d/check.json'), 'utf8')) as {
      sha256: string;
      poses: number;
      finger_gap_mm: Record<string, number>;
      side_key_gap_mm: number;
      black_key_gap_mm: Record<string, number>;
      idle_height_mm: number;
    };
    expect(check.sha256).toBe(createHash('sha256').update(file).digest('hex'));
    expect(check.poses).toBeGreaterThan(500);
    for (const [pair, gap] of Object.entries(check.finger_gap_mm)) expect(gap, `손가락 ${pair}`).toBeGreaterThan(0.5);
    for (const [place, gap] of Object.entries(check.black_key_gap_mm)) expect(gap, `검은건반 · ${place}`).toBeGreaterThan(0.3);
    expect(check.side_key_gap_mm).toBeGreaterThan(0.5);
    expect(check.idle_height_mm).toBeGreaterThan(-0.1);
  });
});
