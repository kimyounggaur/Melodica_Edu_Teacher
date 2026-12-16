// 연습곡 만들기 (설계서 N2-1)
// 1.x 의 sequence() 를 그대로 옮겼다. 음·길이·운지·손자리·붙임줄·건반 유지·cue 는 1.x 와 똑같아야 하고,
// 그것을 tests/unit/content.test.ts 가 tests/fixtures/v1-content.ts(1.x 원본)와 깊은 비교로 지킨다.
// 1.x 의 mappings 표는 music/domain.ts 의 POSITIONS 와 값이 같아서 그 표를 쓴다.
import { POSITIONS, PPQ } from '../music/domain';
import type { NoteEvent, Piece, Position } from '../music/domain';

const C: Position = 'c-position';
const F: Position = 'f-position';

/** 음 목록(null 은 쉼)과 박 수로 곡을 만든다. 박 수를 안 쓰면 모두 한 박. */
export function sequence(
  id: string,
  title: string,
  pitches: Array<number | null>,
  position: Position = C,
  durations: number[] = [],
  options: Partial<Piece> = {},
): Piece {
  let tick = 0;
  const events: NoteEvent[] = pitches.map((midi, i) => {
    const durationTick = (durations[i] ?? 1) * PPQ;
    const base = { id: `${id}-${i + 1}`, startTick: tick, durationTick };
    tick += durationTick;
    return midi === null
      ? { ...base, kind: 'rest' as const }
      : { ...base, kind: 'note' as const, midi, finger: POSITIONS[position][midi] ?? null, positionId: position };
  });
  return { id, title, events, totalTicks: tick, initialPositionId: position, meter: 4, ...options };
}

export const pieces: Record<string, Piece> = {
  'wb-exercise-steps-01': sequence('wb-exercise-steps-01', '작은 계단 연습곡', [60, 62, 64, 65, 67, 65, 64, 62]),
  'wb-exercise-high-02': sequence('wb-exercise-high-02', '높은 자리 산책', [65, 67, 69, 71, 72, 71, 69, 65], F),
  long2: sequence('long2', '편안한 두 박', [60, null], C, [2, 2]),
  long4: sequence('long4', '한 음을 네 박', [60, null], C, [4, 4]),
  tongue4: sequence('tongue4', '같은 숨으로 네 번', [60, 60, 60, 60]),
  rest4: sequence('rest4', '소리 둘, 쉼 둘', [60, 60, null, null]),
  'rhythm-a': sequence('rhythm-a', '도 · 도 · 미 · 쉼', [60, 60, 64, null]),
  'rhythm-b': sequence('rhythm-b', '솔 · 미 · 도 · 쉼', [67, 64, 60, null]),
  'rhythm-c': sequence('rhythm-c', '도— · 레 · 미', [60, 62, 64], C, [2, 1, 1]),
  'tie-demo': sequence('tie-demo', '같은 솔을 이어서', [67, 67, null], C, [1, 1, 2]),
  'shift-demo': sequence('shift-demo', '쉬는 동안 손자리 이동', [60, null, 72, null], C, [2, 2, 2, 2], {
    cues: [{ startTick: 1920, durationTick: 1920, from: C, to: F }],
  }),
};
// 같은 도를 네 번 시작하는 텅잉은 건반을 누른 채라서 한 묶음(keyHoldGroupId), 붙임줄은 앞 두 음이 한 묶음(tieGroupId).
pieces.tongue4.events.forEach((e) => { e.keyHoldGroupId = 'held-c4'; });
pieces['tie-demo'].events.slice(0, 2).forEach((e) => { e.tieGroupId = 'tied-g4'; });
// 9차시: 마지막 음(높은 도)은 이동한 뒤의 파 자리에서 손 5로 누른다.
const high = pieces['shift-demo'].events[2];
high.positionId = F;
high.finger = 5;

/** 8차시 두 음 연결의 음 쌍 7개. 앞 4쌍은 도 자리, 뒤 3쌍은 파 자리. */
export interface PairDef { id: string; title: string; notes: [number, number]; position: Position }
export const PAIRS: PairDef[] = [
  { id: 'pair-cd', title: '도 ↔ 레', notes: [60, 62], position: C },
  { id: 'pair-de', title: '레 ↔ 미', notes: [62, 64], position: C },
  { id: 'pair-ef', title: '미 ↔ 파', notes: [64, 65], position: C },
  { id: 'pair-fg', title: '파 ↔ 솔', notes: [65, 67], position: C },
  { id: 'pair-ga', title: '솔 ↔ 라', notes: [67, 69], position: F },
  { id: 'pair-ab', title: '라 ↔ 시', notes: [69, 71], position: F },
  { id: 'pair-bc', title: '시 ↔ 높은 도', notes: [71, 72], position: F },
];
// 두 음을 한 박씩 번갈아 네 번 + 온쉼표(4박)
for (const pair of PAIRS) {
  pieces[pair.id] = sequence(pair.id, pair.title, [...pair.notes, ...pair.notes, null], pair.position, [1, 1, 1, 1, 4]);
}
