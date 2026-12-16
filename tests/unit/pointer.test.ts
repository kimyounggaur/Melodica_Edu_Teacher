import { describe, expect, test } from 'vitest';
import { stageGeometry } from '../../src/stage/geometry';
import { applyMatrix, clientToStage, clientToSvg, invertMatrix, type Matrix } from '../../src/stage/pointer';

// 설계서 4.1(마우스 좌표)·원 설계서 11.3: 창 크기가 바뀌어도 같은 건반을 누르면 같은 음이 나야 한다.

const SCREENS = [[1920, 1080], [1366, 768], [1280, 800], [1024, 768], [1280, 1024], [3840, 2160], [2560, 1080]] as const;

describe.each(SCREENS)('clientToStage %i×%i', (vw, vh) => {
  const g = stageGeometry(vw, vh);
  // 화면에서 무대 요소가 차지하는 상자(= getBoundingClientRect)
  const rect = { left: g.offsetX, top: g.offsetY, width: g.width * g.scale, height: 1080 * g.scale };

  test.each([[0, 0], [960, 540], [1400, 700], [123.5, 987.25]])('무대 좌표 (%f, %f) 를 눌렀다면 그대로 돌아온다', (sx, sy) => {
    const client = { x: rect.left + sx * g.scale, y: rect.top + sy * g.scale };
    const back = clientToStage(client, rect, g.width);
    expect(back.x).toBeCloseTo(sx, 6);
    expect(back.y).toBeCloseTo(sy, 6);
  });
});

test('무대 바깥의 빈 곳을 누르면 무대 밖 좌표(음수나 폭 초과)로 나온다', () => {
  const g = stageGeometry(2560, 1080); // 양옆에 320씩 빈 곳
  const rect = { left: g.offsetX, top: g.offsetY, width: g.width * g.scale, height: 1080 * g.scale };
  expect(clientToStage({ x: 10, y: 500 }, rect, g.width).x).toBeLessThan(0);
});

describe('SVG 역변환', () => {
  // 무대 배율 0.5 + 무대 위치 (100, 50) + 그림 viewBox '20 102 1320 520' 이 1320×520 상자(80, 416)에 1:1로 들어간 경우
  const stageScale = 0.5;
  const toScreen: Matrix = { a: stageScale, b: 0, c: 0, d: stageScale, e: 100 + 80 * stageScale - 20 * stageScale, f: 50 + 416 * stageScale - 102 * stageScale };

  test('역행렬을 곱하면 처음 값', () => {
    const inverse = invertMatrix(toScreen)!;
    const p = { x: 321, y: 654 };
    const back = applyMatrix(inverse, applyMatrix(toScreen, p));
    expect(back.x).toBeCloseTo(p.x, 9);
    expect(back.y).toBeCloseTo(p.y, 9);
  });

  test('clientToSvg: 화면의 점을 그림 좌표로 — 배율이 두 번 곱해지지 않는다', () => {
    const element = { getScreenCTM: () => toScreen };
    const svgPoint = { x: 700, y: 400 };
    const client = applyMatrix(toScreen, svgPoint);
    const found = clientToSvg(element, client)!;
    expect(found.x).toBeCloseTo(700, 9);
    expect(found.y).toBeCloseTo(400, 9);
  });

  test('손 그림처럼 안쪽 transform(이동+회전 없는 배율)이 더 있어도 역행렬 하나로 구한다', () => {
    const inner: Matrix = { a: 2, b: 0, c: 0, d: 2, e: 10, f: -5 }; // 그림 안 그룹: scale(2) translate
    const total: Matrix = { a: toScreen.a * inner.a, b: 0, c: 0, d: toScreen.d * inner.d, e: toScreen.a * inner.e + toScreen.e, f: toScreen.d * inner.f + toScreen.f };
    const found = clientToSvg({ getScreenCTM: () => total }, applyMatrix(total, { x: 33, y: 44 }))!;
    expect(found.x).toBeCloseTo(33, 9);
    expect(found.y).toBeCloseTo(44, 9);
  });

  test('뒤집을 수 없는 행렬(배율 0)이나 행렬이 없으면 null', () => {
    expect(invertMatrix({ a: 0, b: 0, c: 0, d: 0, e: 1, f: 1 })).toBeNull();
    expect(clientToSvg({ getScreenCTM: () => null }, { x: 1, y: 1 })).toBeNull();
    expect(clientToSvg({ getScreenCTM: () => ({ a: 0, b: 0, c: 0, d: 1, e: 0, f: 0 }) }, { x: 1, y: 1 })).toBeNull();
  });
});
