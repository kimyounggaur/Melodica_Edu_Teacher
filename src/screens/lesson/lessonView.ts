// 수업 화면의 카드들이 함께 보는 값 (설계서 5.4~5.6). 악보 카드·건반 카드·지금 패널이 같은 차시 상태에서 같은 값을 읽도록
// 한 곳에서 만든다. 화면도 저장소도 모르는 순수 함수라서 표로 시험한다.
import { currentPiece, instructionOf, lessonById, learningNotes, type Lesson, type LessonId, type LessonKind, type PracticeChoice } from '../../content';
import type { KeyRange } from '../../input/commands';
import { fingerFor, pitchName, type Piece, type Position } from '../../music/domain';
import { effectiveRange } from '../../music/pieceRange';
import { SHIFT_LAST, routeOf, routeParts, type ShiftStep } from '../../music/shiftModel';
import { staffSolfege } from '../../music/spelling';
import { visibleRangeOf } from '../../state/keyRange';
import type { Octave, PerLesson, RangeChoice } from '../../storage/shapes';

export type LessonView = {
  lesson: Lesson;
  /** 지금 연습: 악보 카드 머리말의 이름과 박자, 그리고 재생이 연주하는 곡 */
  piece: Piece;
  /** 학생용 수행 지시: 지금 연습에 따로 적은 것이 있으면 그것, 없으면 차시의 것(7.2) */
  instruction: string;
  /**
   * 손자리: 지금 연습이 시작하는 손자리. 음 익히기는 고른 손자리(차시가 'position' 조작을 허용할 때)나 차시의 손자리이고,
   * 두 음 연결 차시는 지금 쌍의 손자리라서 쌍을 바꾸면 따라 바뀐다(앞 4쌍 도 자리, 뒤 3쌍 파 자리)
   */
  position: Position;
  octave: Octave;
  /** 건반이 지금 보여 주는 범위 */
  range: KeyRange;
  /** 연습 구간(전체·1마디·2마디, 5.4): 저장된 값을 지금 곡에 맞춘 것. 한 마디짜리 곡에는 나눌 구간이 없어 전체다 */
  practiceRange: RangeChoice;
  /** 이 차시에서 배우는 음(건반의 key-lesson): 두 음 연결 차시는 지금 쌍의 두 음, 그 밖은 차시의 음 */
  notes: readonly number[];
  /** 고른 음의 번호(위 notes 안에서)와 그 음. 칩(N5-1)이 바꾸고, 정한 것이 없으면 첫 음 */
  noteIndex: number;
  nowMidi: number;
  /** 손 그림이 보이는가: 손을 보여 주는 차시이고 '손 그림 숨기기'가 꺼져 있음 */
  handVisible: boolean;
  /** 악보 카드가 그리는 것: 음 익히기 차시는 음 지도, 그 밖은 지금 연습의 악보 */
  scoreKind: 'map' | 'piece';
};

/** 이 차시의 화면 값. `choice` 는 session 의 차시별 선택, `shownLow` 는 범위 밖 음을 눌러 옮겨 간 건반의 낮은 도 */
export function lessonViewOf(id: LessonId, choice: PerLesson | undefined, shownLow: number | null, showHand: boolean): LessonView {
  const lesson = lessonById(id);
  const octave: Octave = choice?.octave ?? 0;
  const picked: PracticeChoice = choice ?? {};
  const piece = currentPiece(lesson, picked);
  const notes = learningNotes(lesson, piece);
  const noteIndex = Math.max(0, Math.min(notes.length - 1, Math.trunc(choice?.noteIndex ?? 0)));
  return {
    lesson,
    piece,
    instruction: instructionOf(lesson, lesson.practice.find((item) => item.pieceId === piece.id)),
    position: piece.initialPositionId,
    octave,
    range: visibleRangeOf(octave, shownLow),
    practiceRange: effectiveRange(piece, choice?.range),
    notes,
    noteIndex,
    nowMidi: notes[noteIndex],
    handVisible: lesson.display.hand && showHand,
    scoreKind: lesson.kind === 'explore' ? 'map' : 'piece',
  };
}

/** 지금 패널의 소제목 (5.6의 1행): 숨 차시는 "지금 숨", 손자리 이동 차시는 "손자리 이동", 그 밖은 "지금 배우는 음" */
export const nowSubtitleOf = (kind: LessonKind): string =>
  kind === 'breath' ? '지금 숨' : kind === 'shift' ? '손자리 이동' : '지금 배우는 음';

