// 9차시 손자리 이동의 조작 (설계서 5.7 · 6.1의 둘째 표, N5-4): "한 단계 앞으로"와 "처음으로".
// 둘 다 재생을 멈춘 뒤 적용한다(연습·음·손자리를 고르는 것과 같다). 재생 중에 누르면 멈추면서 정지 규칙(shiftHold.ts)이 손이 남을 자리를
// 정하므로, 그 값에서 이어 간다: 도착 손자리에 남았으면 '완료'에서 더 나아갈 곳이 없고, 아니면 처음에서 '떼기'로 간다.
import { nextStep } from '../music/shiftModel';
import { useLesson } from './lessonStore';
import { applyChange } from './playbackControl';

/** 한 단계 앞으로: 재생 중이면 멈추고, 단계를 하나 나아간다(처음 → 떼기 → 들기 → 이동 → 준비 → 완료) */
export function shiftForward(): void {
  applyChange('choice');
  const { shiftStep, setShiftStep } = useLesson.getState();
  setShiftStep(nextStep(shiftStep));
}

/** 처음으로: 재생 중이면 멈추고, 손을 출발 손자리로 돌려놓는다(단계 없음) */
export function shiftReset(): void {
  applyChange('choice');
  useLesson.getState().setShiftStep(null);
}
