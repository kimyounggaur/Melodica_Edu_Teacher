// 지금 연습 고르기와 "문제 n개" (설계서 5.4·7.2·7.3). 기대값은 설계서 표에서 손으로 옮겨 적었다(코드에서 뽑지 않았다).
import { describe, expect, test } from 'vitest';
import { checkItemCount, content, currentPiece, exploreNote, handPositionOf, learningNotes, lessonById } from '../../src/content';
import type { LessonId } from '../../src/content';
import { PPQ } from '../../src/music/domain';
import { TEMPO, clampBpm } from '../../src/screens/lesson/TempoPopover';

const lesson = (id: LessonId) => lessonById(id);

describe('checkItemCount: act-check 의 "문제 n개" (7.3)', () => {
  test.each([
    ['L01', 2], ['L02', 1], ['L03', 2], ['L04', 2], ['L05', 6], ['L06', 4],
    ['L07', 4], ['L08', 2], ['L09', 1], ['L10', 1], ['L11', 1], ['L12', 12],
  ] as const)('%s → %i개', (id, count) => {
    expect(checkItemCount(lesson(id))).toBe(count);
  });

  test('12차시 합계는 12 문항 + 나머지 차시는 12차시에서 겹쳐 쓴다', () => {
    const total = content.lessons.reduce((sum, l) => sum + checkItemCount(l), 0);
    expect(total).toBe(2 + 1 + 2 + 2 + 6 + 4 + 4 + 2 + 1 + 1 + 1 + 12);
  });
});

describe('currentPiece: 고르지 않았을 때 차시마다 처음 곡', () => {
  test.each([
    ['L01', 'explore-60'], ['L02', 'explore-60'], ['L03', 'long2'], ['L04', 'tongue4'],
    ['L05', 'explore-60'], ['L06', 'explore-60'], ['L07', 'explore-65'], ['L08', 'pair-cd'],
    ['L09', 'shift-demo'], ['L10', 'wb-exercise-steps-01'], ['L11', 'wb-exercise-high-02'], ['L12', 'wb-exercise-steps-01'],
  ] as const)('%s → %s', (id, pieceId) => {
    expect(currentPiece(lesson(id)).id).toBe(pieceId);
  });
});

describe('currentPiece: 고른 것', () => {
  test('음 익히기: 고른 음으로 "한 음 불고 쉬기"(2박 불고 2박 쉼, 한 마디)', () => {
    const piece = currentPiece(lesson('L05'), { noteIndex: 1 });
    expect(piece).toMatchObject({ id: 'explore-62', title: '한 음 불고 쉬기', meter: 4, totalTicks: 4 * PPQ });
    expect(piece.events.map((e) => [e.kind, e.startTick / PPQ, e.durationTick / PPQ])).toEqual([['note', 0, 2], ['rest', 2, 2]]);
    expect(piece.events[0]).toMatchObject({ midi: 62, finger: 2, positionId: 'c-position' });
  });

  test('음 번호가 범위 밖이면 가까운 끝 음(L05는 도·레·미)', () => {
    expect(exploreNote(lesson('L05'), -3)).toBe(60);
    expect(exploreNote(lesson('L05'), 99)).toBe(64);
    expect(exploreNote(lesson('L05'), 1.9)).toBe(62);
  });

  test('파 자리 차시(L07)의 음 익히기는 파 자리 운지로 만든다', () => {
    const piece = currentPiece(lesson('L07'), { noteIndex: 0 });
    expect(piece.initialPositionId).toBe('f-position');
    expect(piece.events[0]).toMatchObject({ midi: 65, positionId: 'f-position' });
  });

  test('손자리 바꾸기(controls 의 position)가 있는 7차시: 고른 손자리로 만든다. 파는 도 자리에서 손 4, 파 자리에서 손 1', () => {
    const f = currentPiece(lesson('L07'), { noteIndex: 0 });
    const c = currentPiece(lesson('L07'), { noteIndex: 0, position: 'c-position' });
    expect([f.initialPositionId, f.events[0].finger]).toEqual(['f-position', 1]);
    expect([c.initialPositionId, c.events[0].finger, c.events[0].positionId]).toEqual(['c-position', 4, 'c-position']);
    // 도 자리에서 라·시·높은 도는 손 번호가 없다(가까운 손가락을 지어내지 않는다)
    expect(currentPiece(lesson('L07'), { noteIndex: 2, position: 'c-position' }).events[0].finger).toBeNull();
    expect(currentPiece(lesson('L07'), { noteIndex: 4, position: 'c-position' }).events[0].finger).toBeNull();
  });

  test('손자리 바꾸기가 없는 차시에 남은 손자리 값(1.x 에서 옮겨 온 것 등)은 보지 않는다', () => {
    const piece = currentPiece(lesson('L05'), { noteIndex: 0, position: 'f-position' });
    expect(piece.initialPositionId).toBe('c-position');
    expect(piece.events[0]).toMatchObject({ midi: 60, finger: 1, positionId: 'c-position' });
  });

  test('연습이 있는 차시: 고른 곡, 이 차시의 연습이 아니거나 모르는 이름이면 첫 번째', () => {
    expect(currentPiece(lesson('L10'), { pieceId: 'rhythm-c' }).id).toBe('rhythm-c');
    expect(currentPiece(lesson('L10'), { pieceId: 'tie-demo' }).id).toBe('wb-exercise-steps-01'); // 10차시의 연습이 아니다
    expect(currentPiece(lesson('L10'), { pieceId: '없는곡' }).id).toBe('wb-exercise-steps-01');
    expect(currentPiece(lesson('L12'), { pieceId: 'tie-demo' }).id).toBe('tie-demo'); // 12차시의 연습이다
  });

  test('두 음 연결(8차시)은 고른 쌍(pairId)을 따른다', () => {
    expect(currentPiece(lesson('L08'), { pairId: 'pair-fg' }).id).toBe('pair-fg');
    expect(currentPiece(lesson('L08'), { pieceId: 'pair-fg' }).id).toBe('pair-cd'); // pieceId 는 보지 않는다
  });

  test('모든 차시의 모든 연습이 곡 표에 있다(없으면 던진다)', () => {
    for (const l of content.lessons) for (const item of l.practice) expect(content.pieces[item.pieceId], `${l.id} ${item.pieceId}`).toBeDefined();
  });
});

