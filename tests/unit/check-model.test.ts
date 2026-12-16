// 확인 화면의 표시 규칙 (설계서 5.8 "공개와 표시", 부록 C data-result, N6-1). 기대값은 5.8 의 설명을 표로 옮긴 것이다.
//  · 공개 전: 정답을 암시하는 표시를 하지 않는다. 선생님이 고른 답만 "고른 답"으로 보인다.
//  · 공개 뒤: 정답은 "정답", 정답이 아닌 고른 답은 "고른 답"(틀린 고른 답), 정답이면서 고른 답이면 둘 다.
//  · 색만으로 알리지 않는다: 표시가 있는 결과에는 늘 글자가 같이 간다.
import { describe, expect, test } from 'vitest';
import { CHOSEN_TEXT, CORRECT_TEXT, keyMarkOf, keyMarks, resultOf, type ChoiceResult } from '../../src/screens/check/checkModel';

describe('resultOf: 선택지 하나의 결과 (부록 C: data-result)', () => {
  // [정답인가, 고른 답인가, 공개했나] → 결과
  test.each<[boolean, boolean, boolean, ChoiceResult]>([
    // 공개 전: 정답인지는 겉으로 드러나지 않는다
    [false, false, false, 'none'],
    [true, false, false, 'none'], // 정답이어도 공개 전에는 아무 표시가 없다
    [false, true, false, 'chosen'],
    [true, true, false, 'chosen'], // 맞게 골랐어도 공개 전에는 "고른 답"일 뿐이다
    // 공개 뒤
    [false, false, true, 'none'],
    [true, false, true, 'correct'],
    [false, true, true, 'chosen-wrong'],
    [true, true, true, 'chosen-correct'],
  ])('정답 %s · 고름 %s · 공개 %s → %s', (isAnswer, chosen, revealed, want) => {
    expect(resultOf(isAnswer, chosen, revealed)).toBe(want);
  });

  test('공개 전에는 정답 여부와 상관없이 정답을 암시하는 결과가 나오지 않는다', () => {
    for (const isAnswer of [true, false]) {
      for (const chosen of [true, false]) {
        expect(['correct', 'chosen-correct', 'chosen-wrong']).not.toContain(resultOf(isAnswer, chosen, false));
      }
    }
  });
});

describe('표시 글자', () => {
  test('글자는 5.8 의 낱말과 같다', () => {
    expect(CORRECT_TEXT).toBe('정답');
    expect(CHOSEN_TEXT).toBe('고른 답');
  });
});

describe('keyMarkOf: Q01 건반 하나의 표시 (정답 60·72·84)', () => {
  const answers = [60, 72, 84];

  test('표시가 없으면 undefined (공개 전 정답 건반도 아무 표시가 없다)', () => {
    expect(keyMarkOf(60, answers, [], false)).toBeUndefined();
    expect(keyMarkOf(62, answers, [], false)).toBeUndefined();
    expect(keyMarkOf(62, answers, [], true)).toBeUndefined(); // 공개했어도 정답이 아니고 고르지도 않았다
  });

  test('공개 전 고른 건반: 정답이든 아니든 "고른"·"답" 두 줄', () => {
    expect(keyMarkOf(62, answers, [62], false)).toEqual({ result: 'chosen', lines: ['고른', '답'] });
    expect(keyMarkOf(60, answers, [60], false)).toEqual({ result: 'chosen', lines: ['고른', '답'] });
  });

  test('공개 뒤 정답 건반: 이름 "도"와 "정답"', () => {
    for (const midi of answers) expect(keyMarkOf(midi, answers, [], true), String(midi)).toEqual({ result: 'correct', lines: ['도', '정답'] });
  });

  test('공개 뒤 정답이면서 고른 건반도 이름과 "정답"', () => {
    expect(keyMarkOf(72, answers, [72], true)).toEqual({ result: 'chosen-correct', lines: ['도', '정답'] });
  });

  test('공개 뒤 정답이 아닌 고른 건반: 틀린 고른 답', () => {
    expect(keyMarkOf(62, answers, [62], true)).toEqual({ result: 'chosen-wrong', lines: ['고른', '답'] });
  });
});

describe('keyMarks: 건반 줄 전체', () => {
  const whites = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84];
  const answers = [60, 72, 84];
  const resultsOf = (marks: ReturnType<typeof keyMarks>) => Object.fromEntries([...marks].map(([midi, mark]) => [midi, mark.result]));

  test('아무것도 표시하지 않았고 공개 전이면 비어 있다 (정답을 암시하지 않는다)', () => {
    expect(keyMarks(whites, answers, [], false).size).toBe(0);
  });

  test('공개 뒤에는 도 세 건반(1·8·15번째)만 정답이다', () => {
    expect(resultsOf(keyMarks(whites, answers, [], true))).toEqual({ 60: 'correct', 72: 'correct', 84: 'correct' });
  });

  test('공개 뒤 고른 건반과 정답이 섞이면 각자의 결과를 갖는다', () => {
    expect(resultsOf(keyMarks(whites, answers, [60, 62], true))).toEqual({ 60: 'chosen-correct', 62: 'chosen-wrong', 72: 'correct', 84: 'correct' });
  });

  test('흰건반 목록에 없는 음(검은건반)은 표시하지 않는다', () => {
    expect(keyMarks(whites, answers, [61], false).size).toBe(0);
  });
});
