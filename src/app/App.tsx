import { LessonFrame } from '../screens/LessonFrame';
import { Stage } from '../stage/Stage';
import Gallery from './Gallery';

/**
 * 어느 화면을 보일지는 주소로 정한다. 화면 전환·저장소는 N4~N7에서 붙는다.
 * - ?gallery=1  부품 모음 (N1-3)
 * - 그 밖에는 N1-2의 빈 수업 화면 틀
 */
export default function App() {
  const showGallery = new URLSearchParams(window.location.search).has('gallery');
  return <Stage>{showGallery ? <Gallery /> : <LessonFrame />}</Stage>;
}
