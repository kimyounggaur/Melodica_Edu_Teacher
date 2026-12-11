import { describe, expect, test } from 'vitest';
import { rangeKeys } from '../../src/music/domain';
import { hintDigit, keyAt, keyGroups, keyLayout, keyName, KEYBOARD } from '../../src/draw/keyboard/keyGeometry';
import { drawingFont } from '../../src/draw/keyboard/NameBand';
import { keyboardDrawingScale } from '../../src/stage/regions';

// 건반 기하 (설계서 5.5, 원 설계서 13.2): 흰건반 154×280, 검은건반 0.58배 폭·0.60배 높이, 시작점 (64, 140).

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

describe('기본 범위 C4~C5 (흰건반 8개 + 검은건반 5개)', () => {
  const layout = keyLayout(60, 72);

  test('이름·MIDI·위치는 rangeKeys 한 곳에서: 순서와 개수가 같다', () => {
    expect(layout.shapes.map(shape => shape.midi).sort((a, b) => a - b)).toEqual(rangeKeys(60, 72));
    expect(layout.whites.map(shape => shape.midi)).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
    expect(layout.blacks.map(shape => shape.midi)).toEqual([61, 63, 66, 68, 70]);
  });

  test('흰건반: 폭 154 · 높이 280 · 왼쪽 끝 64에서 틈 없이 이어지고 전체 폭 1232', () => {
    expect(layout.whiteWidth).toBe(154);
    layout.whites.forEach((shape, i) => {
      expect([shape.x, shape.y, shape.width, shape.height]).toEqual([64 + i * 154, 140, 154, 280]);
      expect(shape.center).toBe(64 + i * 154 + 77);
      expect(shape.whiteIndex).toBe(i);
    });
    const last = layout.whites.at(-1)!;
    expect(last.x + last.width - 64).toBe(KEYBOARD.totalWidth);
  });

  test('검은건반: 폭 0.58배 · 높이 0.60배(168) · 가운데는 두 흰건반의 경계', () => {
    const boundaries = new Map([[61, 1], [63, 2], [66, 4], [68, 5], [70, 6]]); // 도/레, 레/미, 파/솔, 솔/라, 라/시
    for (const shape of layout.blacks) {
      expect(near(shape.width, 154 * 0.58)).toBe(true);
      expect(shape.height).toBeCloseTo(168, 9);
      expect(shape.y).toBe(140);
      expect(near(shape.center, 64 + boundaries.get(shape.midi)! * 154)).toBe(true);
      expect(near(shape.x + shape.width / 2, shape.center)).toBe(true);
    }
  });

  test('계이름: 맨 아래 도보다 높은 도는 "높은 도"', () => {
    expect(layout.whites.map(shape => shape.name)).toEqual(['도', '레', '미', '파', '솔', '라', '시', '높은 도']);
    expect(layout.blacks.map(shape => shape.name)).toEqual(['도♯', '레♯', '파♯', '솔♯', '라♯']);
  });
});

describe('다른 범위', () => {
  test('낮은 옥타브 C3~C4: 위쪽 끝 도가 "높은 도", 폭은 같다', () => {
    const layout = keyLayout(48, 60);
    expect(layout.whiteWidth).toBe(154);
    expect(layout.whites.map(shape => shape.name)).toEqual(['도', '레', '미', '파', '솔', '라', '시', '높은 도']);
  });

  test('높은 옥타브 C5~C6', () => {
    const layout = keyLayout(72, 84);
    expect(layout.whites.map(shape => shape.midi)).toEqual([72, 74, 76, 77, 79, 81, 83, 84]);
    expect(layout.whites[0].name).toBe('도');
    expect(layout.whites[7].name).toBe('높은 도');
  });

  test('확인 화면의 흰건반 15개(C4~C6): 전체 폭 1232를 15로 나눈다', () => {
    const layout = keyLayout(60, 84);
    expect(layout.whites).toHaveLength(15);
    expect(near(layout.whiteWidth, 1232 / 15)).toBe(true);
    expect(layout.blacks).toHaveLength(10);
    expect(near(layout.whites[14].x + layout.whiteWidth, 64 + 1232)).toBe(true);
  });

  test('keyName: 범위 맨 아래와 같은 도는 "도", 한 옥타브 위 도부터 "높은 도"', () => {
    expect([keyName(60, 60), keyName(72, 60), keyName(84, 60)]).toEqual(['도', '높은 도', '높은 도']);
    expect(keyName(64, 60)).toBe('미');
  });

  test('음수·범위 밖 입력은 안전하게 비어 있거나 잘린다', () => {
    expect(keyLayout(72, 60).shapes).toEqual([]);
    expect(keyLayout(-5, 2).shapes.map(shape => shape.midi)).toEqual([0, 1, 2]);
  });
});

