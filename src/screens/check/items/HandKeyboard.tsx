// 건반 + 손 그림 (Q06 · 가리고 묻기, 설계서 5.8): 한 음(emphasis)을 눌러 강조하고 그 음을 누르는 손가락을 눌린 모양으로 보여 준다.
// 가리는 것은 둘 중 하나다: 계이름(concealNames, 이름 칸이 빈 상자) 또는 손 번호(hideNumbers, 손끝 번호표의 숫자). 공개하면 보인다.
// 건반은 C4~C5 한 옥타브(흰건반 8개)라서 손 그림 배율이 수업 화면과 같다. 건반을 누르면 소리가 난다(6.3).
import { HandLayer } from '../../../draw/hand/HandLayer';
import { Keyboard } from '../../../draw/keyboard/Keyboard';
import { keyLayout } from '../../../draw/keyboard/keyGeometry';
import type { Position } from '../../../music/domain';
import { lessonCommands } from '../../../state/lessonInput';
import { useLesson } from '../../../state/lessonStore';
import { useReducedMotion } from '../../../state/useReducedMotion';
import { DrawBox, useDrawing } from './DrawBox';

/** 이 그림이 보여 주는 건반 범위: 낮은 도(C4)에서 높은 도(C5)까지 */
export const HAND_KEYS = { low: 60, high: 72 } as const;
const LAYOUT = keyLayout(HAND_KEYS.low, HAND_KEYS.high);

type Props = {
  position: Position;
  /** 강조하는 음: 건반이 지금 음 색으로 눌리고 손이 그 음을 누른 모양이 된다 */
  emphasis: number;
  concealNames: boolean;
  hideNumbers: boolean;
};

export function HandKeyboard({ position, emphasis, concealNames, hideNumbers }: Props) {
  const { keyboardScale } = useDrawing();
  const pressed = useLesson((s) => s.pressed);
  const reduced = useReducedMotion();
  return (
    <DrawBox>
      <Keyboard
        low={HAND_KEYS.low}
        high={HAND_KEYS.high}
        scale={keyboardScale}
        nowMidi={emphasis}
        pressedMidi={pressed}
        nameBand="top"
        concealNames={concealNames}
        commands={lessonCommands()}
        hand={<HandLayer position={position} resting={emphasis} layout={LAYOUT} scale={keyboardScale} hideNumbers={hideNumbers} reducedMotion={reduced} />}
      />
    </DrawBox>
  );
}
