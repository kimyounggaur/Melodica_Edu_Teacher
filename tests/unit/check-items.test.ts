// 확인 화면의 문제 목록 (설계서 5.8·7.3·부록 E, N6-1). 기대값은 설계서의 표(7.3 배정표, 부록 E 문항 전문·정답 구조)에서 손으로 옮겨 적었다 — 코드에서 뽑지 않았다.
import { describe, expect, test } from 'vitest';
import { checkItemCount, content, lessonById, type LessonId } from '../../src/content';
import { COUNT_CHOICES, COUNT_PROMPT, CONCEAL_PROMPT, checkItems, midiOfFinger, soundBeatsOf, type CheckItem } from '../../src/content/checkItems';
import { pieces } from '../../src/content/practice';

const items = (id: LessonId, pairId?: string): CheckItem[] => checkItems(lessonById(id), { pairId });
const keysOf = (id: LessonId, pairId?: string): string[] => items(id, pairId).map((item) => item.key);
const kindsOf = (id: LessonId): string[] => items(id).map((item) => item.kind);

describe('차시마다 문제 수와 차례 (7.3 배정표)', () => {
  test.each(content.lessons.map((lesson) => lesson.id))('%s: 목록의 길이가 act-check 의 "문제 n개"와 같다', (id) => {
    expect(items(id)).toHaveLength(checkItemCount(lessonById(id)));
  });

  test.each([
    ['L01', ['Q01', 'Q04']],
    ['L02', ['Q02']],
    ['L03', ['count-long2', 'count-long4']],
    ['L04', ['Q07', 'NQ04']],
    ['L05', ['conceal-names-60', 'conceal-names-62', 'conceal-names-64', 'conceal-fingers-60', 'conceal-fingers-62', 'conceal-fingers-64']],
    ['L06', ['conceal-names-65', 'conceal-names-67', 'conceal-fingers-65', 'conceal-fingers-67']],
    ['L07', ['Q05', 'Q06', 'NQ01', 'Q03']],
    ['L08', ['conceal-names-60', 'conceal-names-62']],
    ['L09', ['Q08']],
    ['L10', ['NQ02']],
    ['L11', ['NQ03']],
    ['L12', ['Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q06', 'Q07', 'Q08', 'NQ01', 'NQ02', 'NQ03', 'NQ04']],
  ] as const)('%s 의 문제 차례', (id, keys) => {
    expect(keysOf(id)).toEqual([...keys]);
  });

  test.each(content.lessons.map((lesson) => lesson.id))('%s: 한 차시 안에서 문제 이름이 겹치지 않는다', (id) => {
    const keys = keysOf(id);
    expect(new Set(keys).size).toBe(keys.length);
  });

  test('차시마다 그림 종류의 차례 (7.3 그림 열)', () => {
    expect(kindsOf('L01')).toEqual(['keyboard', 'text']); // 건반 15개 / 없음
    expect(kindsOf('L02')).toEqual(['finger']); // 손
    expect(kindsOf('L03')).toEqual(['count', 'count']); // 숨·박 판, 박 수 가림
    expect(kindsOf('L04')).toEqual(['text', 'text']); // 숨·박 판 두 개
    expect(kindsOf('L07')).toEqual(['staff', 'finger', 'oral', 'text']); // 오선 / 건반 + 손 / 없음 / 없음
    expect(kindsOf('L09')).toEqual(['text']);
    expect(kindsOf('L12')).toEqual(['keyboard', 'finger', 'text', 'text', 'staff', 'finger', 'text', 'text', 'oral', 'text', 'text', 'text']);
  });
});

