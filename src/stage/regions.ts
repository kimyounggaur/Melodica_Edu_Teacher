// 영역 좌표표 (설계서 4.2 넓은 배치 · 4.3 좁은 배치 · 5.8 확인 화면). 좌표·크기는 모두 무대 기준 px.
// 화면은 좌표를 직접 쓰지 않고 <Region name="score"> 처럼 이름으로만 쓴다.
import type { LayoutKind } from './geometry';

export type Rect = { x: number; y: number; width: number; height: number };

export const REGION_NAMES = ['header', 'score', 'keyboard', 'now', 'info', 'footer', 'check-question', 'check-visual', 'check-answers'] as const;
export type RegionName = (typeof REGION_NAMES)[number];
export type RegionSet = Partial<Record<RegionName, Rect>>;

const rect = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });

/** 지금 패널의 폭과 오른쪽 여백 (넓은 배치) */
const SIDE_PANEL = 416;
const SIDE_MARGIN = 40;
/** 왼쪽 카드 폭 = 무대 폭 − 520 (지금 패널 416 + 양쪽 여백 40·40 + 둘 사이 24) */
const WIDE_CARD_REDUCTION = 520;

/**
 * 수업 화면의 영역. layout 이 'narrow' 이면 지금 패널 대신 정보 띠가 있다.
 * 설계서의 좁은 배치 표는 무대 폭 1440 하나만 적었는데, 좁은 배치는 폭 1440~1699 모두이므로(예: 3:2 화면은 1620)
 * 카드 폭을 "무대 폭 − 80"으로 일반화했다. 1440에서는 표와 같다.
 */
export function lessonRegions(width: number, layout: LayoutKind): RegionSet {
  if (layout === 'wide') {
    return {
      header: rect(0, 0, width, 80),
      score: rect(40, 100, width - WIDE_CARD_REDUCTION, 240),
      keyboard: rect(40, 360, width - WIDE_CARD_REDUCTION, 580),
      now: rect(width - SIDE_PANEL - SIDE_MARGIN, 100, SIDE_PANEL, 840),
      footer: rect(0, 960, width, 120),
    };
  }
  return {
    header: rect(0, 0, width, 80),
    score: rect(40, 96, width - 80, 200),
    keyboard: rect(40, 312, width - 80, 500),
    info: rect(40, 828, width - 80, 116),
    footer: rect(0, 960, width, 120),
  };
}

/** 확인 화면의 영역(5.8). 위 줄·아래 줄은 수업 화면과 같다. */
export function checkRegions(width: number, layout: LayoutKind): RegionSet {
  const { header, footer } = lessonRegions(width, layout);
  if (layout === 'wide') {
    return {
      header,
      'check-question': rect(40, 100, width - 80, 160),
      'check-visual': rect(40, 280, width - WIDE_CARD_REDUCTION, 660),
      'check-answers': rect(width - SIDE_PANEL - SIDE_MARGIN, 280, SIDE_PANEL, 660),
      footer,
    };
  }
  return {
    header,
    'check-question': rect(40, 96, width - 80, 150),
    'check-visual': rect(40, 262, width - 80, 466),
    'check-answers': rect(40, 744, width - 80, 200),
    footer,
  };
}

/** 영역 이름 하나의 자리. 그 배치에 없는 영역(좁은 배치의 now 등)이면 undefined. */
export function regionRect(name: RegionName, width: number, layout: LayoutKind): Rect | undefined {
  return { ...lessonRegions(width, layout), ...checkRegions(width, layout) }[name];
}

/** 가운데 큰 카드(건반 카드·숨·박 판)의 머리말 높이 (5.5) */
export const KEYBOARD_HEAD = 56;

/** 건반·손 그림이 놓이는 상자: 건반 카드의 (x+40, y+56, 폭−80, 높이−56). 보는 범위(viewBox)는 '20 102 1320 520'. 숨·박 판도 같은 상자를 쓴다. */
export function keyboardDrawingBox(width: number, layout: LayoutKind): Rect {
  const card = lessonRegions(width, layout).keyboard!;
  return rect(card.x + 40, card.y + KEYBOARD_HEAD, card.width - 80, card.height - KEYBOARD_HEAD);
}

/** 건반 그림의 보는 범위(설계서 4.2). 시안과 같다. */
export const KEYBOARD_VIEWBOX = { x: 20, y: 102, width: 1320, height: 520 } as const;

/** 그림 배율 = min(상자 폭 ÷ 1320, 상자 높이 ÷ 520): 폭 1920에서 1.000, 1728에서 0.855, 1440에서 0.854 */
export function keyboardDrawingScale(width: number, layout: LayoutKind): number {
  const box = keyboardDrawingBox(width, layout);
  return Math.min(box.width / KEYBOARD_VIEWBOX.width, box.height / KEYBOARD_VIEWBOX.height);
}

/**
 * 확인 화면의 그림 상자: 그림 영역(check-visual) 안쪽, 왼쪽·오른쪽 40 · 위·아래 24를 비운 곳(5.8).
 * 건반·손·오선·숨·박 판은 모두 이 상자에 놓는다. 좌표는 무대 기준 px.
 */
export function checkDrawingBox(width: number, layout: LayoutKind): Rect {
  const visual = checkRegions(width, layout)['check-visual']!;
  return rect(visual.x + 40, visual.y + 24, visual.width - 80, visual.height - 48);
}

/**
 * 손이 없는 확인 문제(Q01)의 건반 그림이 보는 범위: 멜로디카 본체(위 ≈108 ~ 아래 ≈478)만 가운데에 오게 위·아래를 줄였다.
 * 손이 있는 문제는 손바닥이 건반 아래쪽까지 내려오므로 건반 그림 전체(KEYBOARD_VIEWBOX)를 쓴다.
 */
export const KEYBOARD_KEYS_VIEWBOX = { x: 20, y: 100, width: 1320, height: 390 } as const;

/** 확인 화면의 건반 그림 배율: 그림 상자에 보는 범위를 맞춘 값. 전체 범위로 폭 1920에서 1.000, 1728에서 0.855, 1440에서 약 0.80 */
export function checkKeyboardScale(width: number, layout: LayoutKind, view: { width: number; height: number } = KEYBOARD_VIEWBOX): number {
  const box = checkDrawingBox(width, layout);
  return Math.min(box.width / view.width, box.height / view.height);
}
