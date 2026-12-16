// 내용 검사 (설계서 7.1). 오류 글 목록을 돌려주고, 비어 있으면 통과. 단위 테스트(tests/unit/content.test.ts)에서 돈다.
// 1.x 곡과 똑같은지는 이 파일이 아니라 테스트가 1.x 원본(tests/fixtures/v1-content.ts)과 깊은 비교로 지킨다.
import { fingerFor, validatePiece } from '../music/domain';
import type { Content, Control, Lesson, LessonKind, Question } from './schema';

/** 수행 지시 글자 수의 1차 점검 한도. 실제 잘림은 화면 테스트가 잰다 (7.1). */
export const MAX_INSTRUCTION_CHARS = 40;

/** 차시 유형마다 쓸 수 있는 조작 (5.7). 이 밖의 조작은 그 유형에 없다. */
export const CONTROLS_OF_KIND: Record<LessonKind, readonly Control[]> = {
  explore: ['octave', 'position', 'handAlone'],
  breath: [],
  pairs: ['pair'],
  shift: ['steps'],
  piece: ['range'],
  review: ['range'],
};
/** 유형마다 반드시 있어야 하는 조작 */
const REQUIRED_CONTROL: Partial<Record<LessonKind, Control>> = {
  pairs: 'pair', shift: 'steps', piece: 'range', review: 'range',
};

const length = (text: string) => [...text].length;

function validateLesson(lesson: Lesson, content: Content, errors: string[]) {
  const at = lesson.id;
  const pieces = content.pieces;
  const unit = content.units.find((u) => u.id === lesson.unitId);
  if (!unit) errors.push(`${at}: 없는 단원 ${lesson.unitId}`);
  else if (!unit.lessons.includes(lesson.id)) errors.push(`${at}: 단원 ${unit.id}의 차시 목록에 없어요`);
  if (lesson.id !== `L${String(lesson.number).padStart(2, '0')}`) errors.push(`${at}: 차시 번호 ${lesson.number}와 이름이 달라요`);

  for (const [name, text] of [['제목', lesson.title], ['짧은 제목', lesson.shortTitle], ['목표', lesson.objective],
    ['수행 지시', lesson.instruction], ['쉽게 시작하기', lesson.teacher.easy], ['한 걸음 더', lesson.teacher.extension]] as const) {
    if (text.trim() === '') errors.push(`${at}: ${name}이 비었어요`);
  }
  if (length(lesson.shortTitle) >= length(lesson.title)) errors.push(`${at}: 짧은 제목이 제목보다 짧지 않아요`);
  if (lesson.notes.length === 0) errors.push(`${at}: 음이 없어요`);
  if (lesson.sourcePages.length === 0) errors.push(`${at}: 교재 쪽수가 없어요`);

  // 수행 지시는 차시 것과 연습별 것 모두 40자 이하
  const instructions = [['차시', lesson.instruction], ...lesson.practice.flatMap((p) => (p.instruction === undefined ? [] : [[p.pieceId, p.instruction]]))];
  for (const [who, text] of instructions) {
    if (length(text) > MAX_INSTRUCTION_CHARS) errors.push(`${at}: ${who} 수행 지시가 ${MAX_INSTRUCTION_CHARS}자를 넘어요 (${length(text)}자)`);
  }

  // 연습: 음 익히기는 비우고, 나머지는 있어야 한다. 곡은 모두 있어야 한다.
  if (lesson.kind === 'explore' && lesson.practice.length > 0) errors.push(`${at}: 음 익히기의 연습 목록은 비워야 해요`);
  if (lesson.kind !== 'explore' && lesson.practice.length === 0) errors.push(`${at}: 연습이 하나도 없어요`);
  const seen = new Set<string>();
  for (const p of lesson.practice) {
    if (!pieces[p.pieceId]) errors.push(`${at}: 없는 곡 ${p.pieceId}`);
    if (seen.has(p.pieceId)) errors.push(`${at}: 연습에 곡 ${p.pieceId}이 두 번 들어 있어요`);
    seen.add(p.pieceId);
    if (p.label.trim() === '') errors.push(`${at}: ${p.pieceId}의 이름이 비었어요`);
  }

  // 조작은 차시 유형과 맞아야 한다 (예: range 는 연습곡·복습만)
  const allowed = CONTROLS_OF_KIND[lesson.kind];
  for (const control of lesson.controls) {
    if (!allowed.includes(control)) errors.push(`${at}: ${lesson.kind} 차시에 맞지 않는 조작 ${control}`);
  }
  if (new Set(lesson.controls).size !== lesson.controls.length) errors.push(`${at}: 같은 조작이 두 번 있어요`);
  const required = REQUIRED_CONTROL[lesson.kind];
  if (required && !lesson.controls.includes(required)) errors.push(`${at}: ${lesson.kind} 차시에 필요한 조작 ${required}이 없어요`);

  // 확인: 하나 이상, 참조가 모두 있어야 한다
  if (lesson.checks.length === 0) errors.push(`${at}: 확인이 하나도 없어요`);
  for (const check of lesson.checks) {
    if (check.kind === 'question') {
      if (!content.questions.some((qn) => qn.id === check.id)) errors.push(`${at}: 없는 문항 ${check.id}`);
    } else if (check.kind === 'conceal') {
      if (check.notes.length === 0) errors.push(`${at}: 가리고 묻기에 음이 없어요`);
      for (const midi of check.notes) if (!Number.isInteger(midi) || midi < 0 || midi > 127) errors.push(`${at}: 잘못된 MIDI ${midi}`);
    } else {
      if (check.pieceIds.length === 0) errors.push(`${at}: 박 세기에 곡이 없어요`);
      for (const id of check.pieceIds) if (!pieces[id]) errors.push(`${at}: 박 세기의 없는 곡 ${id}`);
    }
  }
  // 복습은 12문항 전부를 문항 순서대로
  if (lesson.kind === 'review') {
    const asked = lesson.checks.flatMap((c) => (c.kind === 'question' ? [c.id] : []));
    if (asked.join() !== content.questions.map((qn) => qn.id).join()) errors.push(`${at}: 복습은 12문항 전부를 순서대로 담아야 해요`);
  }
}

