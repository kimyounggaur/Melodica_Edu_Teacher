// 손자리 바꾸기 (설계서 5.5): "파 자리로 바꾸기" ↔ "도 자리로 바꾸기". 차시의 controls 에 'position' 이 있을 때만 놓는다(7차시).
// 재생 중이면 멈추고 바꾸고(18.6-7), 손은 새 자리로 옮겨 간다(모션 줄이기면 바로).
import type { Position } from '../../music/domain';
import { choosePosition } from '../../state/lessonChoice';
import { Button } from '../../ui/Button';
import type { LessonView } from './lessonView';

/** 지금 손자리의 반대 */
const otherOf = (position: Position): Position => (position === 'c-position' ? 'f-position' : 'c-position');

/** 단추 글자: 바꿔 갈 자리의 이름 */
export const positionButtonLabel = (position: Position): string =>
  otherOf(position) === 'f-position' ? '파 자리로 바꾸기' : '도 자리로 바꾸기';

export function PositionButton({ view }: { view: LessonView }) {
  return (
    <Button
      label={positionButtonLabel(view.position)}
      data-testid="position-toggle"
      data-position={view.position}
      onClick={() => choosePosition(view.lesson.id, otherOf(view.position))}
    />
  );
}
