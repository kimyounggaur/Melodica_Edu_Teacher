import { useLayoutEffect, useState } from 'react';
import type { LessonId } from '../content';
import { LessonFrame } from '../screens/LessonFrame';
import { LessonScreen } from '../screens/lesson/LessonScreen';
import { useLesson } from '../state/lessonStore';
import { Stage } from '../stage/Stage';
import Gallery from './Gallery';
import { routeOf } from './route';

/** ?lesson=L05 로 들어오면 그 차시를 연다. 이미 수업 화면이면(개발 중 다시 그림) 건드리지 않는다 */
function LessonRoute({ id }: { id: LessonId }) {
  const inLesson = useLesson((s) => s.inLesson);
  useLayoutEffect(() => {
    if (!useLesson.getState().inLesson) useLesson.getState().enterLesson(id);
  }, [id]);
  return inLesson ? <LessonScreen /> : null;
}

/**
 * 어느 화면을 보일지는 주소로 정한다(route.ts). 시작 화면은 N7-1 에서 붙는다.
 * - ?gallery=1  부품 모음 (N1-3)
 * - ?lesson=L05 수업 화면 (N4-2)
 * - 그 밖에는 N1-2의 빈 수업 화면 틀 (시작 화면이 생기기 전까지)
 */
export default function App() {
  const [route] = useState(() => routeOf(window.location.search));
  return (
    <Stage>
      {route.kind === 'gallery' ? <Gallery /> : route.kind === 'lesson' ? <LessonRoute id={route.id} /> : <LessonFrame />}
    </Stage>
  );
}