describe('learningNotes: 이 차시에서 배우는 음 (5.5의 key-lesson, 5.7, N5-3)', () => {
  // 두 음 연결의 일곱 쌍과 손자리는 설계서 5.7의 쌍 이름에서 손으로 옮겨 적었다(앞 4쌍 도 자리, 뒤 3쌍 파 자리)
  const PAIRS = [
    ['pair-cd', [60, 62]], ['pair-de', [62, 64]], ['pair-ef', [64, 65]], ['pair-fg', [65, 67]],
    ['pair-ga', [67, 69]], ['pair-ab', [69, 71]], ['pair-bc', [71, 72]],
  ] as const;
  test.each(PAIRS)('8차시 %s → 두 음 %j (쌍을 바꾸면 따라 바뀐다)', (pairId, notes) => {
    expect(learningNotes(lesson('L08'), currentPiece(lesson('L08'), { pairId }))).toEqual(notes);
  });
  test('쌍의 음은 번갈아 나오는 순서의 처음 등장 차례이고 겹치지 않는다(도 레 도 레 → 도 레)', () => {
    const piece = currentPiece(lesson('L08'), { pairId: 'pair-ga' });
    expect(piece.events.filter((e) => e.kind === 'note').map((e) => e.midi)).toEqual([67, 69, 67, 69]);
    expect(learningNotes(lesson('L08'), piece)).toEqual([67, 69]);
  });
  test('두 음 연결이 아닌 차시는 차시의 음 그대로(곡이 무엇이든)', () => {
    for (const l of content.lessons.filter((x) => x.kind !== 'pairs')) {
      for (const item of l.practice.length ? l.practice : [undefined]) {
        const piece = currentPiece(l, item ? { pieceId: item.pieceId } : {});
        expect(learningNotes(l, piece), `${l.id} ${item?.pieceId ?? '음 익히기'}`).toEqual(l.notes);
      }
    }
  });
  test('8차시의 lesson.notes 는 처음 쌍(도 ↔ 레)이다 — 확인 화면의 기본값(7.3)이라 지금 쌍과는 따로 둔다', () => {
    expect(lesson('L08').notes).toEqual([60, 62]);
  });
});

describe('빠르기 펼침의 값', () => {
  test('범위 40~120, 5씩, 바로 고르기 50·60·70·80', () => {
    expect(TEMPO).toEqual({ min: 40, max: 120, step: 5, presets: [50, 60, 70, 80] });
  });
  test('clampBpm: 범위 안으로 묶는다', () => {
    expect(clampBpm(35)).toBe(40);
    expect(clampBpm(40)).toBe(40);
    expect(clampBpm(75)).toBe(75);
    expect(clampBpm(125)).toBe(120);
  });
  test('바로 고르기 값은 모두 범위 안이고 5의 배수', () => {
    for (const bpm of TEMPO.presets) {
      expect(bpm).toBeGreaterThanOrEqual(TEMPO.min);
      expect(bpm).toBeLessThanOrEqual(TEMPO.max);
      expect(bpm % TEMPO.step).toBe(0);
    }
  });
});

describe('handPositionOf: 손자리 (5.5·5.7)', () => {
  test.each([
    // [차시, 고른 손자리, 결과]
    ['L07', undefined, 'f-position'], // 7차시의 처음 손자리는 파 자리
    ['L07', 'c-position', 'c-position'],
    ['L07', 'f-position', 'f-position'],
    ['L05', 'f-position', 'c-position'], // 손자리 바꾸기가 없는 차시는 차시의 손자리
    ['L10', 'f-position', 'c-position'],
    ['L11', 'c-position', 'f-position'], // 11차시는 파 자리 연습이지만 바꿀 수 없다
  ] as const)('%s · 고른 것 %s → %s', (id, position, expected) => {
    expect(handPositionOf(lesson(id), position ? { position } : {})).toBe(expected);
  });
  test('고른 것을 주지 않아도 된다', () => {
    expect(handPositionOf(lesson('L07'))).toBe('f-position');
  });
});
