// 마우스·터치 좌표 변환 (원 설계서 11.3, 2.0 설계서 4.1).
// 문서 전체의 clientX 를 그대로 건반 위치로 쓰지 않는다. 무대가 줄어 있고 가운데에 놓여 있기 때문이다.
// 창 크기를 바꾸거나 전체화면을 오간 뒤에도 같은 건반을 누르면 같은 음이 나야 한다.
import { STAGE_HEIGHT } from './geometry';

export type Point = { x: number; y: number };
export type RectLike = { left: number; top: number; width: number; height: number };
/** SVGMatrix / DOMMatrix 의 평면 부분: [a c e; b d f; 0 0 1] */
export type Matrix = { a: number; b: number; c: number; d: number; e: number; f: number };

/**
 * 화면 좌표(clientX, clientY)를 무대 좌표로 바꾼다. rect 는 무대 요소의 getBoundingClientRect() 이다.
 * 단순 확대·축소(회전 없음)에서 x = (clientX − rect.left) × 무대 폭 ÷ rect.width, y 도 같은 식(높이 1080).
 */
export function clientToStage(client: Point, rect: RectLike, stageWidth: number, stageHeight: number = STAGE_HEIGHT): Point {
  return {
    x: ((client.x - rect.left) * stageWidth) / rect.width,
    y: ((client.y - rect.top) * stageHeight) / rect.height,
  };
}

/** 행렬의 역행렬. 뒤집을 수 없으면(배율 0 등) null. */
export function invertMatrix(m: Matrix): Matrix | null {
  const det = m.a * m.d - m.b * m.c;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  return {
    a: m.d / det,
    b: -m.b / det,
    c: -m.c / det,
    d: m.a / det,
    e: (m.c * m.f - m.d * m.e) / det,
    f: (m.b * m.e - m.a * m.f) / det,
  };
}

export function applyMatrix(m: Matrix, p: Point): Point {
  return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
}

/**
 * 화면 좌표를 SVG 안의 좌표(viewBox 기준)로 바꾼다. 그림 안에 transform 이 더 있어도(무대 배율, viewBox, 손 그림의 이동)
 * 화면→그림 역행렬 하나로 구하므로 배율이 두 번 곱해지지 않는다.
 * element 는 좌표를 알고 싶은 그림 요소(보통 <svg> 자신이나 그 안의 <g>)이다.
 */
export function clientToSvg(element: { getScreenCTM(): Matrix | null }, client: Point): Point | null {
  const toScreen = element.getScreenCTM();
  const toElement = toScreen && invertMatrix(toScreen);
  return toElement ? applyMatrix(toElement, client) : null;
}
