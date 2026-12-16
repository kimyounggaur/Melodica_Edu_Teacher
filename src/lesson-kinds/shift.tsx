// 손자리 이동 차시(9차시)의 화면 (설계서 5.7): 가운데는 건반 + 손 + 출발·도착 윤곽, 지금 패널은 이동 길("도 자리 → 파 자리")과 단계 목록
// (떼기 · 들기 · 이동 · 준비 · 완료)과 "한 단계 앞으로"·"처음으로". 단계별 보기와 재생은 music/shiftModel.ts 의 같은 값을 쓴다.
//  · 넓은 배치: 단계 목록과 두 버튼이 지금 패널 안(음 정보와 수행 지시 사이)에 선다.
//  · 좁은 배치: 정보 띠 셋째 칸(116)에는 단계 목록만 들어가고, 두 버튼은 건반 카드 머리말로 간다(손자리 바꾸기 단추처럼).
import { ShiftButtons, ShiftSteps } from '../screens/lesson/ShiftSteps';
import { ShiftHand } from '../screens/lesson/ShiftHand';
import type { LessonView } from '../screens/lesson/lessonView';
import { useStage } from '../stage/stageContext';
import type { KindScreen } from './index';

function StepsSlot({ view }: { view: LessonView }) {
  const { layout } = useStage();
  return (
    <>
      <ShiftSteps view={view} />
      {layout === 'wide' && <ShiftButtons view={view} />}
    </>
  );
}

function ShiftKeyboardControls({ view }: { view: LessonView }) {
  const { layout } = useStage();
  return layout === 'narrow' ? <ShiftButtons view={view} /> : null;
}

export const shiftScreen: KindScreen = { Steps: StepsSlot, KeyboardControls: ShiftKeyboardControls, Hand: ShiftHand };