/**
 * 가만히 있을 때 큰 자리에 계이름 대신 쓰는 글 (5.7): 손자리 이동 차시는 이동 길 "도 자리 → 파 자리"(두 토막). 그 밖의 차시는 없다.
 * 재생 중에는 이 글을 쓰지 않는다 — 큰 자리는 지금 음·"쉼"·예비박 숫자다.
 */
export const bigIdleOf = (view: LessonView): [string, string] | null =>
  view.lesson.kind === 'shift' ? routeParts(routeOf(view.piece)) : null;

/**
 * 손자리 이동 차시에서 단계별 보기가 '완료'이면 손은 도착 손자리에 있다. 가만히 있을 때의 손자리·지금 음도 거기에 맞춘다:
 * 도착한 뒤 곡이 처음 누르는 음(9차시는 파 자리의 높은 도, 손 5)이 지금 음이다. 다른 단계와 다른 차시는 값을 바꾸지 않는다
 * (이동 중에 손 번호만 먼저 바뀌지 않는다).
 */
export function shiftViewOf(view: LessonView, step: ShiftStep | null): LessonView {
  if (view.lesson.kind !== 'shift' || step !== SHIFT_LAST) return view;
  const cue = view.piece.cues?.[0];
  const arrived = cue ? cue.startTick + cue.durationTick : 0;
  const next = view.piece.events.find((event) => event.kind === 'note' && event.midi !== undefined && event.startTick >= arrived);
  const midi = next?.midi ?? view.nowMidi;
  return { ...view, position: routeOf(view.piece).to, nowMidi: midi, noteIndex: Math.max(0, view.notes.indexOf(midi)) };
}

/** 가리기 토글 셋 중 이 차시에 있는 것. 1차시는 손이 없어서 손 번호·손 그림이 없고, 숨 차시는 셋 다 없다(5.6) */
export type ToggleSet = { names: boolean; fingers: boolean; hand: boolean };
export function togglesOf(lesson: Lesson): ToggleSet {
  const breath = lesson.kind === 'breath';
  const hand = lesson.display.hand && !breath;
  return { names: !breath, fingers: hand, hand };
}

/** 손 번호가 없는 음의 음 정보 뒷말 (5.5·6.5: 가까운 손가락을 지어내지 않는다) */
export const NO_FINGER_TEXT = '손가락은 곡에 맞게 정하기';

/**
 * 음 정보 (5.6의 3행): "E4 · 손 3". 손 번호가 없는 음이면 "C5 · 손가락은 곡에 맞게 정하기".
 * 손을 보여 주지 않는 차시(1·3·4차시)는 손 번호를 말하지 않고 음 이름만 쓴다.
 */
export function noteInfo(midi: number, position: Position, withHand: boolean): string {
  const name = pitchName(midi);
  if (!withHand) return name;
  const finger = fingerFor(midi, position);
  return finger === null ? `${name} · ${NO_FINGER_TEXT}` : `${name} · 손 ${finger}`;
}

/** 큰 계이름의 글: 도·레·미 …, C4 보다 높은 도는 "높은 도" */
export const bigNameOf = (midi: number): string => staffSolfege(midi);

const HANGUL = /[가-힣]/;
/** 글자 폭의 어림값(한글 한 글자 = 1, 띄어쓰기 0.28, 그 밖 0.6). 큰 글자를 칸에 맞추는 데만 쓴다 */
const advanceOf = (text: string): number =>
  [...text].reduce((sum, ch) => sum + (HANGUL.test(ch) ? 1 : ch === ' ' ? 0.28 : 0.6), 0);

/**
 * 큰 계이름이 칸 폭(available)에 들어가는 가장 큰 글자 크기. 화면은 min(기본 크기, 이 값)을 쓴다:
 * 기본(넓은 배치 132, 좁은 배치 72)은 그대로 두고, 칸에 안 들어가는 이름("높은 도")만 줄어든다.
 * 줄어도 학생용 최소(30)보다 크다: 넓은 배치 약 110, 좁은 배치 약 70.
 */
export function fitFont(name: string, available: number): number {
  return Math.floor((available * 0.96) / advanceOf(name));
}
