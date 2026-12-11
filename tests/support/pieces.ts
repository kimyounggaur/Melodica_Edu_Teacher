// 엔진 시험용 짧은 곡 (설계서 N2-2). 단위 시험과 브라우저 시험(engine-timing)이 같은 곡을 쓴다.
// Node·Playwright 에 기대지 않는 순수 파일이라 브라우저용으로 묶을 수도 있다.
import { PPQ, fingerFor, type NoteEvent, type Piece } from '../../src/music/domain';

export const note = (id: string, startTick: number, midi: number, durationTick = PPQ, extra: Partial<NoteEvent> = {}): NoteEvent => ({
  id, kind: 'note', startTick, durationTick, midi,
  finger: fingerFor(midi, 'c-position'), positionId: 'c-position', ...extra,
});
export const rest = (id: string, startTick: number, durationTick: number): NoteEvent => ({ id, kind: 'rest', startTick, durationTick });

/** 작은 계단: 도레미파솔파미레, 4/4 두 마디, 한 음이 한 박 (60 BPM 이면 음마다 1초) */
export const steps = (): Piece => ({
  id: 'test-steps', title: '검증용 작은 계단', meter: 4,
  initialPositionId: 'c-position', totalTicks: 8 * PPQ,
  events: [60, 62, 64, 65, 67, 65, 64, 62].map((midi, i) => note(`n${i}`, i * PPQ, midi)),
});

/** 붙임줄: 도 두 박(한 음으로 이어짐) 뒤에 레 한 박 */
export const tied = (): Piece => ({
  id: 'test-tie', title: '검증용 붙임줄', meter: 4, initialPositionId: 'c-position', totalTicks: 4 * PPQ,
  events: [
    note('a', 0, 60, PPQ, { tieGroupId: 't' }),
    note('b', PPQ, 60, PPQ, { tieGroupId: 't' }),
    note('c', 2 * PPQ, 62), rest('r', 3 * PPQ, PPQ),
  ],
});

/** 붙임줄 뒤에 쉼: 도 두 박(한 음으로 이어짐) → 쉼 한 박 → 레. 브라우저 시험이 소리의 끊김을 잴 수 있게 레 앞에 틈을 둔다 */
export const tiedThenRest = (): Piece => ({
  id: 'test-tie-rest', title: '검증용 붙임줄과 쉼', meter: 4, initialPositionId: 'c-position', totalTicks: 4 * PPQ,
  events: [
    note('a', 0, 60, PPQ, { tieGroupId: 't' }),
    note('b', PPQ, 60, PPQ, { tieGroupId: 't' }),
    rest('r', 2 * PPQ, PPQ),
    note('c', 3 * PPQ, 62),
  ],
});

/** 텅잉: 같은 도를 건반을 누른 채 네 번 끊어 부른다(어택 네 번) */
export const tongue4 = (): Piece => ({
  id: 'test-tongue', title: '검증용 텅잉', meter: 4, initialPositionId: 'c-position', totalTicks: 4 * PPQ,
  events: [0, 1, 2, 3].map(i => note(`t${i}`, i * PPQ, 60, PPQ, { keyHoldGroupId: 'held' })),
});

/** 붙임줄이 마디선을 넘는다: 4박째 도 + 다음 마디 1박째 도(붙임줄), 그 뒤 쉼 */
export const tieAcrossBar = (): Piece => ({
  id: 'test-tie-bar', title: '검증용 마디 넘는 붙임줄', meter: 4, initialPositionId: 'c-position', totalTicks: 8 * PPQ,
  events: [
    note('a', 0, 62, 3 * PPQ),
    note('b', 3 * PPQ, 60, PPQ, { tieGroupId: 't' }),
    note('c', 4 * PPQ, 60, PPQ, { tieGroupId: 't' }),
    rest('r', 5 * PPQ, 3 * PPQ),
  ],
});

/** 손자리 이동: 도 자리의 도(3박) → 쉼(2박, 이 안에서 이동) → 파 자리의 파 */
export const moved = (): Piece => ({
  id: 'test-move', title: '검증용 손자리 이동', meter: 4,
  initialPositionId: 'c-position', totalTicks: 8 * PPQ,
  events: [
    note('c', 0, 60, 2880),
    rest('rest', 2880, 1920),
    { id: 'f', kind: 'note', startTick: 4800, durationTick: 2880, midi: 65, finger: 1, positionId: 'f-position' },
  ],
  cues: [{ startTick: 3500, durationTick: 700, from: 'c-position', to: 'f-position' }],
});
