// 손자리 이동 차시의 정지 규칙 (원 설계서 18.6-6, 설계서 5.7 · N5-4).
// 엔진은 멈추거나 끝나면 화면 프레임을 구간 처음(출발 손자리)으로 되돌린다. 그러나 이동의 '준비'가 이미 끝나 도착 손자리가 켜진 뒤에
// 멈췄다면 손은 도착 손자리에 남아야 하고, 그 전이면 이동 시작 직전의 출발 손자리 준비 모양으로 돌아가야 한다("가까운 손자리를 임의로 추정하지 않는다").
// 그래서 재생 중의 마지막 프레임을 기억해 두었다가, 재생 상태가 가만히(READY)로 돌아오는 순간 그 프레임이 가리키던 단계를 저장소에 적는다.
// 엔진은 재생 상태 알림(transport)을 프레임 알림보다 먼저 보내므로, 이 순간 기억해 둔 것은 멈추기 직전에 화면이 보여 준 마지막 프레임이다.
// 같은 일로 단계별 보기의 값(lessonStore.shiftStep)이 되어, 정지 뒤의 손과 단계 목록은 단계별 보기와 같은 값을 읽는다.
import { currentPiece, lessonById } from '../content';
import type { Engine, PlaybackFrame } from '../engine';
import { heldStepOf, routeOf, type ShiftRoute } from '../music/shiftModel';
import { useLesson } from './lessonStore';
import { useSession } from './sessionStore';

/** 지금 차시가 손자리 이동 차시이면 그 곡의 이동 길, 아니면 null */
function shiftRouteNow(): ShiftRoute | null {
  const { lessonId, perLesson } = useSession.getState();
  const lesson = lessonById(lessonId);
  return lesson.kind === 'shift' ? routeOf(currentPiece(lesson, perLesson[lessonId] ?? {})) : null;
}

/** 엔진의 재생 상태·프레임 알림에 연결한다. 돌려주는 함수를 부르면 연결을 푼다 */
export function bindShiftHold(engine: Engine): () => void {
  let last: PlaybackFrame | null = null;
  const offFrame = engine.subscribe(() => {
    if (engine.getTransport().state !== 'READY') last = engine.getSnapshot();
  });
  const offTransport = engine.subscribeTransport(() => {
    if (engine.getTransport().state !== 'READY') return;
    const frame = last;
    last = null;
    if (!frame) return;
    const route = shiftRouteNow();
    if (route) useLesson.getState().setShiftStep(heldStepOf(frame, route));
  });
  return () => {
    offFrame();
    offTransport();
  };
}
