// 음 익히기 차시(1·2·5·6·7차시)의 화면 (설계서 5.7). 어떤 조작이 보일지는 수업 내용의 controls 만 보고 정한다:
//  · 건반 카드 머리말 오른쪽: 손 따로 보기(handAlone) · 손자리 바꾸기(position) · 옥타브(octave)
//  · 지금 패널 5행(좁은 배치는 정보 띠의 셋째 칸): 음 칩
// 악보 카드는 음 지도(5.4)이고, 연습은 고른 음 2박 + 쉼 2박이다(content/currentPiece.ts).
import { HandAloneButton } from '../screens/lesson/HandAlone';
import { NoteChips } from '../screens/lesson/NoteChips';
import { OctavePopover } from '../screens/lesson/OctavePopover';
import { PositionButton } from '../screens/lesson/PositionButton';
import type { LessonView } from '../screens/lesson/lessonView';
import type { KindScreen } from './index';

function ExploreControls({ view }: { view: LessonView }) {
  const { controls } = view.lesson;
  return (
    <>
      {controls.includes('handAlone') && <HandAloneButton />}
      {controls.includes('position') && <PositionButton view={view} />}
      {controls.includes('octave') && <OctavePopover view={view} />}
    </>
  );
}

export const exploreScreen: KindScreen = { KeyboardControls: ExploreControls, Chips: NoteChips };
