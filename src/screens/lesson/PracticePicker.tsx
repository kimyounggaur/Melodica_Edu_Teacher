// 연습 고르기 (설계서 5.4): 악보 카드 머리말의 이름 오른쪽에 놓이는 짧은 이름의 버튼 묶음. 연습을 바꾸면 악보가 바뀌므로 악보 카드에 둔다.
// 숨·박(3·4차시)이 처음 쓰고, 연습곡·복습(N5-5)도 이 부품을 쓴다. 고르면 재생을 멈추고 바꾸며, 고른 연습은 차시별로 저장한다.
import { choosePractice } from '../../state/lessonChoice';
import { HeaderChip } from './HeaderChip';
import type { LessonView } from './lessonView';

export function PracticePicker({ view }: { view: LessonView }) {
  const { lesson, piece } = view;
  return (
    <div role="group" aria-label="연습 고르기" className="sc-picker" data-testid="practice-picker">
      {lesson.practice.map((item) => (
        <HeaderChip
          key={item.pieceId}
          label={item.label}
          selected={item.pieceId === piece.id}
          data-testid={`practice-${item.pieceId}`}
          onClick={() => choosePractice(lesson.id, item.pieceId)}
        />
      ))}
    </div>
  );
}
