// 계이름 줄의 칸 (설계서 5.4). 박 칸마다 하나이고, 음이 한 박보다 길면 첫 칸에 계이름, 다음 칸들에 "계속"을 적는다.
// 쉼은 칸마다 "쉼". 붙임줄로 이어진 뒤쪽 음은 칸에 "계속"(소리를 새로 내지 않는다, NQ02의 "계속"과 같은 말).
// 그래서 '네 칸 리듬'(10차시)과 붙임줄이 이름 줄에서 그대로 읽힌다.
import { staffSolfege } from '../../music/spelling';

export const CONTINUE_TEXT = '계속';
export const REST_TEXT = '쉼';

export type NameKind = 'name' | 'continue' | 'rest';

export type NameCell = {
  /** 0부터 센 칸 번호(= 박 번호) */
  n: number;
  x: number;
  width: number;
  cx: number;
  /** 이 칸이 속한 음표·쉼표의 번호(곡의 events 순서)와, 그 음표·쉼표의 첫 칸인지 */
  eventIndex: number;
  first: boolean;
  kind: NameKind;
  /** 칸에 적는 말. 계이름 가리기가 켜지면 화면은 이 말을 그리지 않고 빈 상자만 그린다 */
  text: string;
};

/** 칸을 채울 한 사건: beat은 시작 박(0부터), beats는 길이(박) */
export type NameSource = {
  index: number;
  beat: number;
  beats: number;
  rest: boolean;
  midi?: number;
  /** 붙임줄로 앞 음에서 이어지는 음이면 true(소리를 새로 내지 않는다) */
  tiedContinuation: boolean;
};

export function nameCellsOf(sources: readonly NameSource[], beatCount: number, startX: number, cellWidth: number): NameCell[] {
  const cells: NameCell[] = Array.from({ length: beatCount }, (_, n) => ({
    n,
    x: startX + n * cellWidth,
    width: cellWidth,
    cx: startX + (n + 0.5) * cellWidth,
    eventIndex: -1,
    first: false,
    kind: 'rest',
    text: '',
  }));
  for (const source of sources) {
    const first = Math.floor(source.beat);
    const count = Math.max(1, Math.ceil(source.beats));
    for (let k = 0; k < count; k++) {
      const cell = cells[first + k];
      if (!cell) continue;
      cell.eventIndex = source.index;
      cell.first = k === 0;
      if (source.rest) {
        cell.kind = 'rest';
        cell.text = REST_TEXT;
      } else if (k === 0 && !source.tiedContinuation && source.midi != null) {
        cell.kind = 'name';
        cell.text = staffSolfege(source.midi);
      } else {
        cell.kind = 'continue';
        cell.text = CONTINUE_TEXT;
      }
    }
  }
  return cells;
}

/** 칸들의 말을 " · "로 이은 글(시험·진단용): 예) "도 · 계속 · 레 · 미" */
export const nameRowText = (cells: readonly NameCell[]): string => cells.map((c) => c.text).join(' · ');
