import { useLayoutEffect, useRef, useState } from 'react';
import type { LessonId } from '../content';
import { LessonScreen } from '../screens/lesson/LessonScreen';
import { StartScreen } from '../screens/start/StartScreen';
import { Unsupported } from '../screens/start/Unsupported';
import { useLesson } from '../state/lessonStore';
import { Stage } from '../stage/Stage';
import Gallery from './Gallery';
import { isBrowserSupported } from './browserSupport';
import { useSettings } from '../state/settingsStore';
import { routeOf } from './route';

/** ?lesson=L05 로 들어오면 그 차시를 연다. 이미 수업 화면이면(개발 중 다시 그림) 건드리지 않는다. 수업 중에 '첫 화면으로' 돌아오면 시작 화면을 보인다 */
function LessonRoute({ id }: { id: LessonId }) {
  const inLesson = useLesson((s) => s.inLesson);
  const entered = useRef(false);
  useLayoutEffect(() => {
    if (!useLesson.getState().inLesson) useLesson.getState().enterLesson(id);
    entered.current = true;
  }, [id]);
  if (inLesson) return <LessonScreen />;
  return entered.current ? <StartScreen /> : null;
}

/**
 * 어느 화면을 보일지는 주소로 정한다(route.ts).
 * - ?gallery=1  부품 모음 (N1-3)
 * - ?lesson=L05 수업 화면 (N4-2)
 * - 그 밖에는 시작 화면(N7-1). 시작 화면에서 차시를 열면 수업 화면, 수업 화면에서 돌아오면(goStart) 다시 시작 화면
 * 오래된 브라우저는 무대를 그리기 전에 안내만 보인다(5.12).
 */
function StartOrLesson() {
  const inLesson = useLesson((s) => s.inLesson);
  return inLesson ? <LessonScreen /> : <StartScreen />;
}

export default function App() {
  const [route] = useState(() => routeOf(window.location.search));
  const edgeInset = useSettings((s) => s.edgeInset);
  if (!isBrowserSupported()) return <Unsupported />;
  return (
    <Stage edgeInset={edgeInset}>
      {route.kind === 'gallery' ? <Gallery /> : route.kind === 'lesson' ? <LessonRoute id={route.id} /> : <StartOrLesson />}
    </Stage>
  );
}
