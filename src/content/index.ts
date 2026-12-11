// 수업 내용 2.0 (설계서 7.1). 화면과 엔진은 이 파일에서만 수업 내용을 가져간다.
import { questions } from './checks';
import { lessons } from './lessons';
import { pieces } from './practice';
import type { Content, Lesson, LessonId, PracticeItem, Question, QuestionId } from './schema';
import { units } from './units';

export type * from './schema';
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
