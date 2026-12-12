// 수업 내용 2.0 (설계서 7.1). 화면과 엔진은 이 파일에서만 수업 내용을 가져간다.
import { questions } from './checks';
import { exploreNote, handPositionOf, learningNotes, pickPiece, type PracticeChoice } from './currentPiece';
import { lessons } from './lessons';
import { pieces } from './practice';
import type { Piece } from '../music/domain';
import type { Content, Lesson, LessonId, PracticeItem, Question, QuestionId } from './schema';
import { units } from './units';

export type * from './schema';
export { exploreNote, handPositionOf, learningNotes };
export type { PracticeChoice };
export { validateContent } from './validate';

export const content: Content = { version: '2.0.0', units, lessons, pieces, questions };

export function lessonById(id: LessonId): Lesson {
  const lesson = content.lessons.find((l) => l.id === id);
  if (!lesson) throw new Error(`없는 차시: ${id}`);
  return lesson;
}

export function questionById(id: QuestionId): Question {
  const question = content.questions.find((q) => q.id === id);
  if (!question) throw new Error(`없는 문항: ${id}`);
  return question;
}

/** 연습에서 학생에게 보이는 수행 지시: 연습에 따로 적은 것이 있으면 그것, 없으면 차시의 것 */
export function instructionOf(lesson: Lesson, item?: PracticeItem): string {
  return item?.instruction ?? lesson.instruction;
}

/** 이 차시가 지금 연주하는 곡(5.4): 음 익히기는 고른 음 2박 + 쉼 2박, 그 밖은 고른 연습(없으면 첫 연습) */
export function currentPiece(lesson: Lesson, choice: PracticeChoice = {}): Piece {
  return pickPiece(lesson, choice, content.pieces);
}

/** 확인 화면의 문제 수("문제 n개", 7.3): 문항은 하나씩, 가리고 묻기는 묻는 음마다 하나, 박 세기는 들려주는 연습마다 하나 */
export function checkItemCount(lesson: Lesson): number {
  return lesson.checks.reduce((sum, ref) => {
    switch (ref.kind) {
      case 'question':
        return sum + 1;
      case 'conceal':
        return sum + ref.notes.length;
      case 'count':
        return sum + ref.pieceIds.length;
    }
  }, 0);
}
