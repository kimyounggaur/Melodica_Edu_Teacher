// 확인 화면에 나오는 문제 목록 (설계서 5.8·7.3). 차시의 확인 연결(CheckRef)을 화면이 그릴 문제(CheckItem)로 풀어 쓴다.
//  · 문항(question): 부록 E 의 12문항. 정답은 문항 데이터에서만 읽는다 — 문항 번호로 특별 처리하지 않는다(N6-1).
//  · 가리고 묻기(conceal): 문항이 없는 차시(5·6·8차시)의 자동 문제. 묻는 음마다 하나, "이 건반의 계이름은?"(계이름 가림) 또는 "이 음은 손 몇 번?"(손 번호 가림).
//    두 음 연결(8차시)은 쌍을 바꾸면 따라 바뀐다: 데이터에 적어 둔 음은 처음 쌍(도 ↔ 레)일 뿐이고, 지금 쌍의 두 음을 묻는다.
//  · 박 세기(count): 3차시의 자동 문제. 연습마다 하나, "몇 박 동안 소리가 났나요?"(2박 / 4박).
// 화면도 저장소도 모르는 순수 함수라서 표로 시험한다(tests/unit/check-items.test.ts).
import { POSITIONS, PPQ, type Piece, type Position } from '../music/domain';
import { staffSolfege } from '../music/spelling';
import { questions } from './checks';
import { learningNotes, pickPiece, type PracticeChoice } from './currentPiece';
import { pieces } from './practice';
import type { CheckRef, Lesson, Midi, Question } from './schema';

/** 문제 하나가 모두 가진 것 */
type Base = {
  /** 저장소(checkStore)가 문제를 알아보는 이름. 한 차시 안에서 겹치지 않는다 */
  key: string;
  prompt: string;
  /** 공개한 뒤 말로 읽어 주는 정답 글 */
  answer: string;
  /** 공개 뒤의 설명. 자동 문제에는 없다 */
  explanation: string | null;
};
type Choices = { choices: readonly string[]; correct: number };

/** 선택형 글 문제 옆에 놓는 그림: 숨·박 판 또는 오선(이름 칸 가림 여부) */
export type TextPicture = { kind: 'board' | 'staff'; piece: Piece; hideNames: boolean };

export type CheckItem =
  /** Q01: 건반 그림에서 정답 건반(answers)을 선생님이 눌러 표시한다 */
  | (Base & { kind: 'keyboard'; low: Midi; high: Midi; answers: readonly Midi[] })
  /** Q02·Q06: 손 번호 고르기. 강조하는 손가락은 emphasis 건반을 누르는 손가락이다. withKeys 가 거짓이면 손만 그린다 */
  | (Base & Choices & { kind: 'finger'; position: Position; emphasis: Midi; withKeys: boolean })
  /** Q05: 오선의 음 이름을 말로 답한다(공개하면 이름 칸에 이름이 나온다) */
  | (Base & { kind: 'staff'; notes: readonly Midi[] })
  /** 글 + 선택지. 그림이 없으면 선택지를 그림 자리에 크게 보여 준다 */
  | (Base & Choices & { kind: 'text'; picture: TextPicture | null })
  /** NQ01: 그림 없이 말로 답한다 */
  | (Base & { kind: 'oral' })
  /** 가리고 묻기: 건반 + 손, 묻는 음(midi)을 강조하고 계이름(names) 또는 손 번호(fingers)를 가린다 */
  | (Base & { kind: 'conceal'; target: 'names' | 'fingers'; midi: Midi; position: Position })
  /** 박 세기: 곡을 판으로 보여 주되 소리 흐름은 가린다. 2박 / 4박 중에 고른다 */
  | (Base & Choices & { kind: 'count'; piece: Piece });

export type CheckItemKind = CheckItem['kind'];

/** 자동 문제의 문장 (부록 E, 7.3) */
export const CONCEAL_PROMPT = {
  names: '이 건반의 계이름은 무엇일까요?',
  fingers: '이 음은 손 몇 번으로 누를까요?',
} as const;
export const COUNT_PROMPT = '몇 박 동안 소리가 났나요?';
/** 박 세기의 선택지: 3차시가 들려주는 두 박·네 박 */
export const COUNT_CHOICES = ['2박', '4박'] as const;

/** 이 손자리에서 손 번호(1~5)로 누르는 건반 */
export function midiOfFinger(position: Position, digit: number): Midi {
  const found = Object.entries(POSITIONS[position]).find(([, finger]) => finger === digit);
  if (!found) throw new Error(`${position}에 손 ${digit}이 없어요`);
  return Number(found[0]);
}

