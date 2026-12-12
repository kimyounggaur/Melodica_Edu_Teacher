// 숨·박 판의 칸 (설계서 5.7, 원 설계서 15.3). 곡 하나를 박 칸의 목록으로 바꾸는 순수 함수들이다: 화면도 저장소도 모른다.
//
//  · 칸 하나 = 한 박. 곡의 박 수(totalTicks ÷ PPQ)만큼 칸이 있고, 박 번호 줄에는 마디 안의 박(1~4)을 적는다.
//  · flow(소리 흐름 막대): 'start' 는 새 막대가 시작하는 칸, 'continue' 는 앞 칸의 막대가 이어지는 칸, 'none' 은 막대가 없는 칸(쉼).
//    - 한 음이 여러 박이면 첫 칸이 start, 나머지는 continue 다.
//    - 붙임줄(tieGroupId)은 앞 음의 막대를 이어 간다(continue). 새 시작 표시는 만들지 않는다.
//    - 건반을 누른 채 다시 시작하는 텅잉(keyHoldGroupId)도 막대를 이어 가되, 음마다 시작 표시를 둔다.
//    - 쉼은 막대가 없다. 소리의 시각 신호를 끄고 박 칸만 진행한다.
//  · marker(▲): 소리가 새로 시작하는 칸. 붙임줄로 이어진 뒤 음에는 없다. "들이쉬기"는 음마다 붙이지 않는다(원 설계서 15.3).
//  · label: 상태 글자. 소리 나는 칸 '내쉬기', 쉬는 박 '쉼', 예비박 칸 '준비'. 앱이 학생의 숨을 재는 것처럼 보이지 않게
//    "들이쉬기"·"숨 참기" 같은 말은 쓰지 않고, 예비박과 쉬는 박은 서로 다른 글자로 쓴다.
import { PPQ, solfege, type NoteEvent, type Piece } from '../../music/domain';

export type BoardFlow = 'start' | 'continue' | 'none';
export type BoardLabel = '준비' | '내쉬기' | '쉼';

/** 상태 글자 (5.6의 지금 패널도 같은 글자를 쓴다) */
export const BOARD_LABELS = { ready: '준비', sound: '내쉬기', rest: '쉼' } as const satisfies Record<string, BoardLabel>;

export type BoardCell = {
  /** 칸 번호(0부터). 예비박 칸은 예비박 안의 번호 */
  index: number;
  /** 마디 번호(1부터). 예비박 칸은 0 */
  bar: number;
  /** 박 번호 줄에 적는 수: 마디 안의 박(1부터). 예비박 칸은 거꾸로 센 수(4·3·2·1) */
  beat: number;
  flow: BoardFlow;
  marker: boolean;
  label: BoardLabel;
};

/** 곡의 박 수(칸의 수). 박 단위로 맞춘 곡을 전제로, 모자란 끝은 올린다 */
export const beatsOf = (piece: Piece): number => Math.ceil(piece.totalTicks / PPQ);

/** 막대 흐름: 앞 음에 이어지는 음인가(붙임줄 · 건반을 누른 채 다시 시작) */
function joinsPrevious(event: NoteEvent, previous: NoteEvent | undefined): { flow: boolean; tie: boolean } {
  if (!previous || previous.kind !== 'note') return { flow: false, tie: false };
  if (previous.startTick + previous.durationTick !== event.startTick) return { flow: false, tie: false };
  const tie = event.tieGroupId !== undefined && event.tieGroupId === previous.tieGroupId;
  const hold = event.keyHoldGroupId !== undefined && event.keyHoldGroupId === previous.keyHoldGroupId;
  return { flow: tie || hold, tie };
}

/** 곡 → 박 칸 목록 */
export function boardCells(piece: Piece): BoardCell[] {
  const meter = piece.meter;
  const events = [...piece.events].sort((a, b) => a.startTick - b.startTick);
  return Array.from({ length: beatsOf(piece) }, (_, index): BoardCell => {
    const tick = index * PPQ;
    const position = { index, bar: Math.floor(index / meter) + 1, beat: (index % meter) + 1 };
    const at = events.findIndex((e) => e.startTick <= tick && tick < e.startTick + e.durationTick);
    const event = events[at];
    if (!event || event.kind === 'rest') return { ...position, flow: 'none', marker: false, label: BOARD_LABELS.rest };
    // 음의 첫 칸이 아니면 앞 칸의 막대가 이어진다
    if (event.startTick < tick) return { ...position, flow: 'continue', marker: false, label: BOARD_LABELS.sound };
    const join = joinsPrevious(event, events[at - 1]);
    return { ...position, flow: join.flow ? 'continue' : 'start', marker: !join.tie, label: BOARD_LABELS.sound };
  });
}

/** 예비박 칸: 한 마디(박 수만큼). 박 번호 자리에는 거꾸로 센 수를 적어 큰 글자의 예비박 숫자와 같게 한다 */
export function readyCells(meter: number): BoardCell[] {
  return Array.from({ length: meter }, (_, index): BoardCell => ({
    index, bar: 0, beat: meter - index, flow: 'none', marker: false, label: BOARD_LABELS.ready,
  }));
}

/** 같은 상태 글자를 함께 쓰는 칸의 묶음. 글자는 묶음의 가운데에 한 번만 적는다 */
export type BoardSegment = { first: number; length: number; label: BoardLabel };

/** 칸 목록(예비박 칸 + 곡의 칸)을 상태 글자 묶음으로 나눈다: 막대 하나(start + continue들) · 이어진 쉼 · 예비박 */
export function segmentsOf(cells: readonly BoardCell[]): BoardSegment[] {
  const out: BoardSegment[] = [];
  cells.forEach((cell, i) => {
    const last = out[out.length - 1];
    const joins = last !== undefined && last.label === cell.label && cell.flow !== 'start';
    if (joins) last.length += 1;
    else out.push({ first: i, length: 1, label: cell.label });
  });
  return out;
}

/** 건반을 누른 채 다시 시작하는 연습(텅잉)이면 판에 적는 글: "도 건반을 누른 채". 아니면 null */
export function keyHoldCaption(piece: Piece): string | null {
  const held = piece.events.find((e) => e.kind === 'note' && e.keyHoldGroupId !== undefined && e.midi !== undefined);
  return held?.midi === undefined ? null : `${solfege(held.midi)} 건반을 누른 채`;
}

/** 판의 가로 배치(무대 단위): 칸 하나의 폭 · 예비박 칸의 폭 · 전체 폭 */
export type BoardMetrics = { cell: number; ready: number; width: number };

/** 칸 폭의 위쪽 한계: 4칸짜리 연습이 너무 넓게 퍼져 막대가 길어 보이지 않게 한다 */
export const MAX_CELL = 200;
/** 예비박 칸은 곡의 칸보다 좁다(곡의 8박이 들어가는 폭을 아끼려고) */
export const READY_RATIO = 0.6;

/** 사용할 수 있는 폭(available)에 예비박 칸(readyCount)과 곡의 칸(cellCount)을 가득 채워 놓는다 */
export function boardMetrics(available: number, cellCount: number, readyCount: number): BoardMetrics {
  const units = cellCount + READY_RATIO * readyCount;
  const cell = Math.max(1, Math.min(MAX_CELL, Math.floor(available / Math.max(1, units))));
  const ready = Math.round(cell * READY_RATIO);
  return { cell, ready, width: cell * cellCount + ready * readyCount };
}
