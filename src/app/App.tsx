import { LessonFrame } from '../screens/LessonFrame';
import { Stage } from '../stage/Stage';

/** N1-2: 빈 수업 화면 틀만 보인다. 화면 전환·저장소는 N4~N7에서 붙는다. */
export default function App() {
  return (
    <Stage>
      <LessonFrame />
    </Stage>
  );
}
