// 차시 화면의 고르기 (설계서 5.5·5.7, 6.1의 둘째 표): 음(칩)·손자리·옥타브(음 익히기)와 연습(숨·박·연습곡·복습)을 바꾸면
// 재생을 멈추고 나서 적용하고, 고른 것은 차시별로 저장한다(sessionStore.perLesson). 칩은 음을 고르기만 하고 소리는 내지 않는다.
import { currentPiece, handPositionOf, lessonById, type LessonId } from '../content';
import type { Position } from '../music/domain';
import { effectiveRange, rangesOf } from '../music/pieceRange';
import type { Octave, RangeChoice } from '../storage/shapes';
import { useLesson } from './lessonStore';
import { applyChange } from './playbackControl';
import { useSession } from './sessionStore';

const choiceOf = (id: LessonId) => useSession.getState().perLesson[id] ?? {};

/** 칩으로 음을 고른다(차시 음의 번호). 연습이 바뀌므로 재생은 멈춘다. 이미 고른 음이면 아무 일도 하지 않는다(재생이 멈추지 않게) */
export function chooseNote(id: LessonId, noteIndex: number): void {
  if ((choiceOf(id).noteIndex ?? 0) === noteIndex) return;
  applyChange('choice');
  useSession.getState().setPerLesson(id, { noteIndex });
}

/** 손자리를 바꾼다. 재생을 멈춘 뒤 적용하고, 손은 새 자리로 옮겨 간다(5.5). 이미 그 손자리이면 아무 일도 하지 않는다 */
export function choosePosition(id: LessonId, position: Position): void {
  if (handPositionOf(lessonById(id), choiceOf(id)) === position) return;
  applyChange('choice');
  useSession.getState().setPerLesson(id, { position });
}

/**
 * 옥타브(낮게·기본·높게)를 바꾼다. 건반 범위와 머리말이 바뀐다. 범위 밖의 음을 눌러 옮겨 가 있던 건반(rangeLow)은
 * 옥타브가 정한 범위로 돌아와야 새 옥타브가 보이므로 함께 지운다(같은 옥타브를 다시 골라도 그 범위로 돌아온다).
 */
export function chooseOctave(id: LessonId, octave: Octave): void {
  const unchanged = (choiceOf(id).octave ?? 0) === octave;
  if (unchanged && useLesson.getState().rangeLow === null) return;
  applyChange('choice');
  useSession.getState().setPerLesson(id, { octave });
  useLesson.getState().showRange(null);
}

/**
 * 연습을 고른다(악보 카드 머리말의 연습 고르기, 두 음 연결 차시는 음 쌍). 악보가 바뀌므로 재생을 멈춘 뒤 적용한다.
 * 이 차시의 연습이 아니거나 이미 그 연습이면 아무 일도 하지 않는다(재생이 멈추지 않게).
 */
export function choosePractice(id: LessonId, pieceId: string): void {
  const lesson = lessonById(id);
  if (!lesson.practice.some((item) => item.pieceId === pieceId)) return;
  const choice = choiceOf(id);
  if (currentPiece(lesson, choice).id === pieceId) return;
  applyChange('choice');
  useSession.getState().setPerLesson(id, lesson.kind === 'pairs' ? { pairId: pieceId } : { pieceId });
}

/**
 * 연습 구간(전체·1마디·2마디)을 고른다(연습곡·복습 차시의 구간 칩, 5.4). 연습과 마찬가지로 재생을 멈춘 뒤 적용하고 차시별로 저장한다.
 * 지금 곡에서 고를 수 없는 구간(한 마디짜리 곡의 1마디·2마디)이거나 이미 그 구간이면 아무 일도 하지 않는다(재생이 멈추지 않게).
 */
export function chooseRange(id: LessonId, range: RangeChoice): void {
  const choice = choiceOf(id);
  const piece = currentPiece(lessonById(id), choice);
  if (!rangesOf(piece).includes(range) || effectiveRange(piece, choice.range) === range) return;
  applyChange('choice');
  useSession.getState().setPerLesson(id, { range });
}
