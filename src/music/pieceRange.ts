// 연습 구간 (설계서 5.4 · 5.7 · N5-5): 전체 · 1마디 · 2마디. 한 마디는 박자표의 박 수(piece.meter)만큼이다.
// 순수 함수들이다: 구간 칩(어느 칩을 보일지·어느 칩이 골라진 것인지)과 재생 요청(어느 tick 사이를 연주할지)이 같은 규칙을 쓴다.
import type { RangeChoice } from '../storage/shapes';
import { PPQ, type Piece } from './domain';

/** 구간 칩의 차례·글자·시험 이름(부록 C의 range-all · range-bar1 · range-bar2) */
export const RANGE_CHIPS: ReadonlyArray<{ range: RangeChoice; label: string; testId: string }> = [
  { range: 'all', label: '전체', testId: 'range-all' },
  { range: 'first', label: '1마디', testId: 'range-bar1' },
  { range: 'second', label: '2마디', testId: 'range-bar2' },
];

/** 곡의 마디 수 (전체 길이를 한 마디의 길이로 나눠 올린다) */
export const barCountOf = (piece: Piece): number => Math.ceil(piece.totalTicks / (piece.meter * PPQ));

/**
 * 이 곡에서 고를 수 있는 구간. 마디가 둘 이상이어야 나눌 수 있고, 한 마디짜리 곡(네 칸 리듬·붙임줄)은 고를 것이 없다:
 * 그때는 '전체'와 '1마디'가 같은 말이라 칩을 흐리게 두지 않고 모두 숨긴다(4.6).
 */
export const rangesOf = (piece: Piece): readonly RangeChoice[] => (barCountOf(piece) >= 2 ? ['all', 'first', 'second'] : []);

/**
 * 저장된 구간을 이 곡에 맞춘 값. 구간은 차시별로 저장되고 곡은 차시 안에서 바뀔 수 있어서, 이 곡에 없는 구간
 * (한 마디짜리 곡에 남은 '2마디' 등)은 전체로 본다. 다시 두 마디 곡으로 돌아오면 저장된 구간이 그대로 살아난다.
 */
export const effectiveRange = (piece: Piece, range: RangeChoice | undefined): RangeChoice => {
  const wanted = range ?? 'all';
  return rangesOf(piece).includes(wanted) ? wanted : 'all';
};

/** 구간을 연주할 tick 범위(RunRequest 의 fromTick·toTick). 전체는 범위를 정하지 않는다 */
export function rangeTicksOf(piece: Piece, range: RangeChoice | undefined): { fromTick?: number; toTick?: number } {
  const bar = piece.meter * PPQ;
  switch (effectiveRange(piece, range)) {
    case 'first':
      return { fromTick: 0, toTick: bar };
    case 'second':
      return { fromTick: bar, toTick: 2 * bar };
    case 'all':
      return {};
  }
}
