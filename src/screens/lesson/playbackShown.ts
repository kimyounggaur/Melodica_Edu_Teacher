// 재생 중 카드들이 보여 주는 값 (설계서 5.4~5.6, 6.8). 악보 커서·눌린 건반·손·큰 계이름·음 정보·박 표시가 같은 음을
// 가리키도록, 엔진 프레임에서 온 재생 값(PlaybackView) 하나에서 모두 한 번에 만든다. 화면도 저장소도 모르는 순수 함수다.
//
//  · 가만히 있을 때(READY): 고른 음 그대로(N4-3). 눌림은 직접 누른 건반뿐이다.
//  · 예비박(COUNT_IN): 큰 자리는 박 수를 거꾸로 센 숫자(4·3·2·1). 곡의 첫 사건에 커서가 서서 어디서 시작하는지 보인다.
//  · 재생(PLAYING): 지금 사건의 음. 쉼이면 큰 자리 "쉼", 건반 눌림 없음, 커서는 쉼표에.
//  · 일시정지(PAUSED): 멈춘 자리를 그대로 두되 소리 나는 음은 없다.
import { BOARD_LABELS, boardCells } from '../../draw/board/boardModel';
import type { Piece, Position } from '../../music/domain';
import type { PlaybackView } from '../../state/playbackView';
import { bigNameOf, noteInfo, type LessonView } from './lessonView';

/** 쉼에서 큰 자리에 쓰는 글(5.6의 2행)과 음 정보 줄의 글 */
export const REST_BIG = '쉼';
export const REST_INFO = '쉬는 박';
/** 예비박 동안 음 정보 줄의 글: 짧아야 좁은 배치에서 큰 숫자(72)가 줄어들지 않는다 */
export const COUNT_IN_INFO = '예비박';

/**
 * 숨 차시(3·4차시)의 큰 자리와 음 정보 줄 (5.6·5.7): 큰 자리는 지금 숨 상태("준비"·"내쉬기"·"쉼"), 음 정보 자리는 마디 안의 박
 * "4박 중 2박째". 가만히 있을 때는 이 연습에 내쉬기와 쉼이 몇 박씩 있는지("내쉬기 4박 · 쉼 4박")를 판의 상태 글자와 같은 말로 보여 준다
 * (연습 이름 "네 박"은 소리 박 수이고 곡은 쉼까지 8박이라, 곡 전체의 박 수를 쓰면 이름과 어긋난다). 계이름·손 번호는 말하지 않는다(건반도 손도 없는 차시).
 */
export const breathInfo = (meter: number, beat: number): string => `${meter}박 중 ${beat}박째`;
export function breathIdleInfo(piece: Piece): string {
  const cells = boardCells(piece);
  const sound = cells.filter((cell) => cell.label === BOARD_LABELS.sound).length;
  const rest = cells.length - sound;
  return rest > 0 ? `${BOARD_LABELS.sound} ${sound}박 · ${BOARD_LABELS.rest} ${rest}박` : `${BOARD_LABELS.sound} ${sound}박`;
}
const isBreath = (view: LessonView): boolean => view.lesson.kind === 'breath';

export type Shown = {
  /** 큰 자리에 보이는 것: 가만히 있을 때의 고른 음 · 재생 중의 음 · 쉼 · 예비박 숫자 */
  kind: 'idle' | 'note' | 'rest' | 'count';
  /** 큰 자리의 글(계이름·"쉼"·숫자) */
  big: string;
  /** 음 정보 줄의 글 */
  info: string;
  /** 건반에 눌려 있는 음: 재생 중 소리 나는 음이 먼저, 없으면 직접 누른 건반 */
  pressedMidi: number | null;
  /** 건반의 '지금 음'(눌림이 아닌 표시). 쉼이면 없다 */
  nowMidi: number | null;
  /** 손이 쓰는 손자리: 재생 중에는 곡이 정한 것, 아니면 차시 화면의 것 */
  position: Position;
  /** 악보 커서: 곡은 사건 번호와 박 번호(0부터), 음 지도는 음 번호. 없으면 null */
  cursor: { index: number | null; beat: number | null };
  /** 박 표시: 켤 점(0부터)과 글 */
  dot: number | null;
  beatText: string;
  /** 예비박·재생·일시정지 중인가 */
  active: boolean;
};