/** 곡에서 소리가 나는 박 수(쉼은 세지 않는다): 박 세기의 정답 */
export const soundBeatsOf = (piece: Piece): number =>
  piece.events.reduce((sum, event) => (event.kind === 'note' ? sum + event.durationTick : sum), 0) / PPQ;

function questionItem(question: Question): CheckItem {
  const { id, prompt, answer, explanation } = question;
  const base = { key: id, prompt, answer, explanation };
  const { choices, correct } = question;
  switch (question.type) {
    case 'keyboard': {
      const kb = question.keyboard;
      if (!kb) throw new Error(`${id}: 건반 정보가 없어요`);
      return { ...base, kind: 'keyboard', low: kb.low, high: kb.high, answers: kb.answers };
    }
    case 'finger': {
      const finger = question.finger;
      if (!finger || !choices || correct === undefined) throw new Error(`${id}: 손 번호 문항에 선택지나 손 정보가 없어요`);
      const emphasis = finger.target ?? midiOfFinger(finger.position, finger.digit);
      return { ...base, kind: 'finger', choices, correct, position: finger.position, emphasis, withKeys: finger.target !== undefined };
    }
    case 'staff': {
      if (!question.staff) throw new Error(`${id}: 오선 정보가 없어요`);
      return { ...base, kind: 'staff', notes: question.staff.notes };
    }
    case 'text': {
      if (!choices || correct === undefined) throw new Error(`${id}: 글 문항에 선택지가 없어요`);
      const visual = question.visual;
      const piece = visual ? pieces[visual.pieceId] : undefined;
      if (visual && !piece) throw new Error(`${id}: 없는 곡 ${visual.pieceId}`);
      const picture = visual && piece ? { kind: visual.kind, piece, hideNames: visual.hideNames } : null;
      return { ...base, kind: 'text', choices, correct, picture };
    }
    case 'oral':
      return { ...base, kind: 'oral' };
  }
}

function concealItems(ref: Extract<CheckRef, { kind: 'conceal' }>, lesson: Lesson, choice: PracticeChoice): CheckItem[] {
  // 두 음 연결 차시는 지금 쌍의 음과 손자리를 쓴다(쌍을 바꾸면 따라 바뀐다). 그 밖은 데이터에 적은 음과 차시의 손자리
  const pair = lesson.kind === 'pairs' ? pickPiece(lesson, choice, pieces) : null;
  const notes = pair ? learningNotes(lesson, pair) : ref.notes;
  const position = pair ? pair.initialPositionId : lesson.position;
  return notes.map((midi): CheckItem => {
    const finger = POSITIONS[position][midi];
    if (ref.target === 'fingers' && finger === undefined) throw new Error(`${lesson.id}: ${position}에서 ${midi}를 누르는 손가락이 없어요`);
    return {
      key: `conceal-${ref.target}-${midi}`,
      kind: 'conceal',
      target: ref.target,
      midi,
      position,
      prompt: CONCEAL_PROMPT[ref.target],
      answer: ref.target === 'names' ? staffSolfege(midi) : `손 ${finger}`,
      explanation: null,
    };
  });
}

function countItems(ref: Extract<CheckRef, { kind: 'count' }>): CheckItem[] {
  return ref.pieceIds.map((id): CheckItem => {
    const piece = pieces[id];
    if (!piece) throw new Error(`박 세기: 없는 곡 ${id}`);
    const beats = `${soundBeatsOf(piece)}박`;
    const correct = COUNT_CHOICES.indexOf(beats as (typeof COUNT_CHOICES)[number]);
    if (correct < 0) throw new Error(`박 세기: ${id}의 소리는 ${beats}라서 선택지에 없어요`);
    return { key: `count-${id}`, kind: 'count', piece, choices: COUNT_CHOICES, correct, prompt: COUNT_PROMPT, answer: beats, explanation: null };
  });
}

/** 이 차시의 확인 문제 목록(차례대로). `choice`는 차시별 선택 중 두 음 연결의 쌍만 쓴다 */
export function checkItems(lesson: Lesson, choice: PracticeChoice = {}): CheckItem[] {
  return lesson.checks.flatMap((ref): CheckItem[] => {
    switch (ref.kind) {
      case 'question': {
        const question = questions.find((q) => q.id === ref.id);
        if (!question) throw new Error(`${lesson.id}: 없는 문항 ${ref.id}`);
        return [questionItem(question)];
      }
      case 'conceal':
        return concealItems(ref, lesson, choice);
      case 'count':
        return countItems(ref);
    }
  });
}
