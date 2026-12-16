// 구간 칩 (설계서 5.4 · N5-5): 연습곡(10·11차시)과 복습(12차시)의 악보 카드 머리말 맨 오른쪽에 "전체 · 1마디 · 2마디".
// 지금 구간은 accent 바탕 + 체크다(연습 고르기와 같은 칩). 반복이 켜져 있으면 이 구간을 반복하고, 구간은 차시별로 저장한다.
// 마디가 하나뿐인 연습(네 칸 리듬·붙임줄)은 나눌 구간이 없어서 칩을 흐리게 두지 않고 숨긴다(4.6).
import { RANGE_CHIPS, rangesOf } from '../../music/pieceRange';
import { chooseRange } from '../../state/lessonChoice';
import { HeaderChip } from './HeaderChip';
import type { LessonView } from './lessonView';

export function RangeChips({ view }: { view: LessonView }) {
  const { lesson, piece, practiceRange } = view;
  const available = rangesOf(piece);
  if (available.length === 0) return null;
  return (
    <div role="group" aria-label="연습 구간" className="sc-picker sc-ranges" data-testid="range-chips">
      {RANGE_CHIPS.filter(({ range }) => available.includes(range)).map(({ range, label, testId }) => (
        <HeaderChip key={range} label={label} selected={range === practiceRange} data-testid={testId} onClick={() => chooseRange(lesson.id, range)} />
      ))}
    </div>
  );
}
