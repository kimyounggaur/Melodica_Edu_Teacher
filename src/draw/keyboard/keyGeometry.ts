// 건반 기하 (설계서 5.5, 원 설계서 13.1·13.2). 건반의 이름·MIDI·위치는 rangeKeys() 하나에서 만든다.
// 그림 단위(viewBox '20 102 1320 520')로 계산하는 순수 함수라서 화면 없이 시험한다.
// 1.x 의 건반 좌표를 그대로 지킨다: 흰건반은 (64, 140)에서 시작해 y=420 까지, 멜로디카 본체의 건반 틀이 이 좌표에 맞춰 있다.
import { isBlack, rangeKeys, solfege } from '../../music/domain';

export const KEYBOARD = {
  /** 첫 흰건반의 왼쪽 */
  originX: 64,
  /** 건반 위쪽 */
  top: 140,
  /** 모든 흰건반을 합친 폭 (흰건반 8개면 건반 하나가 154) */
  totalWidth: 1232,
  whiteHeight: 280,
  /** 검은건반 폭·높이는 흰건반의 0.58배·0.60배, 가운데는 두 흰건반의 경계 */
  blackWidthRatio: 0.58,
  blackHeightRatio: 0.6,
  /** 눌린 건반이 내려가는 그림 단위 */
  pressDepth: 4,
  /** 흰건반 사이의 가는 틈 */
  gap: 2,
} as const;

export type KeyShape = {
  midi: number;
  black: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  /** 가로 가운데. 손 그림과 눌림 표시가 이 값에 맞춘다. */
  center: number;
  /** 흰건반이면 왼쪽에서 몇 번째(0부터), 검은건반이면 그 왼쪽에 흰건반이 몇 개 있는지 */
  whiteIndex: number;
  /** 계이름. 한 범위에서 맨 아래 도보다 높은 도는 '높은 도' */
  name: string;
};

export type KeyLayout = {
  shapes: KeyShape[];
  whites: KeyShape[];
  blacks: KeyShape[];
  /** 흰건반 하나의 폭 */
  whiteWidth: number;
};

/** 계이름. 범위의 맨 아래보다 높은 도(C5 등)는 '높은 도'로 부른다(설계서 5.5: 이름은 계이름만). */
export function keyName(midi: number, low: number): string {
  return midi % 12 === 0 && midi > low ? '높은 도' : solfege(midi);
}

/** low~high(포함)의 건반을 그린다. 흰건반 폭은 전체 폭 1232를 흰건반 수로 나눈다. */
export function keyLayout(low: number, high: number): KeyLayout {
  const midis = rangeKeys(Math.max(0, low), Math.min(127, high));
  const whiteCount = Math.max(1, midis.filter(midi => !isBlack(midi)).length);
  const whiteWidth = KEYBOARD.totalWidth / whiteCount;
  const shapes: KeyShape[] = [];
  let whiteIndex = 0;
  for (const midi of midis) {
    if (!isBlack(midi)) {
      const x = KEYBOARD.originX + whiteIndex * whiteWidth;
      shapes.push({
        midi, black: false, x, y: KEYBOARD.top, width: whiteWidth, height: KEYBOARD.whiteHeight,
        center: x + whiteWidth / 2, whiteIndex, name: keyName(midi, low),
      });
      whiteIndex++;
    } else {
      const width = whiteWidth * KEYBOARD.blackWidthRatio;
      const center = KEYBOARD.originX + whiteIndex * whiteWidth; // 왼쪽 흰건반과 오른쪽 흰건반의 경계
      shapes.push({
        midi, black: true, x: center - width / 2, y: KEYBOARD.top, width, height: KEYBOARD.whiteHeight * KEYBOARD.blackHeightRatio,
        center, whiteIndex, name: keyName(midi, low),
      });
    }
  }
  return { shapes, whites: shapes.filter(shape => !shape.black), blacks: shapes.filter(shape => shape.black), whiteWidth };
}

/** 그림 좌표 (x, y)에 있는 건반. 검은건반이 위에 그려지므로 검은건반을 먼저 본다(원 설계서 13.2). */
export function keyAt(layout: KeyLayout, x: number, y: number): number | null {
  const inside = (shape: KeyShape) => x >= shape.x && x < shape.x + shape.width && y >= shape.y && y < shape.y + shape.height;
  return (layout.blacks.find(inside) ?? layout.whites.find(inside))?.midi ?? null;
}

/** 숫자키 1~8 이 가리키는 흰건반(범위의 맨 아래 도에서 높은 도까지 여덟 개). 그 밖의 건반은 null. */
export function hintDigit(midi: number, low: number): number | null {
  const index = [0, 2, 4, 5, 7, 9, 11, 12].indexOf(midi - low);
  return index < 0 ? null : index + 1;
}

/**
 * 검은건반 묶음의 가로 범위: 도 위의 2개 묶음(도♯·레♯), 파 위의 3개 묶음(파♯·솔♯·라♯).
 * 범위 안에 묶음의 검은건반이 모두 있을 때만 만든다. 검은건반을 움직이지 않고 위에 괄호만 그린다(원 설계서 13.1).
 */
export type KeyGroup = { size: 2 | 3; x1: number; x2: number; first: number };

export function keyGroups(layout: KeyLayout): KeyGroup[] {
  const groups: KeyGroup[] = [];
  const black = (midi: number) => layout.blacks.find(shape => shape.midi === midi);
  for (const key of layout.whites) {
    const size = key.midi % 12 === 0 ? 2 : key.midi % 12 === 5 ? 3 : 0;
    if (!size) continue;
    const first = black(key.midi + 1);
    const last = black(key.midi + (size === 2 ? 3 : 5)); // 레♯ / 라♯
    if (!first || !last) continue;
    groups.push({ size, first: key.midi, x1: first.x, x2: last.x + last.width });
  }
  return groups;
}
