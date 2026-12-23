// 3D 건반 칸의 자리 나누기 (순수 규칙: three.js 도 화면도 모른다). 시안 B안의 배치를 모든 무대 폭에 맞춘다.
//  · 왼쪽 큰 칸에 건반 전체와 손, 오른쪽 칸에 옆모습을 나란히 둔다. 겹치지 않는다: 가려진 건반은 볼 수도 누를 수도 없다.
//  · 자리가 모자라면 옆모습 칸이 먼저 줄어든다. 흰건반 한 칸은 "높은 도"가 학생용 최소 글자(30)로 들어가는 폭을 지킨다.
// 화면 좌표는 3D 칸 안의 무대 px, 모형의 길이는 cm 다. 이 파일은 첫 화면부터 함께 받으므로 three.js 를 부르는 파일을 불러오지 않는다.

/** 장면 단위: 모형은 cm, 장면은 m */
export const CM = 0.01;

/** 건반 모형의 치수(cm). 모형(melodica3d)도 이 값으로 만든다. 흰건반 윗면이 y=0, 앞 끝이 z=0, 뒤 끝이 z=−WHITE_LEN 이다. */
export const KEY = 2.15;
export const WHITE_LEN = 7.8;
export const BLACK_LEN = 4.0;
export const BLACK_W = 1.12;
/** 본체 양 끝 덮개의 폭. 왼쪽이 취구 쪽이라 조금 넓다 */
export const END_LEFT = 1.5;
export const END_RIGHT = 1.15;

/** 보이는 범위는 늘 도 ~ 높은 도(흰건반 여덟 개)이고, 그 가운데가 x=0 이다 */
const WHITES = 8;
export const BODY_LEFT = -(WHITES * KEY) / 2 - END_LEFT;
export const BODY_WIDTH = WHITES * KEY + END_LEFT + END_RIGHT;

/** 칸 안쪽 여백. 카드 여백(--pad-card)과 같아서 위 악보 카드의 오선 양 끝과 줄이 맞는다 */
const PAD = 24;
/** 옆모습 칸 위의 틈: 머리말의 옥타브 단추와 붙지 않게 */
const SIDE_TOP = 8;
/** 건반 오른쪽 끝과 옆모습 칸 사이 */
const GAP = 20;
/** 큰 칸 그림은 옆모습 칸 바로 앞에서 끝난다. 이 폭만큼 카드 바탕이 테두리처럼 남는다 (hand3d.css 의 .h3-side 테두리와 같은 값) */
export const SIDE_RING = 8;
/** 옆모습 칸의 가장 넓은 폭 (시안과 같다) */
const SIDE_MAX = 376;
/** 흰건반 한 칸의 가장 좁은 폭(px): 이름표 "높은 도"가 글자 크기 30으로 들어가는 폭 */
export const KEY_MIN_PX = 90;
/** 큰 칸이 세로로 적어도 보여 주는 길이(cm): 건반 전체와 누르는 손끝 마디 */
const TALL_MIN = 9.25;
/** 큰 칸 맨 위의 높이(cm, 보는 평면). 건반 뒤 끝이 7.07 이라 건반이 끝까지 보이고 본체 뒤쪽이 살짝 보인다 */
const TOP_EDGE = 7.4;

export type ScreenRect = { x: number; y: number; width: number; height: number };

export type StageLayout = {
  /** 큰 칸: 건반 전체와 손 */
  main: ScreenRect;
  /** 옆모습 칸 */
  side: ScreenRect;
  /** 큰 칸의 배율 (px/cm) */
  scale: number;
  /** 큰 칸 왼쪽 위 모서리가 보는 자리 (cm, 보는 평면: 오른쪽·위가 +) */
  origin: { x: number; y: number };
};

/** 3D 칸의 크기(무대 px)에서 두 칸의 자리와 큰 칸의 배율을 정한다 */
export function stageLayout(width: number, height: number): StageLayout {
  const room = width - PAD * 2 - GAP;
  const sideWidth = Math.floor(Math.max(0, Math.min(SIDE_MAX, room - BODY_WIDTH * (KEY_MIN_PX / KEY))));
  const side = { x: width - PAD - sideWidth, y: SIDE_TOP, width: sideWidth, height: Math.max(0, height - SIDE_TOP - PAD) };
  const scale = Math.min((room - sideWidth) / BODY_WIDTH, height / TALL_MIN);
  // 높이 때문에 배율이 묶이면 남는 폭을 양쪽에 나눠 건반을 큰 칸 가운데에 둔다
  const left = PAD + (room - sideWidth - BODY_WIDTH * scale) / 2;
  return {
    main: { x: 0, y: 0, width: Math.max(1, side.x - SIDE_RING), height },
    side,
    scale,
    origin: { x: BODY_LEFT - left / scale, y: TOP_EDGE },
  };
}
