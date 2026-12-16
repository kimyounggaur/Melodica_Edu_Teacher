// 옥타브 펼침 (설계서 5.5): 건반 카드 머리말의 "옥타브 기본 ▾" → 낮게 · 기본 · 높게. 차시의 controls 에 'octave' 가 있을 때만 놓는다.
// 고르면 재생을 멈추고 건반 범위(C3~C4 · C4~C5 · C5~C6)와 머리말 글자가 바뀌고, 펼침은 닫힌다.
import { useState } from 'react';
import { chooseOctave } from '../../state/lessonChoice';
import type { Octave } from '../../storage/shapes';
import { Popover } from '../../ui/Popover';
import { Segmented, type SegmentedOption } from '../../ui/Segmented';
import type { LessonView } from './lessonView';

/** 옥타브(−1·0·+1)의 이름 */
export const OCTAVE_NAME: Record<Octave, string> = { '-1': '낮게', 0: '기본', 1: '높게' };

const OPTIONS: ReadonlyArray<SegmentedOption<'-1' | '0' | '1'>> = [
  { value: '-1', label: OCTAVE_NAME[-1], testId: 'octave-low' },
  { value: '0', label: OCTAVE_NAME[0], testId: 'octave-base' },
  { value: '1', label: OCTAVE_NAME[1], testId: 'octave-high' },
];

export function OctavePopover({ view }: { view: LessonView }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      label={`옥타브 ${OCTAVE_NAME[view.octave]}`}
      open={open}
      onOpenChange={setOpen}
      align="end"
      triggerTestId="octave"
      contentTestId="octave-popover"
    >
      <Segmented
        aria-label="옥타브 고르기"
        options={OPTIONS}
        value={String(view.octave) as '-1' | '0' | '1'}
        onValueChange={(value) => {
          chooseOctave(view.lesson.id, Number(value) as Octave);
          setOpen(false);
        }}
      />
    </Popover>
  );
}
