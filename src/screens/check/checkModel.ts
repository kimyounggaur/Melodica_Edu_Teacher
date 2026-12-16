// 확인 화면의 표시 규칙 (설계서 5.8 "공개와 표시"). 화면도 저장소도 모르는 순수 함수라서 표로 시험한다(tests/unit/check-model.test.ts).
//  · 공개 전에는 정답을 암시하는 표시를 하지 않는다: 고른 답만 "고른 답"으로 보인다.
//  · 공개하면 정답은 "정답", 정답이 아닌데 고른 답은 "고른 답"(틀린 고른 답).
//    정답이면서 고른 답이면 "정답"만 적는다(자리가 좁다). 고른 답이었다는 것은 data-result="chosen-correct" · aria-pressed 와 바깥 고리가 알린다.
//  · 색만으로 알리지 않는다: 표시가 있는 결과에는 늘 글자("정답" · "고른 답")가 같이 간다.
import type { KeyMark } from '../../draw/keyboard/Keyboard';
import { solfege } from '../../music/domain';

/** 선택지(또는 건반) 하나의 결과: 부록 C 의 data-result 값 */
export type ChoiceResult = 'none' | 'chosen' | 'correct' | 'chosen-wrong' | 'chosen-correct';

export const CORRECT_TEXT = '정답';
export const CHOSEN_TEXT = '고른 답';

/**
 * @param isAnswer  정답인가
 * @param chosen    선생님이 "고른 답"으로 표시했는가
 * @param revealed  정답을 공개했는가
 */
export function resultOf(isAnswer: boolean, chosen: boolean, revealed: boolean): ChoiceResult {
  if (!revealed) return chosen ? 'chosen' : 'none';
  if (isAnswer) return chosen ? 'chosen-correct' : 'correct';
  return chosen ? 'chosen-wrong' : 'none';
}

/**
 * Q01 건반 하나에 붙일 표시. 표시가 없으면 undefined.
 *  · 공개 전 "고른 답": 건반에 "고른"·"답" 두 줄.
 *  · 공개 뒤 정답 건반: 이름("도")과 "정답" 두 줄. 정답이 아닌 고른 건반: "고른"·"답".
 * 건반 안의 글자는 두 줄까지만 들어간다(검은건반 아래 흰건반 면의 높이).
 */
export function keyMarkOf(midi: number, answers: readonly number[], marked: readonly number[], revealed: boolean): KeyMark | undefined {
  const result = resultOf(answers.includes(midi), marked.includes(midi), revealed);
  if (result === 'none') return undefined;
  if (result === 'correct' || result === 'chosen-correct') return { result, lines: [solfege(midi), CORRECT_TEXT] };
  return { result, lines: ['고른', '답'] };
}

/** 건반 목록(흰건반 MIDI)에서 표시를 한꺼번에 만든다 */
export function keyMarks(whites: readonly number[], answers: readonly number[], marked: readonly number[], revealed: boolean): Map<number, KeyMark> {
  const out = new Map<number, KeyMark>();
  for (const midi of whites) {
    const mark = keyMarkOf(midi, answers, marked, revealed);
    if (mark) out.set(midi, mark);
  }
  return out;
}