describe('문항 정답 구조 (7.3 표 · 부록 E)', () => {
  const byId = (id: string): CheckItem => {
    const found = items('L12').find((item) => item.key === id);
    if (!found) throw new Error(`없는 문항 ${id}`);
    return found;
  };

  test('Q01: 건반 15개(C4~C6), 정답은 1·8·15번째 흰건반 = 60·72·84', () => {
    expect(byId('Q01')).toMatchObject({
      kind: 'keyboard', low: 60, high: 84, answers: [60, 72, 84],
      prompt: '그림에서 도를 모두 찾아보세요.', answer: '왼쪽부터 1·8·15번째 흰건반',
      explanation: '완전한 검은건반 두 개 묶음의 바로 왼쪽이 도예요. 같은 이름이 다른 높이에서 반복돼요.',
    });
  });

  test('Q02: 손 1~5 중 손 3(correct 2), 중지(가운데 손가락)를 가리킨다. 건반은 그리지 않고 손만 보여 준다', () => {
    expect(byId('Q02')).toMatchObject({
      kind: 'finger', choices: ['손 1', '손 2', '손 3', '손 4', '손 5'], correct: 2, position: 'c-position',
      emphasis: 64, withKeys: false, // c-position 에서 손 3 은 미(64)
      prompt: '오른손 중지는 손 몇 번일까요?', answer: '손 3',
    });
  });

  test('Q06: 파 자리에서 높은 도(72)는 손 5(correct 4). 건반 + 손으로 보여 준다', () => {
    expect(byId('Q06')).toMatchObject({
      kind: 'finger', choices: ['손 1', '손 2', '손 3', '손 4', '손 5'], correct: 4, position: 'f-position',
      emphasis: 72, withKeys: true,
      prompt: '파에 엄지를 놓은 파 자리에서 높은 도는 손 몇 번일까요?', answer: '손 5',
    });
  });

  test('Q03·Q04·Q07·Q08·NQ02·NQ03·NQ04: 글 문제의 선택지와 정답 번호', () => {
    const yesNo = ['네', '아니요'];
    expect(byId('Q03')).toMatchObject({ kind: 'text', choices: ['손 6', '파', '솔', '라'], correct: 3, answer: '라' });
    expect(byId('Q04')).toMatchObject({ kind: 'text', choices: yesNo, correct: 1, answer: '아니요' });
    expect(byId('Q07')).toMatchObject({ kind: 'text', choices: yesNo, correct: 1, answer: '아니요' });
    expect(byId('Q08')).toMatchObject({ kind: 'text', choices: yesNo, correct: 1, answer: '아니요' });
    expect(byId('NQ02')).toMatchObject({ kind: 'text', choices: yesNo, correct: 1, answer: '아니요' });
    expect(byId('NQ03')).toMatchObject({ kind: 'text', choices: ['도', '미', '파', '솔'], correct: 2, answer: '파' });
    expect(byId('NQ04')).toMatchObject({ kind: 'text', choices: yesNo, correct: 1, answer: '아니요' });
  });

  test('글 문제의 그림: 7.3 의 그림 열 (곡과 이름 칸 가림)', () => {
    const picture = (id: string) => {
      const item = byId(id);
      if (item.kind !== 'text') throw new Error(`${id} 는 글 문제가 아니에요`);
      return item.picture && { kind: item.picture.kind, pieceId: item.picture.piece.id, hideNames: item.picture.hideNames };
    };
    expect(picture('Q03')).toBeNull(); // 없음
    expect(picture('Q04')).toBeNull();
    expect(picture('Q08')).toBeNull();
    expect(picture('Q07')).toEqual({ kind: 'board', pieceId: 'tongue4', hideNames: false });
    expect(picture('NQ04')).toEqual({ kind: 'board', pieceId: 'rest4', hideNames: false });
    expect(picture('NQ02')).toEqual({ kind: 'staff', pieceId: 'rhythm-c', hideNames: true });
    expect(picture('NQ03')).toEqual({ kind: 'staff', pieceId: 'wb-exercise-high-02', hideNames: true });
  });

  test('Q05: 오선 음 이름은 말로 답한다 (도 · 미 · 솔 · 높은 도)', () => {
    expect(byId('Q05')).toMatchObject({ kind: 'staff', notes: [60, 64, 67, 72], answer: '도 · 미 · 솔 · 높은 도' });
  });

  test('NQ01: 그림 없이 말로 답한다', () => {
    expect(byId('NQ01')).toMatchObject({ kind: 'oral', answer: '도 자리 손 4 · 파 자리 손 1' });
  });

  test('12문항 모두 정답 글과 설명이 있다', () => {
    for (const item of items('L12')) {
      expect(item.answer, item.key).not.toBe('');
      expect(item.explanation, item.key).toBeTruthy();
    }
  });

  test('선택형 문제의 정답 번호는 선택지 안에 있고, 선택지 글자는 정답 글과 맞는다', () => {
    for (const item of items('L12')) {
      if (item.kind !== 'text' && item.kind !== 'finger') continue;
      expect(item.correct, item.key).toBeGreaterThanOrEqual(0);
      expect(item.correct, item.key).toBeLessThan(item.choices.length);
      expect(item.choices[item.correct], item.key).toBe(item.answer);
    }
  });
});

