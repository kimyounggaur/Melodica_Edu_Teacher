// 손 따로 보기 (설계서 5.7, 2차시): 누르면 건반 카드 안에 1.x 그림 04_fingers.svg(손 1~5)를 건반 그림 상자 크기로 크게 보여 주고,
// 다시 누르면 건반으로 돌아온다. 차시의 controls 에 'handAlone' 이 있을 때만 놓는다.
import { useLesson } from '../../state/lessonStore';
import { Button } from '../../ui/Button';

/** 그림 파일(public/illustrations). 하위 경로에 올려도 맞도록 배포 주소(BASE_URL)를 앞에 붙인다 */
export const HAND_PICTURE = `${import.meta.env.BASE_URL}illustrations/04_fingers.svg`;
export const HAND_PICTURE_ALT = '오른손 엄지부터 새끼손가락까지 손 1~5';

/** 단추 글자: 보고 있지 않을 때는 하려는 일, 보는 중에는 돌아갈 곳 */
export const handAloneLabel = (on: boolean): string => (on ? '건반으로 돌아가기' : '손 따로 보기');

export function HandAloneButton() {
  const on = useLesson((s) => s.handAlone);
  return (
    <Button
      label={handAloneLabel(on)}
      aria-pressed={on}
      data-testid="hand-alone"
      onClick={() => useLesson.getState().setHandAlone(!on)}
    />
  );
}

/** 건반 대신 보여 주는 손 그림. 상자를 가득 채우되 비율은 지킨다 */
export function HandAlonePicture() {
  return <img className="kc-hand-picture" data-testid="hand-alone-picture" src={HAND_PICTURE} alt={HAND_PICTURE_ALT} draggable={false} />;
}
