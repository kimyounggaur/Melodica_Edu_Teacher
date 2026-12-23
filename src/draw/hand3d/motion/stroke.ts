// 손가락 하나가 건반을 누르는 곡선 (3D 손 모션 설계서 5.5의 1·3). 소리가 나는 순간에 손끝이 이미 건반 바닥에 닿아 있도록 준비를 앞당긴다.
// 시각만 보는 순수 함수라서 같은 시각이면 언제나 같은 값이다. three.js 와 화면을 모른다.
import { clamp01, type Contact } from '../hand3dModel';
import { PROFILE } from './profile';

/** 천천히 시작해서 천천히 끝난다 (0~1 → 0~1) */
export function ease(x: number): number {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
}

/** 빠르게 시작해서 천천히 끝난다 (0~1 → 0~1) */
export function easeOut(x: number): number {
  const left = 1 - clamp01(x);
  return 1 - left * left * left;
}

/** 한 번의 누름: 소리가 시작하는 시각과 끝나는 시각(초) */
export type StrokeSpan = { on: number; off: number };

/** mm 를 이 손가락의 누름 값으로 바꾼다: 쉬는 자리에서 건반 바닥까지가 1이다. 쉬는 높이를 넣으면 손끝이 건반에 막 닿는 값이 나온다 */
export const toPress = (mm: number, contact: Contact): number => mm / (contact.rest[1] - contact.down[1]);

/**
 * 시각 t(초)의 누름 값: 쉬는 자세(0) → 살짝 들기(음수) → 소리가 나는 순간 건반 바닥(1) → 다시 쉬는 자세(0).
 * `lift` 는 준비 때 드는 양을 누름 값으로 바꾼 것이다: toPress(PROFILE.prepLiftMm, 접촉점).
 */
export function strokeValue({ on, off }: StrokeSpan, t: number, lift: number): number {
  const { prep, strike, release, releaseLead } = PROFILE;
  const fall = on - strike;
  const rise = off - releaseLead;
  if (t <= fall - prep || t >= off + release) return 0;
  if (t < fall) return -lift * ease((t - (fall - prep)) / prep);
  if (t < on) {
    const k = (t - fall) / strike;
    return -lift + (1 + lift) * k * k;
  }
  if (t < rise) return 1;
  return 1 - easeOut((t - rise) / (release + releaseLead));
}

/** 한 손가락의 누름이 여럿이면 절댓값이 가장 큰 값을 쓴다(앞 음을 떼면서 다음 음을 준비할 때) */
export function fingerValue(strokes: readonly StrokeSpan[], t: number, lift: number): number {
  let value = 0;
  for (const stroke of strokes) {
    const next = strokeValue(stroke, t, lift);
    if (Math.abs(next) > Math.abs(value)) value = next;
  }
  return value;
}
