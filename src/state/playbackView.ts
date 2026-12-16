// 화면이 읽는 재생 값 (설계서 6.8). 엔진의 프레임은 1초에 60번 바뀌는 tick 을 담지만, 화면이 알아야 하는 것은
// 음·박·예비박 숫자·손자리가 바뀌는 순간뿐이다. 그래서 그것만 추린 값을 만들고, 같은 값이면 앞의 것을 그대로 돌려줘서
// 카드들이 tick 마다 다시 그려지지 않게 한다. React 도 저장소도 모르는 순수 함수라서 표로 시험한다.
import type { PlaybackFrame, TransportState } from '../engine';
import type { Position } from '../music/domain';

/** 화면이 보는 재생 값: 음·박·예비박 숫자·손자리가 바뀔 때만 새 값이 된다 */
export type PlaybackView = {
  state: TransportState;
  /** 곡(piece.events) 안의 지금 사건. 없으면 -1 */
  eventIndex: number;
  /** 지금 소리 나는 음. 예비박·일시정지·쉼에서는 비어 있다 */
  soundingMidi: readonly number[];
  /** 지금 마디와 박(1부터) */
  bar: number;
  beat: number;
  /** 예비박 중이면 지금 몇 박째(1부터), 아니면 null */
  countInBeat: number | null;
  /** 곡이 지금 가리키는 손자리(손자리 이동이 끝난 뒤에 바뀐다) */
  position: Position;
};

/** 아무것도 재생하지 않을 때의 값 */
export const IDLE_PLAYBACK: PlaybackView = {
  state: 'READY', eventIndex: -1, soundingMidi: [], bar: 1, beat: 1, countInBeat: null, position: 'c-position',
};

const sameView = (a: PlaybackView, b: PlaybackView): boolean =>
  a.state === b.state && a.eventIndex === b.eventIndex && a.bar === b.bar && a.beat === b.beat
  && a.countInBeat === b.countInBeat && a.position === b.position
  && a.soundingMidi.length === b.soundingMidi.length && a.soundingMidi.every((midi, i) => midi === b.soundingMidi[i]);

/** 엔진의 상태·프레임에서 화면 값을 만든다. 앞의 값과 같으면 앞의 것을 그대로 돌려준다(같은 객체) */
export function playbackViewOf(state: TransportState, frame: PlaybackFrame, previous: PlaybackView): PlaybackView {
  const next: PlaybackView = {
    state,
    eventIndex: frame.eventIndex,
    soundingMidi: [...frame.soundingMidi],
    bar: frame.bar,
    beat: frame.beat,
    countInBeat: frame.countInBeat,
    position: frame.position,
  };
  return sameView(previous, next) ? previous : next;
}
