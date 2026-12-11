// 지금 연습 고르기와 "문제 n개" (설계서 5.4·7.2·7.3). 기대값은 설계서 표에서 손으로 옮겨 적었다(코드에서 뽑지 않았다).
import { describe, expect, test } from 'vitest';
import { checkItemCount, content, currentPiece, exploreNote, lessonById } from '../../src/content';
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