describe('어느 건반인지 (검은건반이 먼저)', () => {
  const layout = keyLayout(60, 72);

  test('검은건반 위에서는 검은건반만, 검은건반이 끝난 아래에서는 흰건반', () => {
    const black = layout.blacks[0]; // 도♯
    expect(keyAt(layout, black.center, 200)).toBe(61);
    expect(keyAt(layout, black.center - 5, 307.9)).toBe(61);
    expect(keyAt(layout, black.center - 5, 308)).toBe(60); // 검은건반 아래쪽 끝(308)부터는 흰건반
    expect(keyAt(layout, black.center + 5, 308)).toBe(62);
  });

  test('검은건반 옆 흰건반 위쪽(검은건반 폭 밖)은 흰건반', () => {
    expect(keyAt(layout, 64 + 20, 200)).toBe(60);
    expect(keyAt(layout, 64 + 154 + 77, 150)).toBe(62);
  });

  test('건반 밖은 null', () => {
    expect(keyAt(layout, 63, 200)).toBeNull();
    expect(keyAt(layout, 64 + 1232, 200)).toBeNull();
    expect(keyAt(layout, 200, 139)).toBeNull();
    expect(keyAt(layout, 200, 420)).toBeNull();
  });

  test('흰건반끼리의 경계는 오른쪽 건반에 속한다(겹치지 않는다)', () => {
    expect(keyAt(layout, 64 + 154 - 0.01, 380)).toBe(60);
    expect(keyAt(layout, 64 + 154, 380)).toBe(62);
  });
});

describe('숫자키 안내와 검은건반 묶음', () => {
  test('숫자키 1~8: 낮은 도에서 높은 도까지 흰건반 여덟 개', () => {
    expect([60, 62, 64, 65, 67, 69, 71, 72].map(midi => hintDigit(midi, 60))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([48, 50, 52, 53, 55, 57, 59, 60].map(midi => hintDigit(midi, 48))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([61, 63, 66, 61 + 12, 59].map(midi => hintDigit(midi, 60))).toEqual([null, null, null, null, null]);
  });

  test('묶음: 도 위 2개(도♯·레♯)와 파 위 3개(파♯·솔♯·라♯)의 가로 범위', () => {
    const layout = keyLayout(60, 72);
    const [two, three] = keyGroups(layout);
    const black = (midi: number) => layout.blacks.find(shape => shape.midi === midi)!;
    expect([two.size, three.size]).toEqual([2, 3]);
    expect(near(two.x1, black(61).x) && near(two.x2, black(63).x + black(63).width)).toBe(true);
    expect(near(three.x1, black(66).x) && near(three.x2, black(70).x + black(70).width)).toBe(true);
  });

  test('묶음의 검은건반이 범위에 다 없으면 만들지 않는다', () => {
    expect(keyGroups(keyLayout(60, 69)).map(group => group.size)).toEqual([2]); // 라♯ 없음
    expect(keyGroups(keyLayout(60, 62)).map(group => group.size)).toEqual([]); // 레♯ 없음
  });

  test('범위 15개짜리: 묶음이 두 옥타브에 걸쳐 2개 묶음 둘 3개 묶음 둘', () => {
    expect(keyGroups(keyLayout(60, 84)).map(group => group.size)).toEqual([2, 3, 2, 3]);
  });
});

describe('그림 안 글자 규칙: max(기본, 30 ÷ 그림 배율)', () => {
  test('배율 1.0이면 기본 34, 배율이 줄면 무대에서 30이 되게 키운다', () => {
    expect(drawingFont(34, 1)).toBe(34);
    expect(drawingFont(34, 0.855)).toBeCloseTo(30 / 0.855, 9);
    expect(drawingFont(34, 0.855) * 0.855).toBeCloseTo(30, 9);
  });

  test('설계서 4.4: 폭 1920 → 34, 폭 1728·1440 → 약 35.1, 무대에서는 모두 30 이상', () => {
    const cases: Array<[number, 'wide' | 'narrow', number]> = [[1920, 'wide', 34], [1728, 'wide', 35.1], [1440, 'narrow', 35.1]];
    for (const [width, layout, expected] of cases) {
      const scale = keyboardDrawingScale(width, layout);
      const font = drawingFont(34, scale);
      expect(font).toBeCloseTo(expected, 0);
      expect(font * scale).toBeGreaterThanOrEqual(30 - 1e-9);
    }
  });

  test('교사용 기준(최소 18)도 같은 식', () => {
    expect(drawingFont(22, 0.5, 18)).toBe(36);
    expect(drawingFont(22, 1, 18)).toBe(22);
  });
});
