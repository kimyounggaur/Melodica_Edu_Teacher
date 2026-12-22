import { describe, expect, test } from 'vitest';
import {
  content, instructionOf, lessonById, questionById, validateContent,
  type Content, type Control, type LessonId, type LessonKind, type Question, type QuestionId, type UnitId,
} from '../../src/content';
import { PAIRS } from '../../src/content/practice';
import { MAX_INSTRUCTION_CHARS } from '../../src/content/validate';
import { PPQ, validatePiece, type Position } from '../../src/music/domain';
import { pairChoices, pieces as v1Pieces, quizzes as v1Quizzes, units as v1Units, type LessonContent } from '../fixtures/v1-content';

// 설계서 N2-1: 수업 내용 2.0.
//  1) 곡은 1.x 와 깊은 비교로 똑같다
//  2) 7.2·7.3·5.7 의 표를 데이터와 한 줄씩 맞춰 본다 (표는 이 파일에 따로 적었다. 데이터를 거울처럼 되풀이하지 않고 문서의 표를 옮긴 것)
//  3) 글자는 7.2 의 [바꿈]·[새] 문장 말고는 1.x 와 같다 — 달라진 문장 목록을 여기서 고정한다
//  4) 내용 검사(validateContent)가 통과하고, 깨진 내용은 실제로 잡는다

const C: Position = 'c-position';
const F: Position = 'f-position';
const lessonIds = content.lessons.map((l) => l.id);
const length = (text: string) => [...text].length;

describe('곡: 1.x 곡과 깊은 비교로 같다', () => {
  test('곡 이름이 1.x 와 같다 (1.x 11곡 + 음 쌍 7곡 = 18곡)', () => {
    expect(Object.keys(content.pieces).sort()).toEqual(Object.keys(v1Pieces).sort());
    expect(Object.keys(content.pieces)).toHaveLength(18);
  });

  test.each(Object.keys(v1Pieces))('%s: 음·길이·운지·손자리·붙임줄·건반 유지·cue 가 모두 같다', (id) => {
    expect(content.pieces[id]).toStrictEqual(v1Pieces[id]);
  });

  test('모든 곡이 1.x validatePiece 를 통과한다', () => {
    for (const piece of Object.values(content.pieces)) expect(validatePiece(piece), piece.id).toEqual([]);
  });

  test('1.x 원본이 옮겨 오다 상하지 않았는지: 까다로운 곡의 모양을 숫자로 다시 본다', () => {
    const tongue = content.pieces.tongue4;
    expect(tongue.events.map((e) => [e.midi, e.startTick / PPQ, e.durationTick / PPQ])).toEqual([[60, 0, 1], [60, 1, 1], [60, 2, 1], [60, 3, 1]]);
    expect(new Set(tongue.events.map((e) => e.keyHoldGroupId))).toEqual(new Set(['held-c4']));

    const tie = content.pieces['tie-demo'];
    expect(tie.events.map((e) => [e.kind, e.midi ?? null, e.durationTick / PPQ, e.tieGroupId ?? null])).toEqual([
      ['note', 67, 1, 'tied-g4'], ['note', 67, 1, 'tied-g4'], ['rest', null, 2, null],
    ]);

    const shift = content.pieces['shift-demo'];
    expect(shift.cues).toEqual([{ startTick: 1920, durationTick: 1920, from: C, to: F }]);
    expect(shift.events.map((e) => [e.kind, e.midi ?? null, e.finger ?? null, e.positionId ?? null])).toEqual([
      ['note', 60, 1, C], ['rest', null, null, null], ['note', 72, 5, F], ['rest', null, null, null],
    ]);

    const pair = content.pieces['pair-cd'];
    expect(pair.events.map((e) => [e.midi ?? null, e.durationTick / PPQ])).toEqual([[60, 1], [62, 1], [60, 1], [62, 1], [null, 4]]);
    expect(pair.totalTicks).toBe(8 * PPQ);
    expect(content.pieces['pair-bc'].initialPositionId).toBe(F);
    expect(content.pieces['pair-bc'].events[0].finger).toBe(4); // 파 자리에서 시는 손 4
  });

  test('음 쌍 7개: 앞 4쌍은 도 자리, 뒤 3쌍은 파 자리, 1.x 의 쌍 목록과 같다', () => {
    expect(PAIRS.map((p) => p.id)).toEqual(['pair-cd', 'pair-de', 'pair-ef', 'pair-fg', 'pair-ga', 'pair-ab', 'pair-bc']);
    expect(PAIRS.map((p) => p.position)).toEqual([C, C, C, C, F, F, F]);
    expect(PAIRS.map((p) => p.title)).toEqual(['도 ↔ 레', '레 ↔ 미', '미 ↔ 파', '파 ↔ 솔', '솔 ↔ 라', '라 ↔ 시', '시 ↔ 높은 도']);
  });
});

