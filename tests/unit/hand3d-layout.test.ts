import { describe, expect, it } from 'vitest';
import {
  BODY_LEFT, BODY_WIDTH, KEY, KEY_MIN_PX, SIDE_RING, stageLayout, WHITE_LEN, type StageLayout,
} from '../../src/draw/hand3d/stageLayout';
import { NARROW_BELOW, STAGE_MAX_WIDTH, STAGE_MIN_WIDTH } from '../../src/stage/geometry';
import { KEYBOARD_HEAD, lessonRegions } from '../../src/stage/regions';

// 3D 건반 칸의 자리 나누기. 앱이 쓰는 모든 무대 폭(1440~1920)에서 옆모습 칸이 건반을 가리지 않는지 본다.

const RAD = Math.PI / 180;
/** 큰 칸의 시점(고도 115)에서 건반 뒤 끝이 보는 평면의 어느 높이에 오는가(cm) */
const KEYS_BACK = WHITE_LEN * Math.sin(115 * RAD);

/** 무대 폭마다 3D 칸(머리말 아래 카드 전체)의 크기 */
const stages = Array.from({ length: STAGE_MAX_WIDTH - STAGE_MIN_WIDTH + 1 }, (_, i) => {
  const width = STAGE_MIN_WIDTH + i;
  const card = lessonRegions(width, width < NARROW_BELOW ? 'narrow' : 'wide').keyboard!;
  return { width, box: { width: card.width, height: card.height - KEYBOARD_HEAD } };
});
const layouts = stages.map((stage) => ({ ...stage, layout: stageLayout(stage.box.width, stage.box.height) }));
/** 모형의 x(cm)가 화면의 어디에 오는가 */
const screenX = (layout: StageLayout, x: number) => (x - layout.origin.x) * layout.scale;
const failing = (check: (item: (typeof layouts)[number]) => boolean) => layouts.filter((item) => !check(item)).map((item) => item.width);

describe('3D 건반 칸의 자리 나누기', () => {
  it('시안과 같은 칸(1400×524)에서는 옆모습 칸이 376 이고 건반 한 칸이 103 이다', () => {
    const layout = stageLayout(1400, 524);
    expect(layout.side).toEqual({ x: 1000, y: 8, width: 376, height: 492 });
    expect(layout.scale * KEY).toBeCloseTo(103.5, 1);
  });

  it('모든 무대 폭에서 멜로디카 본체 전체가 옆모습 칸 왼쪽에 있다', () => {
    expect(failing(({ layout }) => {
      const left = screenX(layout, BODY_LEFT);
      const right = screenX(layout, BODY_LEFT + BODY_WIDTH);
      return left >= 23.9 && right <= layout.main.width && layout.main.width + SIDE_RING <= layout.side.x;
    })).toEqual([]);
  });

  it('흰건반 한 칸은 "높은 도"가 글자 크기 30으로 들어가는 폭을 지킨다', () => {
    expect(failing(({ layout }) => layout.scale * KEY >= KEY_MIN_PX - 0.01)).toEqual([]);
  });

  it('건반 뒤 끝까지 보이고, 건반 앞으로 손가락 마디가 1.5cm 넘게 보인다', () => {
    expect(failing(({ layout }) => layout.origin.y > KEYS_BACK && layout.origin.y - layout.main.height / layout.scale < -1.5)).toEqual([]);
  });

  it('옆모습 칸은 폭 280~376 을 지키고 3D 칸 안쪽 여백 24 안에 있다', () => {
    expect(failing(({ layout: { side }, box }) =>
      side.width >= 280 && side.width <= 376 && side.x + side.width === box.width - 24 && side.y + side.height === box.height - 24)).toEqual([]);
  });
});
