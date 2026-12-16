// 건반 범위·악기 음역·모션 줄이기 판단 시험 (설계서 5.5·6.4·6.5·4.7, N4-3). 모두 순수 함수라 표로 시험한다.
import { describe, expect, test } from 'vitest';
import { BASE_LOW, octaveRange, OUTSIDE_INSTRUMENT_NOTICE, outsideInstrument, rangeTitle, visibleRangeOf } from '../../src/state/keyRange';
import { reducesMotion } from '../../src/state/motion';

describe('옥타브가 정하는 범위 (5.5: 기본 C4~C5, 낮게 C3~C4, 높게 C5~C6)', () => {
  test('기본의 낮은 도는 C4(60)', () => {
    expect(BASE_LOW).toBe(60);
  });
  test.each([
    [0, 60, 72],
    [-1, 48, 60],
    [1, 72, 84],
  ] as const)('옥타브 %i → %i~%i', (octave, low, high) => {
    expect(octaveRange(octave)).toEqual({ low, high });
  });
});

describe('지금 보이는 범위 (6.4)', () => {
  test('범위 밖 음을 눌러 옮겨 간 곳이 없으면 옥타브가 정한 범위', () => {
    expect(visibleRangeOf(0, null)).toEqual({ low: 60, high: 72 });
    expect(visibleRangeOf(1, null)).toEqual({ low: 72, high: 84 });
  });
  test('옮겨 간 곳이 있으면 그곳에서 한 옥타브: 옥타브 설정은 상관없다', () => {
    expect(visibleRangeOf(0, 72)).toEqual({ low: 72, high: 84 });
    expect(visibleRangeOf(-1, 72)).toEqual({ low: 72, high: 84 });
    expect(visibleRangeOf(0, 48)).toEqual({ low: 48, high: 60 });
  });
  test('옮겨 간 곳이 0 이어도 없는 것(null)과 다르다', () => {
    expect(visibleRangeOf(0, 0)).toEqual({ low: 0, high: 12 });
  });
});

describe('건반 카드 머리말 (5.5)', () => {
  test.each([
    [0, '확대 보기 · 도(C4)~높은 도(C5)'],
    [-1, '확대 보기 · 도(C3)~높은 도(C4)'],
    [1, '확대 보기 · 도(C5)~높은 도(C6)'],
  ] as const)('옥타브 %i → %s', (octave, title) => {
    expect(rangeTitle(octaveRange(octave))).toBe(title);
  });
  test('옮겨 간 범위도 그 범위를 말한다', () => {
    expect(rangeTitle(visibleRangeOf(0, 48))).toBe('확대 보기 · 도(C3)~높은 도(C4)');
  });
});

describe('실제 악기 음역 밖 (6.5): 설정에서 음역을 정한 경우만 검사', () => {
  test('음역을 정하지 않았으면 어떤 음도 밖이 아니다', () => {
    expect(outsideInstrument(20, null, null)).toBe(false);
    expect(outsideInstrument(100, null, null)).toBe(false);
  });
  test('한쪽만 정했으면 검사하지 않는다', () => {
    expect(outsideInstrument(20, 60, null)).toBe(false);
    expect(outsideInstrument(100, null, 72)).toBe(false);
  });
  test('경계 음은 안, 한 칸 밖부터 밖이다', () => {
    expect(outsideInstrument(60, 60, 72)).toBe(false);
    expect(outsideInstrument(72, 60, 72)).toBe(false);
    expect(outsideInstrument(59, 60, 72)).toBe(true);
    expect(outsideInstrument(73, 60, 72)).toBe(true);
  });
  test('알림 문장은 설계서 5.5 그대로', () => {
    expect(OUTSIDE_INSTRUMENT_NOTICE).toBe('실제 악기 음역 밖의 음이에요');
  });
});

describe('모션 줄이기 판단 (4.7·7.4)', () => {
  test.each([
    ['full', false, false],
    ['full', true, false],
    ['reduce', false, true],
    ['reduce', true, true],
    ['system', false, false],
    ['system', true, true],
  ] as const)('설정 %s · 운영체제 줄임 %s → 줄인다 %s', (motion, system, expected) => {
    expect(reducesMotion(motion, system)).toBe(expected);
  });
});
