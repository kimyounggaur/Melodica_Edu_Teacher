// 연습 구간 규칙 시험 (설계서 5.4·5.7, N5-5): 전체 · 1마디 · 2마디. 어느 구간을 고를 수 있는지(rangesOf),
// 저장된 구간을 지금 곡에 맞춘 값(effectiveRange), 재생할 tick 범위(rangeTicksOf)가 한 규칙을 쓰는지 표로 본다.
// 화면도 저장소도 모르는 순수 함수라서 내용 자료(content)의 진짜 연습곡으로 시험한다.
import { describe, expect, test } from 'vitest';
import { content } from '../../src/content';
import { sequence } from '../../src/content/practice';
import { PPQ } from '../../src/music/domain';
import { RANGE_CHIPS, barCountOf, effectiveRange, rangeTicksOf, rangesOf } from '../../src/music/pieceRange';

const piece = (id: string) => {
  const found = content.pieces[id];
  if (!found) throw new Error(`없는 연습: ${id}`);
  return found;
};

/** 두 마디짜리(8박)와 한 마디짜리(4박) 연습곡. 10~12차시의 연습 여섯 가지가 이 둘로 나뉜다 */
const TWO_BARS = ['wb-exercise-steps-01', 'wb-exercise-high-02'];
const ONE_BAR = ['rhythm-a', 'rhythm-b', 'rhythm-c', 'tie-demo'];

describe('마디 수 (barCountOf)', () => {
  test.each([...TWO_BARS.map((id) => [id, 2] as const), ...ONE_BAR.map((id) => [id, 1] as const)])('%s 는 %d마디', (id, bars) => {
    expect(barCountOf(piece(id))).toBe(bars);
  });
  test('박자표대로 센다: 3/4 곡은 한 마디가 3박이다', () => {
    const waltz = sequence('waltz', '3박자', [60, 62, 64, 65, 67, 65], undefined, [], { meter: 3 });
    expect(waltz.totalTicks).toBe(6 * PPQ);
    expect(barCountOf(waltz)).toBe(2);
    expect(rangeTicksOf(waltz, 'second')).toEqual({ fromTick: 3 * PPQ, toTick: 6 * PPQ });
  });
  test('마지막 마디가 덜 찼어도 마디로 센다(올림)', () => {
    expect(barCountOf(sequence('short', '짧은 곡', [60, 62, 64, 65, 67], undefined, []))).toBe(2);
  });
});

describe('고를 수 있는 구간 (rangesOf)', () => {
  test.each(TWO_BARS)('두 마디 곡 %s: 전체 · 1마디 · 2마디', (id) => {
    expect(rangesOf(piece(id))).toEqual(['all', 'first', 'second']);
  });
  test.each(ONE_BAR)('한 마디 곡 %s: 나눌 구간이 없어 하나도 없다(칩을 숨긴다, 4.6)', (id) => {
    expect(rangesOf(piece(id))).toEqual([]);
  });
});

describe('저장된 구간을 지금 곡에 맞춘 값 (effectiveRange)', () => {
  const steps = piece('wb-exercise-steps-01');
  const rhythm = piece('rhythm-a');
  test('고른 것이 없으면 전체', () => {
    expect(effectiveRange(steps, undefined)).toBe('all');
    expect(effectiveRange(rhythm, undefined)).toBe('all');
  });
  test('두 마디 곡은 저장된 구간 그대로', () => {
    for (const range of ['all', 'first', 'second'] as const) expect(effectiveRange(steps, range)).toBe(range);
  });
  test('한 마디 곡에 남아 있는 1마디·2마디는 전체로 본다(엔진이 "구간이 비어 있어요" 하고 거절하지 않게)', () => {
    expect(effectiveRange(rhythm, 'first')).toBe('all');
    expect(effectiveRange(rhythm, 'second')).toBe('all');
  });
});

describe('재생할 tick 범위 (rangeTicksOf)', () => {
  const bar = 4 * PPQ;
  const steps = piece('wb-exercise-steps-01');
  test('전체는 범위를 정하지 않는다', () => {
    expect(rangeTicksOf(steps, 'all')).toEqual({});
    expect(rangeTicksOf(steps, undefined)).toEqual({});
  });
  test('1마디는 0 ~ 한 마디, 2마디는 한 마디 ~ 두 마디', () => {
    expect(rangeTicksOf(steps, 'first')).toEqual({ fromTick: 0, toTick: bar });
    expect(rangeTicksOf(steps, 'second')).toEqual({ fromTick: bar, toTick: 2 * bar });
  });
  test('두 마디 곡의 2마디는 곡의 끝에서 끝난다(범위가 곡을 넘지 않는다)', () => {
    for (const id of TWO_BARS) expect(rangeTicksOf(piece(id), 'second').toTick).toBe(piece(id).totalTicks);
  });
  test.each(ONE_BAR)('한 마디 곡 %s 는 1마디·2마디가 남아 있어도 전체(범위 없음)로 연주한다', (id) => {
    expect(rangeTicksOf(piece(id), 'first')).toEqual({});
    expect(rangeTicksOf(piece(id), 'second')).toEqual({});
  });
});

describe('구간 칩 표 (RANGE_CHIPS)', () => {
  test('차례·글자·시험 이름은 설계서 5.4와 부록 C 그대로', () => {
    expect(RANGE_CHIPS.map(({ range, label, testId }) => [range, label, testId])).toEqual([
      ['all', '전체', 'range-all'],
      ['first', '1마디', 'range-bar1'],
      ['second', '2마디', 'range-bar2'],
    ]);
  });
});