describe('단원·차시: 1.x 와 같은 것', () => {
  test('단원 6개: 이름·설명·차시 구성이 1.x 와 같다 (1.x 의 icon 은 2.0 형식에 없다)', () => {
    expect(content.units.map((u) => [u.id, u.title, u.description, u.lessons])).toEqual(
      v1Units.map((u) => [u.id, u.title, u.description, u.lessons.map((l) => l.id)]),
    );
  });

  const v1Lessons = v1Units.flatMap((u) => u.lessons);

  test.each(lessonIds)('%s: 제목·목표·음·손자리·쉽게 시작하기·한 걸음 더·교재 쪽수가 1.x 와 같다', (id) => {
    const v1 = v1Lessons.find((l) => l.id === id) as LessonContent;
    const lesson = lessonById(id);
    expect(lesson.title).toBe(v1.title);
    expect(lesson.objective).toBe(v1.objective);
    expect(lesson.position).toBe(v1.position);
    expect(lesson.notes).toEqual(v1.notes);
    expect(lesson.teacher).toEqual({ easy: v1.easy, extension: v1.extension });
    expect(lesson.sourcePages).toEqual(v1.sourcePages);
    expect(lesson.kind).toBe(v1.kind === 'quiz' ? 'review' : v1.kind); // 1.x 의 quiz 는 2.0 의 review
  });

  test('1.x 가 정해 둔 차시별 연습 목록과 순서가 같다 (App.tsx 73행 pieceOptions)', () => {
    const v1Options: Partial<Record<LessonId, string[]>> = {
      L03: ['long2', 'long4'],
      L04: ['tongue4', 'rest4', 'long4', 'tie-demo'],
      L09: ['shift-demo'],
      L10: ['wb-exercise-steps-01', 'rhythm-a', 'rhythm-b', 'rhythm-c'],
      L11: ['wb-exercise-high-02', 'tie-demo'],
      L08: pairChoices.map((p) => p.id), // 1.x 의 pairChoices 순서
    };
    for (const [id, expected] of Object.entries(v1Options) as Array<[LessonId, string[]]>) {
      expect(lessonById(id).practice.map((p) => p.pieceId), id).toEqual(expected);
    }
  });
});

