// 수업 화면의 카드들이 함께 읽는 값을 저장소에서 모아 준다 (값을 만드는 규칙은 lessonView.ts).
import { useMemo } from 'react';
import { useLesson } from '../../state/lessonStore';
import { useSession } from '../../state/sessionStore';
import { useSettings } from '../../state/settingsStore';
import { lessonViewOf, type LessonView } from './lessonView';

export function useLessonView(): LessonView {
  const lessonId = useSession((s) => s.lessonId);
  const choice = useSession((s) => s.perLesson[lessonId]);
  const shownLow = useLesson((s) => s.rangeLow);
  const showHand = useSettings((s) => s.showHand);
  return useMemo(() => lessonViewOf(lessonId, choice, shownLow, showHand), [lessonId, choice, shownLow, showHand]);
}
