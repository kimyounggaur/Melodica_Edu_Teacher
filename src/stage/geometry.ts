// src/stage/geometry.ts — 검증됨
export type LayoutKind = 'wide' | 'narrow';
export type EdgeInset = 0 | 3 | 5;
export type StageGeometry = {
  width: number; height: 1080; scale: number; layout: LayoutKind;
  offsetX: number; offsetY: number; tooSmall: boolean;
};
export const STAGE_HEIGHT = 1080;
export const STAGE_MIN_WIDTH = 1440;
export const STAGE_MAX_WIDTH = 1920;
export const NARROW_BELOW = 1700;
/** 이보다 작게 줄면 아래 줄 버튼이 44px보다 작아진다(설계서 11.3) */
export const MIN_SCALE = 0.46;

export function stageGeometry(viewportWidth: number, viewportHeight: number, edgeInset: EdgeInset = 0): StageGeometry {
  // TV 가장자리 잘림(오버스캔)에 대비해 위·아래·왼쪽·오른쪽을 edgeInset%씩 비운다.
  const insetX = (viewportWidth * edgeInset) / 100;
  const insetY = (viewportHeight * edgeInset) / 100;
  const w = viewportWidth - insetX * 2;
  const h = viewportHeight - insetY * 2;
  const ideal = Math.round((STAGE_HEIGHT * w) / h);
  const width = Math.min(STAGE_MAX_WIDTH, Math.max(STAGE_MIN_WIDTH, ideal));
  const scale = Math.min(w / width, h / STAGE_HEIGHT);
  return {
    width, height: STAGE_HEIGHT, scale,
    layout: width < NARROW_BELOW ? 'narrow' : 'wide',
    offsetX: insetX + (w - width * scale) / 2,
    offsetY: insetY + (h - STAGE_HEIGHT * scale) / 2,
    tooSmall: scale < MIN_SCALE,
  };
}
