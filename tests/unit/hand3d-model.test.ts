import { describe, expect, it } from 'vitest';
import {
  approach, contactAmount, fingerOf, handInRange, middleKeyOf, pressTargets, stepPress, PRESS_DOWN_SECONDS, PRESS_UP_SECONDS,
  type Contact,
} from '../../src/draw/hand3d/hand3dModel';

// 3D 손의 순수 규칙 (6차시 건반 칸). 화면과 three.js 없이 시험한다.

// 손가락 1(엄지)의 접촉점: 쉬는 자리의 높이 2.51, 끝까지 누른 자리 -4.84 → 손끝은 비율 0.3416에서 건반에 닿는다
const thumb: Contact = { finger: 1, rest: [-42.88, 2.51, -4.86], down: [-42.92, -4.84, -4.12] };

describe('contactAmount', () => {
  it('손끝이 건반에 닿기 전에는 살이 눌리지 않는다', () => {
    expect(contactAmount(thumb, 0)).toBe(0);
    expect(contactAmount(thumb, 0.3)).toBe(0);
  });

  it('끝까지 누르면 1이 되고, 그 사이는 닿은 뒤 비율로 올라간다', () => {
    expect(contactAmount(thumb, 1)).toBeCloseTo(1, 9);
    const touch = 2.51 / (2.51 + 4.84);
    expect(contactAmount(thumb, touch)).toBeCloseTo(0, 9);
    expect(contactAmount(thumb, (touch + 1) / 2)).toBeCloseTo(0.5, 9);
  });

  it('범위 밖의 값은 0과 1 사이로 자른다', () => {
    expect(contactAmount(thumb, -1)).toBe(0);
    expect(contactAmount(thumb, 2)).toBe(1);
  });
});

describe('fingerOf', () => {
  it('도 자리에서 음을 손가락 번호로 바꾼다', () => {
    expect(fingerOf(60, 'c-position')).toBe(1);
    expect(fingerOf(67, 'c-position')).toBe(5);
  });

  it('그 자리의 손가락 음이 아니면 null 이다', () => {
    expect(fingerOf(69, 'c-position')).toBeNull();
    expect(fingerOf(65, 'f-position')).toBe(1);
  });

  it('가운데 손가락(3번)이 누르는 음을 손자리마다 고른다', () => {
    expect(middleKeyOf('c-position')).toBe(64);
    expect(middleKeyOf('f-position')).toBe(69);
  });
});

describe('handInRange', () => {
  it('기본 옥타브(C4~C5)에는 도 자리와 파 자리의 손이 모두 보인다', () => {
    expect(handInRange('c-position', 60, 72)).toBe(true);
    expect(handInRange('f-position', 60, 72)).toBe(true);
  });

  it('옥타브를 낮추거나 높이면 손자리의 건반이 없어서 손도 없다', () => {
    expect(handInRange('c-position', 48, 60)).toBe(false);
    expect(handInRange('c-position', 72, 84)).toBe(false);
  });
});

describe('pressTargets', () => {
  it('누른 음의 손가락만 1이 된다', () => {
    expect(pressTargets('c-position', 62, null)).toEqual([0, 1, 0, 0, 0]);
  });

  it('누른 음이 없으면 고른 음의 모양을 취한다', () => {
    expect(pressTargets('c-position', null, 65)).toEqual([0, 0, 0, 1, 0]);
  });

  it('누른 음이 있으면 고른 음보다 앞선다', () => {
    expect(pressTargets('c-position', 67, 60)).toEqual([0, 0, 0, 0, 1]);
  });

  it('손자리 밖의 음이면 손가락은 움직이지 않는다', () => {
    expect(pressTargets('c-position', 69, null)).toEqual([0, 0, 0, 0, 0]);
    expect(pressTargets('c-position', null, null)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('approach와 stepPress', () => {
  it('정해진 시간 동안 목표 쪽으로 일정하게 옮긴다', () => {
    expect(approach(0, 1, PRESS_DOWN_SECONDS / 2, PRESS_DOWN_SECONDS)).toBeCloseTo(0.5, 9);
    expect(approach(1, 0, PRESS_UP_SECONDS / 4, PRESS_UP_SECONDS)).toBeCloseTo(0.75, 9);
  });

  it('목표를 넘지 않는다', () => {
    expect(approach(0.9, 1, 10, PRESS_DOWN_SECONDS)).toBe(1);
    expect(approach(0.1, 0, 10, PRESS_UP_SECONDS)).toBe(0);
  });

  it('내려갈 때와 뗄 때 길이가 다르다', () => {
    expect(stepPress(0, 1, 0.0375, false)).toBeCloseTo(0.5, 9);
    expect(stepPress(1, 0, 0.0375, false)).toBeCloseTo(1 - 0.0375 / PRESS_UP_SECONDS, 9);
  });

  it('움직임 줄이기이면 바로 목표에 간다', () => {
    expect(stepPress(0, 1, 0, true)).toBe(1);
    expect(stepPress(1, 0, 0, true)).toBe(0);
  });
});
