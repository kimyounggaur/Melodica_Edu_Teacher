// 이웃 손가락 (3D 손 모션 설계서 5.5의 4): 한 손가락이 내려가면 이웃도 조금 따라 내려간다(약지와 새끼가 특히). 건반에 닿지는 않는다.
import { PROFILE } from './profile';

/**
 * 이웃까지 따라 내려간 누름 값. 두 배열 모두 [0]이 손 1(엄지)이다.
 * `touch` 는 손끝이 건반에 막 닿는 누름 값이다: 제 음이 없는 손가락은 그보다 PROFILE.followMargin 만큼 위에서 멈춘다.
 */
export function withFollow(press: readonly number[], touch: readonly number[]): number[] {
  const out = [...press];
  for (const [finger, neighbours] of Object.entries(PROFILE.follow)) {
    const pushed = Math.max(0, press[Number(finger) - 1]);
    for (const [neighbour, share] of Object.entries(neighbours)) {
      const j = Number(neighbour) - 1;
      out[j] += share * pushed * (1 - Math.max(0, press[j]));
    }
  }
  return out.map((value, i) => (press[i] === 0 ? Math.min(value, touch[i] - PROFILE.followMargin) : value));
}
