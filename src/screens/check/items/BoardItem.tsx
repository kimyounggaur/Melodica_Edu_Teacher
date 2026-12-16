// 숨·박 판 그림 (설계서 5.8): 글 문제(Q07 · NQ04)가 문항에 정해 둔 판, 그리고 박 세기(3차시)의 판.
// 박 세기는 소리 줄을 가려서(hideSound) 박 칸과 번호만 보여 주고, 공개하면 소리 막대·상태 글자가 나온다("판의 박 수").
import type { Piece } from '../../../music/domain';
import { BeatBoard } from '../../../draw/board/BeatBoard';
import { DrawBox, useDrawing } from './DrawBox';

type Props = { piece: Piece; hideSound?: boolean };

export function BoardItem({ piece, hideSound = false }: Props) {
  const { box } = useDrawing();
  return (
    <DrawBox>
      <BeatBoard piece={piece} width={box.width} withReady={false} now={null} hideSound={hideSound} />
    </DrawBox>
  );
}
