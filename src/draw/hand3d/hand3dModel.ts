// 3D 손의 순수 규칙 (6차시 건반 칸, B안). three.js 를 부르지 않아서 화면 없이 시험한다.
//  · 손가락 번호는 음 → 손가락 표(music/domain.fingerFor)에서 얻는다. 그 자리 밖의 음이면 손가락은 움직이지 않는다.
//  · 누름 정도는 손가락마다 0~1 값 하나다. 0이 쉬는 자세, 1이 끝까지 누른 자세다.
//  · 살이 눌리고 건반이 내려가는 양은 손끝이 건반에 닿은 뒤부터 같은 값을 쓴다(contactAmount).
import { fingerFor, POSITIONS, type Position } from '../../music/domain';

export const FINGER_COUNT = 5;

/** 누르는 움직임의 길이(초). 내려갈 때 0.075초, 뗄 때 0.11초 — 시안의 규칙과 같다. */
export const PRESS_DOWN_SECONDS = 0.075;
export const PRESS_UP_SECONDS = 0.11;

/** 손끝 접촉점(GLB extras.contacts). rest 는 쉬는 자리, down 은 끝까지 누른 자리다. 단위는 mm 이고 비율만 쓰므로 단위는 상관없다. */
export type Contact = {
  finger: number;
  rest: readonly [number, number, number];
  down: readonly [number, number, number];
};

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * 손가락 `contact` 의 누름 값 t(0~1)에서 살이 눌린 정도(0~1). 손끝이 건반에 닿는 순간(touch)까지는 0이고, 그 뒤로 1까지 간다.
 * 살 눌림 모양(모프)과 건반 내려감에 같은 값을 쓴다.
 */
export function contactAmount(contact: Contact, t: number): number {
  const rest = contact.rest[1];
  const down = contact.down[1];
  const touch = rest / (rest - down);
  return clamp01((t - touch) / (1 - touch));
}

/** 손자리의 가운데 손가락(3번)이 누르는 음. 손 전체의 가로 자리를 이 건반에 맞춘다. */
export function middleKeyOf(position: Position): number {
  const entry = Object.entries(POSITIONS[position]).find(([, finger]) => finger === 3);
  return Number(entry?.[0] ?? 64);
}

/** 손자리의 건반이 보이는 범위 low~high 에 있는가. 옥타브를 옮기면 없을 수 있고, 그때는 손을 그리지 않는다. */
export function handInRange(position: Position, low: number, high: number): boolean {
  const middle = middleKeyOf(position);
  return middle >= low && middle <= high;
}

/** 음 → 손가락 번호(1~5). 이 자리의 손가락 음이 아니면 null. */
export function fingerOf(midi: number, position: Position): number | null {
  return fingerFor(midi, position);
}

/**
 * 손가락 1~5의 누름 목표(0 또는 1). 누른 음이 있으면 그 음을, 없으면 고른 음(누르는 모양)을 쓴다.
 * 한 번에 한 음만 연주하므로 손가락도 하나만 움직인다.
 */
export function pressTargets(position: Position, pressed: number | null, resting: number | null): number[] {
  const target = Array.from({ length: FINGER_COUNT }, () => 0);
  const midi = pressed ?? resting;
  if (midi === null) return target;
  const finger = fingerOf(midi, position);
  if (finger !== null) target[finger - 1] = 1;
  return target;
}

/** 값 하나를 목표 쪽으로 `seconds` 동안 일정하게 옮긴다. 0초면 바로 목표에 간다. */
export function approach(value: number, target: number, dt: number, seconds: number): number {
  if (seconds <= 0) return target;
  const step = dt / seconds;
  if (value < target) return Math.min(target, value + step);
  return Math.max(target, value - step);
}

/** 누름 값의 한 걸음: 내려갈 때와 뗄 때 길이가 다르다. 움직임 줄이기이면 바로 간다. */
export function stepPress(value: number, target: number, dt: number, reduced: boolean): number {
  if (reduced) return target;
  return approach(value, target, dt, target > value ? PRESS_DOWN_SECONDS : PRESS_UP_SECONDS);
}
