// 악보 그림의 길이와 자리 (설계서 5.4). 길이는 오선 한 칸(`space`)을 단위로 적고, 화면 좌표(무대 단위)는 곱해서 얻는다.
// 한 칸은 넓은 배치 20, 좁은 배치 16이다. 아래로 갈수록 y가 커지는 SVG 방향이다.
import { glyphBox, type GlyphBox, type GlyphName } from '../Glyph';

/** 가로 배치: 왼쪽 여백 24 → 높은음자리표 → 0.6칸 → 박자표 → 1.5칸 → 음표 */
export const LEFT_MARGIN = 24;
export const GAP_AFTER_CLEF = 0.6;
export const GAP_AFTER_TIME = 1.5;

/** 기둥: 길이 3.5칸, 굵기 0.12칸. 머리 가장자리에서 0.168칸 안쪽(SMuFL 기준)에서 시작한다 */
export const STEM_LENGTH = 3.5;
export const STEM_THICKNESS = 0.12;
export const STEM_ATTACH = 0.168;

/** 덧줄은 머리 폭보다 양쪽으로 0.4칸씩 길다(폭 = 머리 폭 + 0.8칸) */
export const LEDGER_OVERHANG = 0.4;

/** 붙임줄: 머리에서 0.62칸 떨어져 시작해 가운데가 0.9칸 처지고, 가운데 굵기 0.2칸 */
export const TIE_GAP = 0.62;
export const TIE_DEPTH = 0.9;
export const TIE_THICKNESS = 0.2;
export const TIE_INSET = 0.45;

/** 올림표는 머리 왼쪽 가장자리에서 0.2칸 띄우고, 점은 머리 오른쪽 가장자리에서 0.4칸 띄운다 */
export const ACCIDENTAL_GAP = 0.2;
export const DOT_GAP = 0.4;

/** 마지막 겹세로줄: 가는 줄은 오른쪽 끝에서 0.9칸, 굵은 줄은 폭 0.5칸으로 끝에 닿는다 */
export const FINAL_THIN_OFFSET = 0.9;
export const FINAL_THICK_WIDTH = 0.5;

/**
 * 커서(5.4): 지금 음의 머리 뒤에 반지름 0.95칸의 원, 소리를 새로 내는 음에는 반지름 1.2칸의 고리가 하나 더 있다.
 * 머리 폭과 상관없이 같은 크기다(온음표도 이 안에 들어간다).
 */
export const CURSOR_RADIUS = 0.95;
export const START_MARK_RADIUS = 1.2;

/**
 * 계이름 줄: 맨 아랫줄 아래 2칸까지를 기호(기둥 끝 1.67 · 아래 덧줄 머리 1.5 · 높은음자리표 꼬리 1.63)와
 * 아래 덧줄 도(C4)에 놓인 커서의 고리(1칸 아래 + 1.2칸 = 2.2칸 중 이름 글자 위쪽 여백까지)에 비워 두고, 그 밑 6을 띄운다.
 */
export const BELOW_REACH = 2;
export const NAME_GAP = 6;
/** 이름 글자 크기(무대 단위): 보통 30, 지금 음 34 (토큰 --fs-staff-name · --fs-staff-name-now 와 같다) */
export const NAME_FONT = 30;
export const NAME_FONT_NOW = 34;
/** 가린 이름 상자: 한 박 칸 폭의 0.7배, 높이는 지금 음 글자 크기(34) — 이름 줄이 차지하는 범위를 넘지 않는다 */
export const NAME_BOX_RATIO = 0.7;
export const NAME_BOX_HEIGHT = NAME_FONT_NOW;

/** 기호 하나의 놓인 자리: (x, y)는 기호의 기준선 원점, box는 화면에서 차지하는 상자 */
export type PlacedGlyph = { name: GlyphName; x: number; y: number; box: GlyphBox };

export type LedgerLine = { x1: number; x2: number; y: number };
export type StemLine = { x: number; y1: number; y2: number; up: boolean };

export function placeGlyph(name: GlyphName, x: number, y: number, space: number): PlacedGlyph {
  return { name, x, y, box: glyphBox(name, { x, y, space }) };
}

/** 기호 상자의 가로 가운데가 cx에 오도록 놓는다(음표 머리와 쉼표는 박 칸의 가운데에 온다) */
export function placeCentered(name: GlyphName, cx: number, y: number, space: number): PlacedGlyph {
  const origin = glyphBox(name, { x: 0, y: 0, space });
  return placeGlyph(name, cx - (origin.x + origin.width / 2), y, space);
}

/**
 * 온음계 단계(C4=0)에 해당하는 y. 맨 아랫줄(E4, 단계 2)에서 (단계 − 2) × 한 칸 ÷ 2 만큼 위다.
 * C4(0)는 아래 덧줄, G4(4)는 둘째 줄, C5(7)는 셋째 칸, C6(14)는 위에서 둘째 덧줄 위에 놓인다.
 */
export const positionY = (position: number, bottomLineY: number, space: number): number => bottomLineY - ((position - 2) * space) / 2;

/** 오선 다섯 줄의 y, 맨 윗줄부터 맨 아랫줄 순서 */
export const lineYs = (bottomLineY: number, space: number): number[] => [4, 3, 2, 1, 0].map((i) => bottomLineY - i * space);

export const boxRight = (b: GlyphBox): number => b.x + b.width;
export const boxBottom = (b: GlyphBox): number => b.y + b.height;