function validateQuestion(question: Question, content: Content, errors: string[]) {
  const at = question.id;
  const { choices, correct } = question;
  if (question.prompt.trim() === '' || question.answer.trim() === '' || question.explanation.trim() === '') errors.push(`${at}: 문제·정답·설명 중 빈 것이 있어요`);
  if (choices) {
    if (choices.length < 2) errors.push(`${at}: 선택지가 둘보다 적어요`);
    if (correct === undefined || !Number.isInteger(correct) || correct < 0 || correct >= choices.length) errors.push(`${at}: 정답 번호가 선택지 밖이에요`);
    else if (choices[correct] !== question.answer) errors.push(`${at}: 정답 글 "${question.answer}"이 선택지 "${choices[correct]}"와 달라요`);
    if (new Set(choices).size !== choices.length) errors.push(`${at}: 같은 선택지가 두 번 있어요`);
  } else if (correct !== undefined) errors.push(`${at}: 선택지가 없는데 정답 번호가 있어요`);

  if (question.type === 'keyboard') {
    const k = question.keyboard;
    if (!k) errors.push(`${at}: 건반 문항에 keyboard 정보가 없어요`);
    else {
      if (k.low >= k.high) errors.push(`${at}: 건반 범위가 잘못됐어요`);
      if (k.answers.length === 0) errors.push(`${at}: 건반 정답이 없어요`);
      for (const midi of k.answers) if (midi < k.low || midi > k.high) errors.push(`${at}: 정답 건반 ${midi}이 범위 밖이에요`);
    }
  }
  if (question.type === 'staff' && (!question.staff || question.staff.notes.length === 0)) errors.push(`${at}: 오선 문항에 음이 없어요`);
  if (question.type === 'finger') {
    const f = question.finger;
    if (!f) errors.push(`${at}: 손 번호 문항에 finger 정보가 없어요`);
    else {
      if (correct !== undefined && correct + 1 !== f.digit) errors.push(`${at}: 정답 번호와 손 ${f.digit}이 달라요`);
      if (f.target !== undefined && fingerFor(f.target, f.position) !== f.digit) errors.push(`${at}: ${f.position}에서 ${f.target}의 손 번호는 ${f.digit}이 아니에요`);
    }
  }
  if (question.type === 'oral' && choices) errors.push(`${at}: 말로 답하는 문항에 선택지가 있어요`);
  if (question.visual && !content.pieces[question.visual.pieceId]) errors.push(`${at}: 그림의 없는 곡 ${question.visual.pieceId}`);
}

export function validateContent(content: Content): string[] {
  const errors: string[] = [];

  // 곡: 1.x 검사를 그대로 통과해야 한다
  for (const [key, piece] of Object.entries(content.pieces)) {
    if (piece.id !== key) errors.push(`곡 ${key}: id가 ${piece.id}예요`);
    for (const error of validatePiece(piece)) errors.push(`곡 ${key}: ${error}`);
  }

  // 이름은 겹치지 않는다
  for (const [name, ids] of [['단원', content.units.map((u) => u.id)], ['차시', content.lessons.map((l) => l.id)], ['문항', content.questions.map((qn) => qn.id)]] as const) {
    if (new Set(ids).size !== ids.length) errors.push(`${name} 이름이 겹쳐요`);
  }

  // 단원 ↔ 차시: 모든 차시가 한 단원에 한 번씩, 차례대로
  const listed = content.units.flatMap((u) => u.lessons);
  if (listed.join() !== content.lessons.map((l) => l.id).join()) errors.push('단원의 차시 목록이 차시 순서와 달라요');
  for (const unit of content.units) {
    for (const id of unit.lessons) if (content.lessons.find((l) => l.id === id)?.unitId !== unit.id) errors.push(`단원 ${unit.id}: 차시 ${id}의 단원이 달라요`);
  }

  for (const lesson of content.lessons) validateLesson(lesson, content, errors);
  for (const question of content.questions) validateQuestion(question, content, errors);

  // 12문항이 모두 어느 차시에든 배정되어야 한다
  const assigned = new Set(content.lessons.flatMap((l) => l.checks.flatMap((c) => (c.kind === 'question' ? [c.id] : []))));
  for (const question of content.questions) if (!assigned.has(question.id)) errors.push(`${question.id}: 어느 차시에도 배정되지 않았어요`);

  return errors;
}
