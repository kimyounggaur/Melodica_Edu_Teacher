// 확인 화면을 움직이는 일 (설계서 5.8·6.4): 지금 차시의 문제 목록과 이전·다음 문제.
// 화면의 버튼과 키보드(PageUp/PageDown·←/→, 발표용 리모컨)가 같은 함수를 부른다 — 입력 명령(input/commands)의 nextQuestion·prevQuestion 이 여기로 온다.
// 화면도 엔진도 모르는 얇은 층이라, 문제 목록(content/checkItems)과 문제 번호(checkStore)만 이어 준다.
import { lessonById } from '../content';
import { checkItems, type CheckItem } from '../content/checkItems';
import { stopSample } from './checkSample';
import { useCheck } from './checkStore';
import { useSession } from './sessionStore';

/** 지금 차시의 확인 문제 목록. 두 음 연결 차시는 지금 고른 쌍을 따른다 */
export function currentCheckItems(): CheckItem[] {
  const { lessonId, perLesson } = useSession.getState();
  return checkItems(lessonById(lessonId), { pairId: perLesson[lessonId]?.pairId });
}

/** 다음 문제로. 마지막 문제에서는 그대로 */
export function nextQuestion(): void {
  const { index, go } = useCheck.getState();
  stopSample();
  go(index + 1, currentCheckItems().length);
}

/** 이전 문제로. 첫 문제에서는 그대로 */
export function prevQuestion(): void {
  const { index, go } = useCheck.getState();
  stopSample();
  go(index - 1, currentCheckItems().length);
}
