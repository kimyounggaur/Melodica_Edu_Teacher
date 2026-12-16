// 지금 연습 (설계서 5.4): 악보 카드가 보여 주고 손연습·시범 듣기·함께 연주가 연주하는 곡.
//  · 음 익히기(연습 목록이 빈 차시): 고른 음 2박 + 쉼 2박을 만든다(1.x 의 '한 음 불고 쉬기', 설계서 7.1).
//  · 그 밖: 연습 목록에서 고른 것, 고른 것이 없거나 이 차시의 연습이 아니면 첫 번째.
import type { Piece, Position } from '../music/domain';
import type { Lesson } from './schema';
import { sequence } from './practice';

/** 차시별 선택(sessionStore 의 perLesson 중 연습을 정하는 것). 모르는 이름이어도 안전하게 첫 연습으로 돌아간다 */
export type PracticeChoice = { pieceId?: string; pairId?: string; noteIndex?: number; position?: Position };

/**
 * 손자리: 차시가 손자리 바꾸기를 허용하고(controls 의 'position') 학생이 바꿨다면 그것, 아니면 차시의 손자리(5.5·5.7).
 * 허용하지 않는 차시에 남아 있는 값(1.x 에서 옮겨 온 것 등)은 보지 않는다.
 */
export function handPositionOf(lesson: Lesson, choice: PracticeChoice = {}): Position {
  return lesson.controls.includes('position') && choice.position ? choice.position : lesson.position;
}

/** 음 익히기에서 고른 음: lesson.notes 의 noteIndex 번째(범위 밖이면 가까운 끝) */
export function exploreNote(lesson: Lesson, noteIndex = 0): number {
  const last = lesson.notes.length - 1;
  return lesson.notes[Math.max(0, Math.min(last, Math.trunc(noteIndex)))];
}

/**
 * 이 차시에서 배우는 음(건반의 key-lesson, 5.5): 두 음 연결 차시는 지금 쌍의 두 음이라 쌍을 바꾸면 따라 바뀌고,
 * 그 밖의 차시는 차시의 음이다. lesson.notes 에 들어 있는 8차시의 음은 처음 쌍(도 ↔ 레)일 뿐이다(확인 화면의 기본값, 7.3).
 */
export function learningNotes(lesson: Lesson, piece: Piece): readonly number[] {
  if (lesson.kind !== 'pairs') return lesson.notes;
  const notes: number[] = [];
  for (const event of piece.events) {
    if (event.kind === 'note' && event.midi !== undefined && !notes.includes(event.midi)) notes.push(event.midi);
  }
  return notes;
}

/** 이 차시가 지금 연주하는 곡 */
export function pickPiece(lesson: Lesson, choice: PracticeChoice, pieces: Record<string, Piece>): Piece {
  if (lesson.practice.length === 0) {
    const midi = exploreNote(lesson, choice.noteIndex ?? 0);
    return sequence(`explore-${midi}`, '한 음 불고 쉬기', [midi, null], handPositionOf(lesson, choice), [2, 2]);
  }
  const ids = lesson.practice.map((item) => item.pieceId);
  const wanted = lesson.kind === 'pairs' ? choice.pairId : choice.pieceId;
  const id = wanted !== undefined && ids.includes(wanted) ? wanted : ids[0];
  const piece = pieces[id];
  if (!piece) throw new Error(`없는 연습: ${id}`);
  return piece;
}
