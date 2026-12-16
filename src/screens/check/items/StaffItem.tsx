// 오선 그림 (설계서 5.8). Q05 는 오선에 C4·E4·G4·C5 를 온음표로 보여 주고 이름 칸을 가린다(말로 답함), 공개하면 이름 칸에 이름이 나온다.
// 글 문제(NQ02·NQ03)의 곡 오선은 문항이 이름 가림을 정해 두고, 공개해도 그대로다. 오선은 배율 없이 그리므로 한 칸을 넓게(28 / 좁은 배치 24) 잡는다.
import type { StaffScore } from '../../../draw/staff/layout';
import { Staff } from '../../../draw/staff/Staff';
import { DrawBox, useDrawing } from './DrawBox';

const SPACE = { wide: 28, narrow: 24 } as const;

type Props = { score: StaffScore; hideNames: boolean; label: string };

export function StaffItem({ score, hideNames, label }: Props) {
  const { box, layout } = useDrawing();
  return (
    <DrawBox>
      <Staff score={score} space={SPACE[layout]} width={box.width} height={box.height} hideNames={hideNames} label={label} />
    </DrawBox>
  );
}
