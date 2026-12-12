// 카드들이 재생 중에 보여 줄 값을 모아 준다 (값을 만드는 규칙은 playbackShown.ts). 카드마다 따로 불러도 같은 엔진을 같은 때에
// 읽으므로 서로 다른 순간을 보지 않는다. 화면 쪽에 타이머는 없다 — 바뀌는 때는 엔진이 알려 준다(6.8).
import { useMemo } from 'react';
import { useLesson } from '../../state/lessonStore';
import { useSettings } from '../../state/settingsStore';
import { usePlayback } from '../../state/usePlayback';
import type { LessonView } from './lessonView';
import { shownOf, type Shown } from './playbackShown';

export function useShown(view: LessonView): Shown {
  const playback = usePlayback();
  const manual = useLesson((s) => s.pressed);
  const bpm = useSettings((s) => s.bpm);
  return useMemo(() => shownOf({ view, playback, manual, bpm }), [view, playback, manual, bpm]);
}