export type ShownInput = {
  view: LessonView;
  playback: PlaybackView;
  /** 직접 누르고 있는 건반(저장소의 pressed) */
  manual: number | null;
  bpm: number;
};

const idleBeatText = (meter: number, bpm: number): string => `${meter}/4 · 빠르기 ${bpm}`;

/**
 * 손이 가만히 있을 때 취하는 누르는 모양의 음(5.7): 음 익히기 차시에서 재생하지 않을 때는 칩으로 고른 음을 누른 모양이다(소리 없음).
 * 재생 중·일시정지·예비박에는 없다 — 그때 손은 곡이 누르는 음을 따른다. 그 밖의 차시에도 없다.
 */
export const restingPressOf = (view: LessonView, shown: Pick<Shown, 'kind'>): number | null =>
  view.lesson.kind === 'explore' && shown.kind === 'idle' ? view.nowMidi : null;

/** 재생하지 않을 때의 화면 값: 고른 음(N4-3). 음 지도는 고른 음에 커서가 선다 */
function idleOf(view: LessonView, manual: number | null, bpm: number): Shown {
  const breath = isBreath(view);
  return {
    kind: 'idle',
    big: breath ? BOARD_LABELS.ready : bigNameOf(view.nowMidi),
    info: breath ? breathIdleInfo(view.piece) : noteInfo(view.nowMidi, view.position, view.lesson.display.hand),
    pressedMidi: manual,
    nowMidi: view.nowMidi,
    position: view.position,
    cursor: { index: view.scoreKind === 'map' ? view.noteIndex : null, beat: null },
    dot: null,
    beatText: idleBeatText(view.piece.meter, bpm),
    active: false,
  };
}

/** 악보 커서: 곡은 지금 사건(쉼 포함)과 지금 박, 음 지도는 지금 소리 나는 음의 번호(쉬는 박에는 꺼진다) */
function cursorOf(view: LessonView, playback: PlaybackView, midi: number | null): Shown['cursor'] {
  if (view.scoreKind === 'piece') {
    // 여기에 온 것은 곡 안의 사건이 있을 때뿐이라(shownOf 가 사건이 없으면 먼저 돌아간다) eventIndex 는 0 이상이다
    const beat = (playback.bar - 1) * view.piece.meter + (playback.beat - 1);
    return { index: playback.eventIndex, beat };
  }
  const found = midi === null ? -1 : view.lesson.notes.indexOf(midi);
  return { index: found >= 0 ? found : null, beat: null };
}

/** 이 순간의 화면 값. 같은 입력이면 같은 값이다 */
export function shownOf({ view, playback, manual, bpm }: ShownInput): Shown {
  if (playback.state === 'READY') return idleOf(view, manual, bpm);
  const event = playback.eventIndex >= 0 ? view.piece.events[playback.eventIndex] : undefined;
  if (!event) return { ...idleOf(view, manual, bpm), active: true, beatText: `${playback.bar}마디 · ${playback.beat}박째` };

  const midi = event.kind === 'note' && event.midi !== undefined ? event.midi : null;
  const common = {
    pressedMidi: playback.soundingMidi[0] ?? manual,
    nowMidi: midi,
    position: playback.position,
    cursor: cursorOf(view, playback, midi),
    active: true,
  };

  if (playback.state === 'COUNT_IN') {
    const beat = playback.countInBeat ?? 1;
    return {
      ...common,
      kind: 'count',
      big: String(Math.max(1, view.piece.meter - beat + 1)),
      info: COUNT_IN_INFO,
      dot: beat - 1,
      beatText: `예비박 · ${beat}박째`,
    };
  }

  const beat = { dot: playback.beat - 1, beatText: `${playback.bar}마디 · ${playback.beat}박째` };
  if (isBreath(view)) {
    const info = breathInfo(view.piece.meter, playback.beat);
    return midi === null
      ? { ...common, kind: 'rest', big: REST_BIG, info, ...beat }
      : { ...common, kind: 'note', big: BOARD_LABELS.sound, info, ...beat };
  }
  if (midi === null) return { ...common, kind: 'rest', big: REST_BIG, info: REST_INFO, ...beat };
  return {
    ...common,
    kind: 'note',
    big: bigNameOf(midi),
    info: noteInfo(midi, playback.position, view.lesson.display.hand),
    ...beat,
  };
}
