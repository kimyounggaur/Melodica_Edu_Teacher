import { describe, expect, test } from 'vitest';
import { MIN_SCALE, NARROW_BELOW, STAGE_HEIGHT, stageGeometry } from '../../src/stage/geometry';

// 설계서 4.1 · 부록 G-5: 무대 계산 — 화면 9가지 + 가장자리 여백 5% + 너무 작은 화면 = 11개.
// src/stage/geometry.ts 는 설계서의 검증된 코드를 그대로 옮긴 것이다.

const TABLE: Array<[width: number, height: number, stageWidth: number, layout: 'wide' | 'narrow', scale: number]> = [
  [1920, 1080, 1920, 'wide', 1.0],
  [1366, 768, 1920, 'wide', 0.711],
  [1280, 720, 1920, 'wide', 0.667],
  [1280, 800, 1728, 'wide', 0.741],
  [1920, 1200, 1728, 'wide', 1.111],
  [1024, 768, 1440, 'narrow', 0.711],
  [1280, 1024, 1440, 'narrow', 0.889],
  [3840, 2160, 1920, 'wide', 2.0],
  [2560, 1080, 1920, 'wide', 1.0],
];

describe('무대 크기 (4.1의 표)', () => {
  test.each(TABLE)('%i×%i → 무대 폭 %i, %s 배치, 배율 %f', (width, height, stageWidth, layout, scale) => {
    const g = stageGeometry(width, height);
    expect(g.width).toBe(stageWidth);
    expect(g.height).toBe(STAGE_HEIGHT);
    expect(g.layout).toBe(layout);
    expect(g.scale.toFixed(3)).toBe(scale.toFixed(3));
    expect(g.tooSmall).toBe(false);
  });
});

test('TV 가장자리 여백 5%: 네 변에서 비운 안쪽에 무대를 맞춘다', () => {
  const g = stageGeometry(1920, 1080, 5);
  expect(g.scale).toBeCloseTo(0.9, 10);
  expect(g.offsetX).toBeCloseTo(96, 10); // 1920의 5%
  expect(g.offsetY).toBeCloseTo(54, 10); // 1080의 5%
  // 무대가 화면 안쪽 90% 상자 안에 들어간다
  expect(g.offsetX + g.width * g.scale).toBeLessThanOrEqual(1920 - 96 + 1e-9);
  expect(g.offsetY + 1080 * g.scale).toBeLessThanOrEqual(1080 - 54 + 1e-9);
});

test('너무 작은 화면은 tooSmall: 배율이 0.46보다 작을 때만', () => {
  expect(MIN_SCALE).toBe(0.46);
  expect(stageGeometry(390, 844).tooSmall).toBe(true); // 세로로 든 휴대폰
  expect(stageGeometry(640, 480).tooSmall).toBe(true); // 배율 0.444
  expect(stageGeometry(800, 600).tooSmall).toBe(false); // 배율 0.556
  expect(stageGeometry(1366, 768).tooSmall).toBe(false);
  expect(stageGeometry(1024, 768, 5).tooSmall).toBe(false); // 여백 5%를 켜도 0.64
});

// 아래는 설계서 표 밖의 성질로, 위의 11개에 더한 것이다.
describe('성질', () => {
  const SIZES = [
    [1920, 1080], [1366, 768], [1280, 720], [1280, 800], [1920, 1200], [1024, 768], [1280, 1024],
    [3840, 2160], [2560, 1080], [1500, 1000], [1600, 900], [1440, 900], [1680, 1050], [2048, 1536],
  ] as const;

  test.each(SIZES)('%i×%i: 무대가 화면 안에 들어가고 가운데에 놓인다', (width, height) => {
    const g = stageGeometry(width, height);
    expect(g.width).toBeGreaterThanOrEqual(1440);
    expect(g.width).toBeLessThanOrEqual(1920);
    expect(g.offsetX).toBeGreaterThanOrEqual(-1e-9);
    expect(g.offsetY).toBeGreaterThanOrEqual(-1e-9);
    expect(g.offsetX * 2 + g.width * g.scale).toBeCloseTo(width, 6);
    expect(g.offsetY * 2 + STAGE_HEIGHT * g.scale).toBeCloseTo(height, 6);
  });

  test('좁은 배치의 경계는 무대 폭 1700', () => {
    expect(NARROW_BELOW).toBe(1700);
    expect(stageGeometry(1500, 1000).layout).toBe('narrow'); // 3:2 → 무대 폭 1620
    expect(stageGeometry(1500, 1000).width).toBe(1620);
    expect(stageGeometry(1600, 900).layout).toBe('wide');
  });
});