describe('수행 지시: 7.2 의 [바꿈]·[새] 문장 말고는 1.x 와 같다', () => {
  // 1.x App.tsx 74행의 조건문을 그대로 옮긴 것: 학생이 실제로 보던 지시. 곡 조건 문장 3개는 7.2 가 "원문"으로 적은 것과 같다.
  const v1Shown = (lesson: LessonContent, pieceId?: string): string =>
    pieceId === 'wb-exercise-high-02' ? '파에 엄지를 준비하세요. 마지막 라 다음은 파이며, 사이의 솔은 누르지 않아요.'
      : pieceId?.startsWith('rhythm-') ? '한 칸은 한 박이에요. 계속은 앞의 음을 이어가고, 쉼에서도 박은 흘러요.'
        : pieceId === 'tie-demo' ? '같은 높이의 붙임줄에서는 소리를 다시 시작하지 않고 길이를 이어요.'
          : lesson.instruction;

  // 7.2 표의 문장 (줄바꿈 없이 그대로)
  const STEPS = '마지막 레의 한 박이 끝나면 멈춰요.';
  const RHYTHM = "한 칸은 한 박. '계속'은 앞 음을 잇고, 쉼에도 박은 흘러요.";
  const WALK = '파에 엄지를 준비해요. 마지막 라 다음은 파, 솔은 건너뛰어요.';
  const TIE = '같은 높이의 붙임줄은 소리를 다시 시작하지 않고 이어요.';
  const PAIR = '앞 음을 떼며 다음 음을 눌러요. 두 음이 겹치지 않게 들어요.';

  /** 1.x 와 달라진 문장 전부 (차시/곡 → 2.0 문장). 20건: [새] 2(4차시) · [바꿈] 17 · 설계서에 지시가 없어 10차시 문장을 쓴 12차시 '작은 계단' 1 */
  const CHANGED: Record<string, string> = {
    'L04/rest4': '소리 둘, 쉼 둘. 쉬는 박에도 마음속으로 박을 세요.', // [새]
    'L04/long4': '한 음을 네 박 동안 고르게 불고 멈춰요.', // [새]
    'L04/tie-demo': TIE,
    ...Object.fromEntries(PAIRS.map((p) => [`L08/${p.id}`, PAIR])),
    'L10/wb-exercise-steps-01': STEPS,
    'L10/rhythm-a': RHYTHM, 'L10/rhythm-b': RHYTHM, 'L10/rhythm-c': RHYTHM,
    'L11/wb-exercise-high-02': WALK,
    'L11/tie-demo': TIE,
    'L12/wb-exercise-steps-01': STEPS, 'L12/wb-exercise-high-02': WALK, 'L12/rhythm-a': RHYTHM, 'L12/tie-demo': TIE,
  };

  const v1Lessons = v1Units.flatMap((u) => u.lessons);

  test('차시의 수행 지시: 8·10·11차시만 1.x 와 다르고 나머지 아홉 차시는 같다', () => {
    const changed = lessonIds.filter((id) => lessonById(id).instruction !== (v1Lessons.find((l) => l.id === id) as LessonContent).instruction);
    expect(changed).toEqual(['L08', 'L10', 'L11']);
    expect(lessonById('L08').instruction).toBe(PAIR);
    expect(lessonById('L10').instruction).toBe(STEPS);
    expect(lessonById('L11').instruction).toBe(WALK);
  });

  test('연습마다 학생에게 보이는 지시: 아래 CHANGED 목록의 것만 1.x 와 다르다', () => {
    let checked = 0;
    for (const lesson of content.lessons) {
      const v1 = v1Lessons.find((l) => l.id === lesson.id) as LessonContent;
      for (const item of lesson.practice) {
        const key = `${lesson.id}/${item.pieceId}`;
        expect(instructionOf(lesson, item), key).toBe(CHANGED[key] ?? v1Shown(v1, item.pieceId));
        checked += 1;
      }
    }
    expect(checked).toBe(2 + 4 + 7 + 1 + 4 + 2 + 4); // 3·4·8·9·10·11·12차시의 연습 24개
  });

  test('CHANGED 의 항목은 모두 실제로 1.x 와 다르다 (아무것도 안 바꾸는 줄이 목록에 끼지 않는다)', () => {
    for (const [key, text] of Object.entries(CHANGED)) {
      const [lessonId, pieceId] = key.split('/') as [LessonId, string];
      expect(text, key).not.toBe(v1Shown(v1Lessons.find((l) => l.id === lessonId) as LessonContent, pieceId));
    }
    expect(Object.keys(CHANGED)).toHaveLength(20);
  });

  test('연습에 따로 적은 지시는 같은 문장을 되풀이하지 않는다 (차시 지시와 같으면 적지 않는다)', () => {
    for (const lesson of content.lessons) {
      for (const item of lesson.practice) expect(item.instruction, `${lesson.id}/${item.pieceId}`).not.toBe(lesson.instruction);
    }
  });

  test('수행 지시는 40자 이하 (1차 점검)', () => {
    expect(MAX_INSTRUCTION_CHARS).toBe(40);
    for (const lesson of content.lessons) {
      expect(length(lesson.instruction), `${lesson.id} 차시`).toBeLessThanOrEqual(40);
      for (const item of lesson.practice) {
        expect(length(instructionOf(lesson, item)), `${lesson.id}/${item.pieceId}`).toBeLessThanOrEqual(40);
      }
    }
  });
});

