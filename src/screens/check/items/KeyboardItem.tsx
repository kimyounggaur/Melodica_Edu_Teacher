// 건반 문제 (Q01, 설계서 5.8): 흰건반 15개(C4~C6), 이름 가림. 선생님이 학생의 답을 건반을 눌러 "고른 답"으로 표시한다.
// 공개하면 정답 건반(데이터의 answers)에 primary 테두리 + 이름("도") + "정답"이 붙는다. 정답은 문항 데이터에서만 읽는다.
// 건반을 누르면 소리도 난다(6.3, 결정 3): 입력 명령(pressKey)이 소리 규칙대로 정하고, 표시는 따로 저장소(checkStore)에 쌓는다.
import { useMemo } from 'react';
import type { CheckItem } from '../../../content/checkItems';
import { Keyboard } from '../../../draw/keyboard/Keyboard';
import { keyLayout } from '../../../draw/keyboard/keyGeometry';
import { KEYBOARD_KEYS_VIEWBOX } from '../../../stage/regions';
import { lessonCommands } from '../../../state/lessonInput';
import { useLesson } from '../../../state/lessonStore';
import { keyMarks } from '../checkModel';
import { DrawBox, useDrawing } from './DrawBox';

type Props = {
  item: Extract<CheckItem, { kind: 'keyboard' }>;
  revealed: boolean;
  marked: readonly number[];
  onToggleKey: (midi: number) => void;
};

export function KeyboardItem({ item, revealed, marked, onToggleKey }: Props) {
  const { keysScale } = useDrawing();
  const pressed = useLesson((s) => s.pressed);
  const whites = useMemo(() => keyLayout(item.low, item.high).whites.map((key) => key.midi), [item.low, item.high]);
  const marks = useMemo(() => keyMarks(whites, item.answers, marked, revealed), [whites, item.answers, marked, revealed]);
  return (
    <DrawBox>
      <Keyboard
        low={item.low}
        high={item.high}
        scale={keysScale}
        view={KEYBOARD_KEYS_VIEWBOX}
        pressedMidi={pressed}
        nameBand={null}
        concealNames
        commands={lessonCommands()}
        marks={marks}
        onMarkKey={onToggleKey}
      />
    </DrawBox>
  );
}
