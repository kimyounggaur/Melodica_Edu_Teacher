// 숨·박 판의 칸 (설계서 5.7, 원 설계서 15.3). 기대값은 설계서의 연습 설명에서 손으로 옮겨 적었다(코드에서 뽑지 않았다).
import { describe, expect, test } from 'vitest';
import { content } from '../../src/content';
import {
  BOARD_LABELS, MAX_CELL, READY_RATIO, beatsOf, boardCells, boardMetrics, keyHoldCaption, readyCells, segmentsOf,
} from '../../src/draw/board/boardModel';
import { PPQ, type Piece } from '../../src/music/domain';

const piece = (id: string): Piece => {
  const found = content.pieces[id];
  if (!found) throw new Error(`없는 연습: ${id}`);
  return found;
};
const cellsOf = (id: string) => boardCells(piece(id));

describe('상태 글자 (원 설계서 15.3)', () => {
  test('준비 · 내쉬기 · 쉼 세 가지뿐이고, 예비박과 쉬는 박은 서로 다른 글자다', () => {
    expect(BOARD_LABELS).toEqual({ ready: '준비', sound: '내쉬기', rest: '쉼' });
    expect(BOARD_LABELS.ready).not.toBe(BOARD_LABELS.rest);
  });
});

describe('boardCells: 3·4차시의 연습', () => {
  test('tongue4(같은 도 네 번): 막대는 4칸이 하나로 이어지고, 시작 표시는 음마다 4개', () => {
    const cells = cellsOf('tongue4');
    expect(cells.map((c) => c.flow)).toEqual(['start', 'continue', 'continue', 'continue']);
    expect(cells.map((c) => c.marker)).toEqual([true, true, true, true]);
    expect(cells.map((c) => c.label)).toEqual(['내쉬기', '내쉬기', '내쉬기', '내쉬기']);
    expect(cells.map((c) => c.beat)).toEqual([1, 2, 3, 4]);
    expect(cells.map((c) => c.bar)).toEqual([1, 1, 1, 1]);
  });

  test('tie-demo(붙임줄): 막대 2칸이 이어지고 시작 표시는 1개, 쉼 2칸', () => {
    const cells = cellsOf('tie-demo');
    expect(cells.map((c) => c.flow)).toEqual(['start', 'continue', 'none', 'none']);
    expect(cells.map((c) => c.marker)).toEqual([true, false, false, false]);
    expect(cells.map((c) => c.label)).toEqual(['내쉬기', '내쉬기', '쉼', '쉼']);
  });

  test('rest4(소리 둘 쉼 둘): 소리 2칸은 따로 시작하고(각각 표시), 쉼 2칸은 막대가 없다', () => {
    const cells = cellsOf('rest4');
    expect(cells.map((c) => c.flow)).toEqual(['start', 'start', 'none', 'none']);
    expect(cells.map((c) => c.marker)).toEqual([true, true, false, false]);
    expect(cells.map((c) => c.label)).toEqual(['내쉬기', '내쉬기', '쉼', '쉼']);
  });

  test('long2(두 박): 소리 2칸이 한 막대(표시 1개) + 쉼 2칸', () => {
    const cells = cellsOf('long2');
    expect(cells.map((c) => c.flow)).toEqual(['start', 'continue', 'none', 'none']);
    expect(cells.map((c) => c.marker)).toEqual([true, false, false, false]);
    expect(cells.map((c) => c.label)).toEqual(['내쉬기', '내쉬기', '쉼', '쉼']);
  });

  test('long4(네 박): 8칸 두 마디. 소리 4칸이 한 막대(표시 1개) + 쉼 4칸, 박 번호는 마디마다 1부터', () => {
    const cells = cellsOf('long4');
    expect(cells).toHaveLength(8);
    expect(cells.map((c) => c.flow)).toEqual(['start', 'continue', 'continue', 'continue', 'none', 'none', 'none', 'none']);
    expect(cells.map((c) => c.marker)).toEqual([true, false, false, false, false, false, false, false]);
    expect(cells.map((c) => c.bar)).toEqual([1, 1, 1, 1, 2, 2, 2, 2]);
    expect(cells.map((c) => c.beat)).toEqual([1, 2, 3, 4, 1, 2, 3, 4]);
    expect(cells.map((c) => c.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});

describe('boardCells: 그 밖의 연습에서도 같은 규칙', () => {
  test('작은 계단(한 박 음 여덟 개): 모두 따로 시작하고 표시가 있다', () => {
    const cells = cellsOf('wb-exercise-steps-01');
    expect(cells.map((c) => c.flow)).toEqual(Array(8).fill('start'));
    expect(cells.every((c) => c.marker)).toBe(true);
  });

  test('도— · 레 · 미(첫 음이 두 박): 한 음의 둘째 칸은 막대가 이어지되 표시가 없다. 쉼 없이 4칸', () => {
    const cells = cellsOf('rhythm-c');
    expect(cells.map((c) => c.flow)).toEqual(['start', 'continue', 'start', 'start']);
    expect(cells.map((c) => c.marker)).toEqual([true, false, true, true]);
  });

  test('도 · 도 · 미 · 쉼: 쉼 칸은 막대와 표시가 없다', () => {
    const cells = cellsOf('rhythm-a');
    expect(cells.map((c) => c.flow)).toEqual(['start', 'start', 'start', 'none']);
    expect(cells.map((c) => c.marker)).toEqual([true, true, true, false]);
    expect(cells[3].label).toBe('쉼');
  });

  test('모든 연습: 칸 수 = 박 수, 번호는 차례, 쉼에만 막대가 없고, 막대는 쉼 뒤에서 이어지지 않는다', () => {
    for (const [id, p] of Object.entries(content.pieces)) {
      const cells = boardCells(p);
      expect(cells, id).toHaveLength(p.totalTicks / PPQ);
      expect(beatsOf(p), id).toBe(cells.length);
      cells.forEach((cell, i) => {
        expect(cell.index, `${id} ${i}`).toBe(i);
        expect(cell.beat, `${id} ${i} 박`).toBe((i % p.meter) + 1);
        expect(cell.bar, `${id} ${i} 마디`).toBe(Math.floor(i / p.meter) + 1);
        expect(cell.flow === 'none', `${id} ${i} 쉼 = 막대 없음`).toBe(cell.label === '쉼');
        if (cell.flow === 'none') expect(cell.marker, `${id} ${i} 쉼에는 표시가 없다`).toBe(false);
        if (cell.flow === 'continue') expect(i > 0 && cells[i - 1].flow !== 'none', `${id} ${i} 이어짐은 앞 칸에 막대가 있을 때만`).toBe(true);
        if (cell.marker) expect(cell.flow === 'none', `${id} ${i} 표시는 소리 칸에만`).toBe(false);
      });
    }
  });

  test('표시 수 = 소리가 새로 시작하는 수: 모든 연습에서 붙임줄로 이어진 음은 센 것에서 뺀다', () => {
    // 손으로 센 값: 음·붙임줄이 없는 곡은 음 수 그대로, 붙임줄 곡은 하나 적다
    const expected: Record<string, number> = {
      long2: 1, long4: 1, tongue4: 4, rest4: 2, 'tie-demo': 1,
      'wb-exercise-steps-01': 8, 'wb-exercise-high-02': 8, 'rhythm-a': 3, 'rhythm-b': 3, 'rhythm-c': 3,
      'shift-demo': 2, 'pair-cd': 4,
    };
    for (const [id, count] of Object.entries(expected)) {
      expect(cellsOf(id).filter((c) => c.marker), id).toHaveLength(count);
    }
  });
});

describe('readyCells: 예비박 칸', () => {
  test('한 마디(4칸): 박 번호 자리에 4·3·2·1, 글자는 준비, 막대·표시 없음', () => {
    const cells = readyCells(4);
    expect(cells.map((c) => c.beat)).toEqual([4, 3, 2, 1]);
    expect(cells.map((c) => c.label)).toEqual(['준비', '준비', '준비', '준비']);
    expect(cells.map((c) => c.flow)).toEqual(['none', 'none', 'none', 'none']);
    expect(cells.some((c) => c.marker)).toBe(false);
    expect(cells.map((c) => c.index)).toEqual([0, 1, 2, 3]);
  });

  test('3박자면 3칸: 3·2·1', () => {
    expect(readyCells(3).map((c) => c.beat)).toEqual([3, 2, 1]);
  });
});

describe('segmentsOf: 상태 글자는 묶음마다 한 번', () => {
  test('tongue4: 막대 하나(4칸)', () => {
    expect(segmentsOf(cellsOf('tongue4'))).toEqual([{ first: 0, length: 4, label: '내쉬기' }]);
  });
  test('rest4: 소리 한 칸씩 둘 + 이어진 쉼', () => {
    expect(segmentsOf(cellsOf('rest4'))).toEqual([
      { first: 0, length: 1, label: '내쉬기' },
      { first: 1, length: 1, label: '내쉬기' },
      { first: 2, length: 2, label: '쉼' },
    ]);
  });
  test('tie-demo: 이어진 소리 2칸 + 쉼 2칸', () => {
    expect(segmentsOf(cellsOf('tie-demo'))).toEqual([
      { first: 0, length: 2, label: '내쉬기' },
      { first: 2, length: 2, label: '쉼' },
    ]);
  });
  test('long4: 소리 4칸 + 쉼 4칸', () => {
    expect(segmentsOf(cellsOf('long4'))).toEqual([
      { first: 0, length: 4, label: '내쉬기' },
      { first: 4, length: 4, label: '쉼' },
    ]);
  });
  test('예비박 칸을 앞에 붙이면 준비 묶음이 맨 앞에 하나', () => {
    expect(segmentsOf([...readyCells(4), ...cellsOf('long2')])).toEqual([
      { first: 0, length: 4, label: '준비' },
      { first: 4, length: 2, label: '내쉬기' },
      { first: 6, length: 2, label: '쉼' },
    ]);
  });
  test('묶음은 칸을 빠짐없이 한 번씩 덮는다(모든 연습, 예비박 있음·없음)', () => {
    for (const [id, p] of Object.entries(content.pieces)) {
      for (const withReady of [false, true]) {
        const cells = withReady ? [...readyCells(p.meter), ...boardCells(p)] : boardCells(p);
        const segments = segmentsOf(cells);
        expect(segments.reduce((sum, s) => sum + s.length, 0), `${id} ${withReady}`).toBe(cells.length);
        segments.forEach((s, i) => expect(s.first, `${id} ${i}`).toBe(segments.slice(0, i).reduce((sum, t) => sum + t.length, 0)));
      }
    }
  });
});

describe('keyHoldCaption: 건반을 누른 채 다시 시작하는 연습', () => {
  test('tongue4 만 "도 건반을 누른 채"', () => {
    expect(keyHoldCaption(piece('tongue4'))).toBe('도 건반을 누른 채');
  });
  test.each(['long2', 'long4', 'rest4', 'tie-demo', 'wb-exercise-steps-01', 'rhythm-c'])('%s 는 글이 없다', (id) => {
    expect(keyHoldCaption(piece(id))).toBeNull();
  });
});

describe('boardMetrics: 칸 폭', () => {
  test('8칸 + 예비박 4칸(폭 1128): 칸 108 · 예비박 칸 65', () => {
    expect(boardMetrics(1128, 8, 4)).toEqual({ cell: 108, ready: 65, width: 108 * 8 + 65 * 4 });
  });
  test('4칸 + 예비박 4칸(폭 1320): 칸은 위쪽 한계 200', () => {
    expect(boardMetrics(1320, 4, 4)).toEqual({ cell: 200, ready: 120, width: 800 + 480 });
  });
  test('예비박 칸이 없으면 곡의 칸만(폭 1128, 4칸)', () => {
    expect(boardMetrics(1128, 4, 0)).toEqual({ cell: 200, ready: 120, width: 800 });
  });
  test('어떤 폭·칸 수에서도 전체 폭은 쓸 수 있는 폭 안이고, 예비박 칸은 곡의 칸보다 좁다', () => {
    for (let available = 900; available <= 1400; available += 20) {
      for (const cells of [4, 8]) {
        for (const ready of [0, 3, 4]) {
          const m = boardMetrics(available, cells, ready);
          expect(m.width, `${available}·${cells}·${ready}`).toBeLessThanOrEqual(available);
          expect(m.cell).toBeLessThanOrEqual(MAX_CELL);
          expect(m.ready).toBeLessThan(m.cell);
          expect(m.ready / m.cell).toBeCloseTo(READY_RATIO, 1);
        }
      }
    }
  });
});