describe('손 번호 → 건반 (손자리)', () => {
  test.each([
    ['c-position', 1, 60], ['c-position', 2, 62], ['c-position', 3, 64], ['c-position', 4, 65], ['c-position', 5, 67],
    ['f-position', 1, 65], ['f-position', 2, 67], ['f-position', 3, 69], ['f-position', 4, 71], ['f-position', 5, 72],
  ] as const)('%s 의 손 %i 은 MIDI %i', (position, digit, midi) => {
    expect(midiOfFinger(position, digit)).toBe(midi);
  });

  test('없는 손 번호는 알려 준다', () => {
    expect(() => midiOfFinger('c-position', 6)).toThrow('손 6');
  });
});

describe('가리고 묻기 (5·6·8차시, 7.3)', () => {
  test('문장은 부록 E 의 자동 문제와 같다', () => {
    expect(CONCEAL_PROMPT).toEqual({ names: '이 건반의 계이름은 무엇일까요?', fingers: '이 음은 손 몇 번으로 누를까요?' });
  });

  test('5차시: 도·레·미 계이름 3개 + 손 번호 3개, 정답은 계이름과 손 번호', () => {
    const list = items('L05');
    expect(list.map((item) => item.kind === 'conceal' && [item.target, item.midi, item.answer])).toEqual([
      ['names', 60, '도'], ['names', 62, '레'], ['names', 64, '미'],
      ['fingers', 60, '손 1'], ['fingers', 62, '손 2'], ['fingers', 64, '손 3'],
    ]);
    expect(list.every((item) => item.kind === 'conceal' && item.position === 'c-position')).toBe(true);
    expect(list.slice(0, 3).every((item) => item.prompt === CONCEAL_PROMPT.names)).toBe(true);
    expect(list.slice(3).every((item) => item.prompt === CONCEAL_PROMPT.fingers)).toBe(true);
  });

  test('6차시: 파·솔 계이름 2개 + 손 번호 2개', () => {
    expect(items('L06').map((item) => item.kind === 'conceal' && [item.target, item.midi, item.answer])).toEqual([
      ['names', 65, '파'], ['names', 67, '솔'], ['fingers', 65, '손 4'], ['fingers', 67, '손 5'],
    ]);
  });

  test('자동 문제에는 설명이 없다 (공개하면 가린 이름·번호만 보인다)', () => {
    for (const item of [...items('L05'), ...items('L06'), ...items('L08')]) expect(item.explanation, item.key).toBeNull();
  });

  test('8차시: 지금 고른 음 쌍의 계이름 2개 — 쌍을 바꾸면 따라 바뀐다', () => {
    expect(items('L08').map((item) => item.kind === 'conceal' && [item.midi, item.answer, item.position])).toEqual([
      [60, '도', 'c-position'], [62, '레', 'c-position'], // 처음 쌍은 도 ↔ 레
    ]);
    expect(items('L08', 'pair-ef').map((item) => item.kind === 'conceal' && [item.midi, item.answer])).toEqual([[64, '미'], [65, '파']]);
    // 높은 쪽 쌍은 파 자리에서 친다
    expect(items('L08', 'pair-ga').map((item) => item.kind === 'conceal' && [item.midi, item.answer, item.position])).toEqual([
      [67, '솔', 'f-position'], [69, '라', 'f-position'],
    ]);
  });

  test('8차시의 모든 쌍에서 문제가 두 개씩 나오고 계이름을 가리고 묻는다', () => {
    for (const pairId of ['pair-cd', 'pair-de', 'pair-ef', 'pair-fg', 'pair-ga', 'pair-ab', 'pair-bc']) {
      const list = items('L08', pairId);
      expect(list, pairId).toHaveLength(2);
      expect(list.every((item) => item.kind === 'conceal' && item.target === 'names'), pairId).toBe(true);
    }
  });
});

describe('박 세기 (3차시, 7.3)', () => {
  test('문장과 선택지는 7.3 과 같다', () => {
    expect(COUNT_PROMPT).toBe('몇 박 동안 소리가 났나요?');
    expect([...COUNT_CHOICES]).toEqual(['2박', '4박']);
  });

  test('두 박 연습은 2박(correct 0), 네 박 연습은 4박(correct 1)', () => {
    expect(items('L03').map((item) => item.kind === 'count' && [item.piece.id, item.correct, item.answer])).toEqual([
      ['long2', 0, '2박'], ['long4', 1, '4박'],
    ]);
  });

  test('소리가 나는 박 수: 쉼은 세지 않는다', () => {
    expect(soundBeatsOf(pieces.long2)).toBe(2);
    expect(soundBeatsOf(pieces.long4)).toBe(4);
  });

  test('정답 글은 선택지 글자와 같다', () => {
    for (const item of items('L03')) {
      if (item.kind !== 'count') throw new Error('박 세기가 아니에요');
      expect(item.choices[item.correct]).toBe(item.answer);
    }
  });
});