describe('7.2 표 · 5.7 표 · 7.3 표: 차시마다', () => {
  interface Row {
    unit: UnitId; kind: LessonKind; position: Position; notes: number[];
    practice: Array<[string, string]>; controls: Control[]; hand: boolean; groups: boolean; checks: string[];
  }
  // 문항 배정 표기: 'Q01' 문항 · 'count:곡,곡' 박 세기 · 'conceal:names|fingers:음,음' 가리고 묻기
  const ALL: QuestionId[] = ['Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q06', 'Q07', 'Q08', 'NQ01', 'NQ02', 'NQ03', 'NQ04'];
  const TABLE: Record<LessonId, Row> = {
    L01: { unit: 'U1', kind: 'explore', position: C, notes: [60, 72], practice: [], controls: ['octave'], hand: false, groups: true, checks: ['Q01', 'Q04'] },
    L02: { unit: 'U1', kind: 'explore', position: C, notes: [60, 62, 64, 65, 67], practice: [], controls: ['handAlone'], hand: true, groups: false, checks: ['Q02'] },
    L03: { unit: 'U2', kind: 'breath', position: C, notes: [60], practice: [['long2', '두 박'], ['long4', '네 박']], controls: [], hand: false, groups: false, checks: ['count:long2,long4'] },
    L04: { unit: 'U2', kind: 'breath', position: C, notes: [60], practice: [['tongue4', '네 번 텅잉'], ['rest4', '소리 둘 쉼 둘'], ['long4', '네 박'], ['tie-demo', '붙임줄']], controls: [], hand: false, groups: false, checks: ['Q07', 'NQ04'] },
    L05: { unit: 'U3', kind: 'explore', position: C, notes: [60, 62, 64], practice: [], controls: ['octave'], hand: true, groups: false, checks: ['conceal:names:60,62,64', 'conceal:fingers:60,62,64'] },
    L06: { unit: 'U3', kind: 'explore', position: C, notes: [60, 62, 64, 65, 67], practice: [], controls: ['octave'], hand: true, groups: false, checks: ['conceal:names:65,67', 'conceal:fingers:65,67'] },
    L07: { unit: 'U3', kind: 'explore', position: F, notes: [65, 67, 69, 71, 72], practice: [], controls: ['position', 'octave'], hand: true, groups: false, checks: ['Q05', 'Q06', 'NQ01', 'Q03'] },
    L08: {
      unit: 'U4', kind: 'pairs', position: C, notes: [60, 62],
      practice: [['pair-cd', '도 ↔ 레'], ['pair-de', '레 ↔ 미'], ['pair-ef', '미 ↔ 파'], ['pair-fg', '파 ↔ 솔'], ['pair-ga', '솔 ↔ 라'], ['pair-ab', '라 ↔ 시'], ['pair-bc', '시 ↔ 높은 도']],
      controls: ['pair'], hand: true, groups: false, checks: ['conceal:names:60,62'],
    },
    L09: { unit: 'U4', kind: 'shift', position: C, notes: [60, 72], practice: [['shift-demo', '쉬는 동안 손자리 이동']], controls: ['steps'], hand: true, groups: false, checks: ['Q08'] },
    L10: { unit: 'U5', kind: 'piece', position: C, notes: [60, 62, 64, 65, 67], practice: [['wb-exercise-steps-01', '연습곡'], ['rhythm-a', '리듬 A'], ['rhythm-b', '리듬 B'], ['rhythm-c', '리듬 C']], controls: ['range'], hand: true, groups: false, checks: ['NQ02'] },
    L11: { unit: 'U5', kind: 'piece', position: F, notes: [65, 67, 69, 71, 72], practice: [['wb-exercise-high-02', '높은 자리 산책'], ['tie-demo', '붙임줄']], controls: ['range'], hand: true, groups: false, checks: ['NQ03'] },
    L12: { unit: 'U6', kind: 'review', position: C, notes: [60, 64, 67, 72], practice: [['wb-exercise-steps-01', '작은 계단'], ['wb-exercise-high-02', '높은 자리'], ['rhythm-a', '리듬 A'], ['tie-demo', '붙임줄']], controls: ['range'], hand: true, groups: false, checks: ALL },
  };

  const checkName = (c: Content['lessons'][number]['checks'][number]): string =>
    c.kind === 'question' ? c.id : c.kind === 'count' ? `count:${c.pieceIds.join(',')}` : `conceal:${c.target}:${c.notes.join(',')}`;

  test.each(lessonIds)('%s', (id) => {
    const row = TABLE[id];
    const lesson = lessonById(id);
    expect(lesson.unitId).toBe(row.unit);
    expect(lesson.number).toBe(Number(id.slice(1)));
    expect(lesson.kind).toBe(row.kind);
    expect(lesson.position).toBe(row.position);
    expect(lesson.notes).toEqual(row.notes);
    expect(lesson.practice.map((p) => [p.pieceId, p.label])).toEqual(row.practice);
    expect(lesson.controls).toEqual(row.controls);
    // hand3d: 3D 손·건반은 6차시(L06)에만 켠다. 나머지 차시는 이 칸이 없어야 한다.
    const expected = { hand: row.hand, groups: row.groups, nameBand: 'auto', ...(id === 'L06' ? { hand3d: true } : {}) };
    expect(lesson.display).toEqual(expected);
    expect(lesson.checks.map(checkName)).toEqual(row.checks);
  });

  test('차시는 1~12 가 차례로, 짧은 제목은 제목보다 짧다', () => {
    expect(content.lessons.map((l) => l.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const lesson of content.lessons) expect(length(lesson.shortTitle), lesson.id).toBeLessThan(length(lesson.title));
  });

  test('12문항이 모두 어딘가에 배정되고, 모든 차시에 확인이 하나 이상 있다', () => {
    const assigned = new Set(content.lessons.flatMap((l) => l.checks.flatMap((c) => (c.kind === 'question' ? [c.id] : []))));
    expect([...assigned].sort()).toEqual([...ALL].sort());
    for (const lesson of content.lessons) expect(lesson.checks.length, lesson.id).toBeGreaterThanOrEqual(1);
  });

  test('12차시는 12문항 전부를 Q01~Q08, NQ01~NQ04 순서로 담는다', () => {
    expect(lessonById('L12').checks.map(checkName)).toEqual(ALL);
  });

  test('조작은 차시 유형과 맞는다: range 는 연습곡·복습, pair 는 두 음 연결, steps 는 손자리 이동', () => {
    for (const lesson of content.lessons) {
      expect(lesson.controls.includes('range'), `${lesson.id} range`).toBe(lesson.kind === 'piece' || lesson.kind === 'review');
      expect(lesson.controls.includes('pair'), `${lesson.id} pair`).toBe(lesson.kind === 'pairs');
      expect(lesson.controls.includes('steps'), `${lesson.id} steps`).toBe(lesson.kind === 'shift');
    }
  });

  test('음 익히기는 연습 목록이 비어 있고, 나머지는 연습이 있다', () => {
    for (const lesson of content.lessons) expect(lesson.practice.length === 0, lesson.id).toBe(lesson.kind === 'explore');
  });

  test('곡은 모두 어느 차시의 연습에든 쓰인다', () => {
    const used = new Set(content.lessons.flatMap((l) => l.practice.map((p) => p.pieceId)));
    expect(Object.keys(content.pieces).filter((id) => !used.has(id))).toEqual([]);
  });
});

describe('확인 문항 12개: 1.x 문장 그대로, 정답 구조는 7.3 표', () => {
  const HANDS = ['손 1', '손 2', '손 3', '손 4', '손 5'];
  const YN = ['네', '아니요'];
  /** 7.3 '정답 구조' 표 */
  const SHAPE: Record<QuestionId, Partial<Question>> = {
    Q01: { type: 'keyboard', keyboard: { low: 60, high: 84, answers: [60, 72, 84] } },
    Q02: { type: 'finger', choices: HANDS, correct: 2, finger: { position: C, digit: 3 } },
    Q03: { type: 'text', choices: ['손 6', '파', '솔', '라'], correct: 3 },
    Q04: { type: 'text', choices: YN, correct: 1 },
    Q05: { type: 'staff', staff: { notes: [60, 64, 67, 72] } },
    Q06: { type: 'finger', choices: HANDS, correct: 4, finger: { position: F, target: 72, digit: 5 } },
    Q07: { type: 'text', choices: YN, correct: 1, visual: { kind: 'board', pieceId: 'tongue4', hideNames: false } },
    Q08: { type: 'text', choices: YN, correct: 1 },
    NQ01: { type: 'oral' },
    NQ02: { type: 'text', choices: YN, correct: 1, visual: { kind: 'staff', pieceId: 'rhythm-c', hideNames: true } },
    NQ03: { type: 'text', choices: ['도', '미', '파', '솔'], correct: 2, visual: { kind: 'staff', pieceId: 'wb-exercise-high-02', hideNames: true } },
    NQ04: { type: 'text', choices: YN, correct: 1, visual: { kind: 'board', pieceId: 'rest4', hideNames: false } },
  };

  test('문항 12개, 번호는 Q01~Q08, NQ01~NQ04 순서', () => {
    expect(content.questions.map((q) => q.id)).toEqual(['Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q06', 'Q07', 'Q08', 'NQ01', 'NQ02', 'NQ03', 'NQ04']);
  });

  test.each(v1Quizzes.map((q) => q.id))('%s: 문제·정답·설명·선택지가 1.x 와 글자 하나까지 같다', (id) => {
    const v1 = v1Quizzes.find((q) => q.id === id)!;
    const q = questionById(id as QuestionId);
    expect(q.prompt).toBe(v1.prompt);
    expect(q.answer).toBe(v1.answer);
    expect(q.explanation).toBe(v1.explanation);
    expect(q.choices).toEqual(v1.choices);
    expect(q.correct).toBe(v1.correctChoice);
  });

  test.each(Object.keys(SHAPE))('%s: 7.3 의 정답 구조', (id) => {
    const q = questionById(id as QuestionId);
    const shape = SHAPE[id as QuestionId];
    expect(q.type).toBe(shape.type);
    for (const key of ['choices', 'correct', 'keyboard', 'staff', 'finger', 'visual'] as const) expect(q[key], key).toEqual(shape[key]);
  });

  test('정답 글은 정답 선택지와 같고, 손 번호 문항의 정답 번호는 손 번호와 맞는다', () => {
    for (const q of content.questions) {
      if (q.choices && q.correct !== undefined) expect(q.choices[q.correct], q.id).toBe(q.answer);
      if (q.type === 'finger') expect(q.finger!.digit, q.id).toBe(q.correct! + 1);
    }
  });
});

describe('내용 검사 (validateContent)', () => {
  test('2.0 수업 내용은 통과한다', () => {
    expect(validateContent(content)).toEqual([]);
  });

  /** 내용을 복사해 고친 뒤 검사가 오류를 내는지 본다 */
  const broken = (change: (c: Content) => void): string[] => {
    const copy = structuredClone(content);
    change(copy);
    return validateContent(copy);
  };
  const mentions = (errors: string[], ...words: string[]) => errors.some((e) => words.every((w) => e.includes(w)));

  test('곡이 1.x 검사에 걸리면 잡는다', () => {
    expect(mentions(broken((c) => { c.pieces.long2.totalTicks += 1; }), '곡 long2')).toBe(true);
    expect(mentions(broken((c) => { c.pieces['rhythm-a'].events[0].finger = 3; }), '곡 rhythm-a', '손번호')).toBe(true);
    expect(mentions(broken((c) => { c.pieces.long2.id = 'x'; }), '곡 long2', 'id')).toBe(true);
  });

  test('확인이 없는 차시, 배정되지 않은 문항, 없는 문항·곡을 잡는다', () => {
    expect(mentions(broken((c) => { c.lessons[0].checks = []; }), 'L01', '확인이 하나도 없어요')).toBe(true);
    expect(mentions(broken((c) => {
      for (const l of c.lessons) l.checks = l.checks.filter((x) => !(x.kind === 'question' && x.id === 'Q01')); // 12차시도 Q01 을 담고 있어서 모든 차시에서 뺀다
    }), 'Q01', '배정되지 않았어요')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[1].checks = [{ kind: 'question', id: 'Q99' as QuestionId }]; }), 'L02', '없는 문항')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[2].checks = [{ kind: 'count', pieceIds: ['nope'] }]; }), 'L03', '없는 곡 nope')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[4].checks = [{ kind: 'conceal', target: 'names', notes: [] }]; }), 'L05', '음이 없어요')).toBe(true);
  });

  test('복습이 12문항을 다 담지 않거나 순서가 다르면 잡는다', () => {
    expect(mentions(broken((c) => { c.lessons[11].checks.pop(); }), 'L12', '복습은 12문항 전부')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[11].checks.reverse(); }), 'L12', '복습은 12문항 전부')).toBe(true);
  });

  test('연습: 없는 곡, 같은 곡 두 번, 음 익히기에 연습이 있음, 연습이 비어 있음을 잡는다', () => {
    expect(mentions(broken((c) => { c.lessons[2].practice[0].pieceId = 'nope'; }), 'L03', '없는 곡 nope')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[2].practice[1].pieceId = 'long2'; }), 'L03', '두 번')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[0].practice = [{ pieceId: 'long2', label: '두 박' }]; }), 'L01', '비워야')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[9].practice = []; }), 'L10', '연습이 하나도 없어요')).toBe(true);
  });

  test('조작이 차시 유형과 안 맞으면 잡는다 (range 는 연습곡·복습만)', () => {
    expect(mentions(broken((c) => { c.lessons[2].controls = ['range']; }), 'L03', '맞지 않는 조작 range')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[0].controls = ['pair']; }), 'L01', '맞지 않는 조작 pair')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[9].controls = []; }), 'L10', '필요한 조작 range')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[7].controls = []; }), 'L08', '필요한 조작 pair')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[8].controls = []; }), 'L09', '필요한 조작 steps')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[0].controls = ['octave', 'octave']; }), 'L01', '두 번')).toBe(true);
  });

  test('수행 지시가 40자를 넘으면 잡는다 (차시 것도, 연습별 것도)', () => {
    const long = '가'.repeat(41);
    expect(mentions(broken((c) => { c.lessons[0].instruction = long; }), 'L01', '40자를 넘어요', '41자')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[3].practice[1].instruction = long; }), 'L04', 'rest4', '40자를 넘어요')).toBe(true);
    expect(broken((c) => { c.lessons[0].instruction = '가'.repeat(40); })).toEqual([]);
  });

  test('단원과 차시가 어긋나면 잡는다', () => {
    expect(mentions(broken((c) => { c.units[0].lessons = ['L01']; }), '단원의 차시 목록')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[1].unitId = 'U2'; }), 'L02', '단원 U2의 차시 목록에 없어요')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[1].number = 3; }), 'L02', '차시 번호')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[1].id = 'L01'; }), '차시 이름이 겹쳐요')).toBe(true);
  });

  test('글이 비었거나 짧은 제목이 제목만큼 길면 잡는다', () => {
    expect(mentions(broken((c) => { c.lessons[0].title = ' '; }), 'L01', '제목이 비었어요')).toBe(true);
    expect(mentions(broken((c) => { c.lessons[0].shortTitle = c.lessons[0].title; }), 'L01', '짧은 제목')).toBe(true);
  });

  test('문항: 정답 번호와 정답 글이 안 맞거나, 필요한 정보가 없거나, 손 번호가 틀리면 잡는다', () => {
    const q = (c: Content, id: QuestionId) => c.questions.find((x) => x.id === id)!;
    expect(mentions(broken((c) => { q(c, 'Q02').correct = 3; }), 'Q02', '손 3', '손 4')).toBe(true);
    expect(mentions(broken((c) => { q(c, 'Q04').correct = 5; }), 'Q04', '정답 번호가 선택지 밖')).toBe(true);
    expect(mentions(broken((c) => { q(c, 'Q05').staff = undefined; }), 'Q05', '오선 문항에 음이 없어요')).toBe(true);
    expect(mentions(broken((c) => { q(c, 'Q01').keyboard = undefined; }), 'Q01', 'keyboard 정보가 없어요')).toBe(true);
    expect(mentions(broken((c) => { q(c, 'Q01').keyboard!.answers.push(90); }), 'Q01', '범위 밖')).toBe(true);
    expect(mentions(broken((c) => { q(c, 'Q06').finger = undefined; }), 'Q06', 'finger 정보가 없어요')).toBe(true);
    expect(mentions(broken((c) => { q(c, 'Q06').finger!.target = 71; }), 'Q06', 'f-position', '71')).toBe(true);
    expect(mentions(broken((c) => { q(c, 'NQ01').choices = ['가', '나']; }), 'NQ01', '말로 답하는 문항에 선택지')).toBe(true);
    expect(mentions(broken((c) => { q(c, 'NQ03').visual!.pieceId = 'nope'; }), 'NQ03', '없는 곡 nope')).toBe(true);
    expect(mentions(broken((c) => { q(c, 'Q03').choices = ['라', '라', '솔', '파']; }), 'Q03', '두 번')).toBe(true);
  });
});

describe('찾기 도우미', () => {
  test('lessonById·questionById 는 없는 이름이면 알려 주며 멈춘다', () => {
    expect(lessonById('L07').title).toBe('파 자리에서 라·시·높은 도');
    expect(questionById('NQ03').answer).toBe('파');
    expect(() => lessonById('L13' as LessonId)).toThrow('없는 차시: L13');
    expect(() => questionById('Q99' as QuestionId)).toThrow('없는 문항: Q99');
  });

  test('instructionOf: 연습에 지시가 있으면 그것, 없으면 차시의 것, 연습을 안 주면 차시의 것', () => {
    const l4 = lessonById('L04');
    expect(instructionOf(l4, l4.practice[0])).toBe(l4.instruction); // tongue4 는 차시 지시와 같다
    expect(instructionOf(l4, l4.practice[1])).toBe('소리 둘, 쉼 둘. 쉬는 박에도 마음속으로 박을 세요.');
    expect(instructionOf(l4)).toBe(l4.instruction);
  });

  test('내용 버전은 2.0.0', () => {
    expect(content.version).toBe('2.0.0');
  });
});
