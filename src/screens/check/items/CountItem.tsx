// 박 세기 (3차시, 자동, 설계서 5.8): 숨·박 판의 소리 줄을 가리고 '들려주기'로 두 박·네 박 연습을 들려준다(소리 끔이면 판만 움직임).
// 지금 칸은 재생 값에서 구한다(마디·박 → 곡의 박 칸). 공개하면 소리 줄이 나오고 정답 선택지가 표시된다.
import { Button } from '../../../ui/Button';
import type { Piece } from '../../../music/domain';
import { BeatBoard, type BoardNow } from '../../../draw/board/BeatBoard';
import { playSample } from '../../../state/checkSample';
import { usePlayback } from '../../../state/usePlayback';
import { DrawBox, useDrawing } from './DrawBox';

type Props = { piece: Piece; revealed: boolean };

export function CountItem({ piece, revealed }: Props) {
  const { box } = useDrawing();
  const playback = usePlayback();
  const playing = playback.state === 'PLAYING';
  const now: BoardNow = playing && playback.eventIndex >= 0 ? { part: 'piece', index: (playback.bar - 1) * piece.meter + playback.beat - 1 } : null;
  return (
    <DrawBox>
      <BeatBoard piece={piece} width={box.width} withReady={false} now={now} hideSound={!revealed} />
      <Button className="ck-sample" label={playing ? '멈추기' : '들려주기'} tone="normal" data-testid="play-sample" aria-pressed={playing} onClick={() => void playSample(piece)} />
    </DrawBox>
  );
}
