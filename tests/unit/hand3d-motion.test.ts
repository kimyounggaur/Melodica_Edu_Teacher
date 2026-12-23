import { describe, expect, it } from 'vitest';
import { MOVEMENT_STAGES, movementPose } from '../../src/draw/hand/movementPose';
import { withFollow } from '../../src/draw/hand3d/motion/follow';
import { PROFILE } from '../../src/draw/hand3d/motion/profile';
import { shiftPose } from '../../src/draw/hand3d/motion/shiftPose';
import { fingerValue, strokeValue, toPress } from '../../src/draw/hand3d/motion/stroke';
import { cueProgressOf, STAGE_EDGES } from '../../src/music/shiftModel';
import { contacts, motionFiles, readMotion } from './support/hand3dFiles';

// 3D 손의 움직임 규칙 (3D 손 모션 설계서 5.5·5.6, H2-0-1). 화면과 three.js 없이 시험한다.
// 시안의 규칙(지금은 지운 tools/hand3d/motion.mjs)을 옮긴 것이라, 그 식을 여기에 남겨 두고 옮긴 뒤에도 같은 값이 나오는지 견준다.

const FINGERS = [1, 2, 3, 4, 5];
/** 손가락마다 손끝이 건반에 막 닿는 누름 값 */
const touch = contacts.map((contact) => toPress(contact.rest[1], contact));
const lifts = contacts.map((contact) => toPress(PROFILE.prepLiftMm, contact));

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v));

/** 시안의 pressAt: 드는 양이 모든 손가락에서 누름 값 0.26 이었다 */
function prototypePress(t: number, on: number, off: number): number {
  const a = on - 0.075;
  const b = a - 0.17;
  if (t <= b || t >= off + 0.11) return 0;
  if (t < a) return -0.26 * smooth((t - b) / 0.17);
  if (t < on) return -0.26 + 1.26 * ((t - a) / 0.075) ** 2;
  if (t < off - 0.02) return 1;
  return 1 - (1 - (1 - clamp((t - off + 0.02) / 0.13)) ** 3);
}

/** 시안의 shiftAt: 진행이 아니라 쉬는 박을 지난 비율(10 · 20 · 50 · 20%)로 세고, 높이는 cm 였다 */
function prototypeShift(u: number): { step: 0 | 1 | 2 | 3; within: number; liftCm: number; travel: number } {
  if (u < 0.1) return { step: 0, within: u / 0.1, liftCm: 0.18 * smooth(u / 0.1), travel: 0 };
  if (u < 0.3) return { step: 1, within: (u - 0.1) / 0.2, liftCm: 0.18 + 2.42 * smooth((u - 0.1) / 0.2), travel: 0 };
  if (u < 0.8) {
    const k = (u - 0.3) / 0.5;
    return { step: 2, within: k, liftCm: 2.6 + 0.35 * Math.sin(Math.PI * k), travel: smooth(k) };
  }
  return { step: 3, within: (u - 0.8) / 0.2, liftCm: 2.6 * (1 - smooth((u - 0.8) / 0.2)), travel: 1 };
}

describe('한 번의 누름 (strokeValue)', () => {
  const span = { on: 1, off: 1.5 };

  it('드는 양을 시안과 같은 0.26으로 두면 전 구간에서 시안의 pressAt 과 같은 값이다', () => {
    for (const [on, off] of [[1, 1.5], [0.3, 0.6], [2, 4.4]]) {
      for (let i = 0; i <= 5000; i += 1) {
        const t = i / 1000;
        expect(strokeValue({ on, off }, t, 0.26), `${on}~${off}초 음, 시각 ${t}`).toBeCloseTo(prototypePress(t, on, off), 12);
      }
    }
  });

  it('소리가 나는 순간 다섯 손가락 모두 건반 바닥(1)에 있고, 떼기 시작할 때까지 그대로다', () => {
    for (const lift of lifts) {
      expect(strokeValue(span, span.on, lift)).toBe(1);
      expect(strokeValue(span, span.off - PROFILE.releaseLead, lift)).toBe(1);
    }
  });

  it('소리 0.245초 전에 들기 시작하고, 0.075초 전 꼭대기에서도 아직 건반에 닿지 않았다', () => {
    lifts.forEach((lift, i) => {
      expect(strokeValue(span, span.on - 0.245 - 1e-9, lift)).toBe(0);
      expect(strokeValue(span, span.on - 0.16, lift), `손 ${i + 1}: 드는 중`).toBeLessThan(0);
      expect(strokeValue(span, span.on - PROFILE.strike, lift), `손 ${i + 1}: 꼭대기`).toBeCloseTo(-lift, 12);
      expect(strokeValue(span, span.on - PROFILE.strike, lift)).toBeLessThan(touch[i]);
    });
  });

  it('드는 높이는 다섯 손가락 모두 1.9mm 다. 시안의 0.26은 엄지에서만 1.9mm 였다', () => {
    const travelMm = contacts.map((contact) => contact.rest[1] - contact.down[1]);
    lifts.forEach((lift, i) => expect(lift * travelMm[i], `손 ${i + 1}`).toBeCloseTo(1.9, 12));
    expect(travelMm.map((mm) => Math.round(mm * 0.26 * 100) / 100)).toEqual([1.91, 1.55, 1.49, 1.56, 1.79]);
  });

  it('손끝이 닿는 누름 값은 0.34~0.43이다 (모형의 접촉점에서 계산)', () => {
    for (const value of touch) {
      expect(value).toBeGreaterThan(0.34);
      expect(value).toBeLessThan(0.43);
    }
  });

  it('소리가 끝나고 0.11초 뒤에 쉬는 자세로 돌아오며, 그동안 다시 내려가지 않는다', () => {
    let previous = 1;
    for (let t = span.off - PROFILE.releaseLead; t <= span.off + PROFILE.release; t += 0.001) {
      const value = strokeValue(span, t, 0.26);
      expect(value, `시각 ${t}`).toBeLessThanOrEqual(previous);
      previous = value;
    }
    expect(strokeValue(span, span.off + PROFILE.release, 0.26)).toBe(0);
  });

  it('한 손가락의 누름이 겹치면 절댓값이 큰 쪽을 쓴다', () => {
    const strokes = [{ on: 0, off: 1 }, { on: 1.2, off: 2 }];
    const t = 1.05; // 앞 음을 떼는 중이고 다음 음을 준비하는 중이다
    const [before, after] = strokes.map((stroke) => strokeValue(stroke, t, 0.26));
    expect(before).toBeGreaterThan(0);
    expect(after).toBeLessThan(0);
    expect(fingerValue(strokes, t, 0.26)).toBe(Math.abs(before) > Math.abs(after) ? before : after);
    expect(fingerValue([], t, 0.26)).toBe(0);
  });
});

describe('이웃 손가락 (withFollow)', () => {
  /** 시안의 withFollow (손을 들지 않았을 때). [0]은 쓰지 않는 자리였다 */
  function prototypeFollow(p: number[]): number[] {
    const table: Record<number, Record<number, number>> = { 1: {}, 2: { 3: 0.06 }, 3: { 2: 0.05, 4: 0.13 }, 4: { 3: 0.1, 5: 0.13 }, 5: { 4: 0.15 } };
    const q = [0, ...p];
    for (const i of FINGERS) for (const [j, k] of Object.entries(table[i])) q[Number(j)] += k * Math.max(0, p[i - 1]) * (1 - Math.max(0, p[Number(j) - 1]));
    return q.slice(1);
  }

  it('두 손가락이 엇갈리는 모든 조합에서 시안과 같은 값이다', () => {
    const steps = [-0.26, -0.1, 0, 0.2, 0.5, 0.8, 1];
    for (const a of FINGERS) for (const b of FINGERS) {
      if (a === b) continue;
      for (const x of steps) for (const y of steps) {
        const press = FINGERS.map((finger) => (finger === a ? x : finger === b ? y : 0));
        const expected = prototypeFollow(press);
        withFollow(press, touch).forEach((value, i) => expect(value, `손 ${a}=${x}, 손 ${b}=${y} → 손 ${i + 1}`).toBeCloseTo(expected[i], 12));
      }
    }
  });

  it('검지~새끼가 끝까지 내려가면 이웃도 내려가지만, 닿는 값보다 0.05 이상 위에 있다', () => {
    for (const finger of [2, 3, 4, 5]) {
      const out = withFollow(FINGERS.map((f) => (f === finger ? 1 : 0)), touch);
      expect(out[finger - 1]).toBe(1);
      expect(out.some((value, i) => i !== finger - 1 && value > 0), `손 ${finger}의 이웃`).toBe(true);
      out.forEach((value, i) => {
        if (i !== finger - 1) expect(value, `손 ${finger} 누름: 손 ${i + 1}`).toBeLessThanOrEqual(touch[i] - 0.05);
      });
    }
  });

  it('따라가는 비율이 커져도 제 음이 없는 손가락은 닿기 전에 멈춘다', () => {
    const low = touch.map(() => 0.1); // 닿는 값이 아주 낮은 손이라면
    expect(withFollow([0, 0, 0, 1, 0], low)).toEqual([0, 0, 0.1 - PROFILE.followMargin, 1, 0.1 - PROFILE.followMargin]);
  });

  it('받은 배열은 고치지 않는다', () => {
    const press = [0, 0, 1, 0, 0];
    withFollow(press, touch);
    expect(press).toEqual([0, 0, 1, 0, 0]);
  });
});

describe('손자리 이동 (shiftPose)', () => {
  it('재생이 쓰는 길(쉬는 박을 지난 비율 → 단계 → 손 진행값)로 부르면 시안의 shiftAt 과 같은 높이와 가로다', () => {
    for (let i = 0; i <= 1000; i += 1) {
      const u = i / 1000;
      const { step, within, liftCm, travel } = prototypeShift(u);
      const pose = shiftPose(cueProgressOf({ step, progress: within }), false);
      expect(pose.lift, `쉬는 박의 ${u}`).toBeCloseTo(liftCm * 10, 9);
      expect(pose.travel, `쉬는 박의 ${u}`).toBeCloseTo(travel, 9);
      expect(pose.relax, `쉬는 박의 ${u}`).toBeCloseTo(0.1 * clamp(liftCm / 2.6), 9);
    }
  });

  it('경계는 단계 목록·2D 손과 같다: 0.15까지 떼기, 0.3까지 들기, 0.8까지 이동', () => {
    const { lift, translate, settle } = MOVEMENT_STAGES;
    expect([...STAGE_EDGES]).toEqual([0, lift, translate, settle, 1]);
    expect(shiftPose(0, false)).toEqual({ lift: 0, travel: 0, relax: 0, numbering: 'from' });
    expect(shiftPose(lift, false).lift).toBeCloseTo(1.8, 9);
    expect(shiftPose(translate, false)).toMatchObject({ travel: 0, numbering: 'from' });
    expect(shiftPose(translate, false).lift).toBeCloseTo(26, 9);
    expect(shiftPose(0.55, false).lift).toBeCloseTo(29.5, 9);
    expect(shiftPose(0.55, false).travel).toBeCloseTo(0.5, 9);
    expect(shiftPose(settle, false).lift).toBeCloseTo(26, 9);
    expect(shiftPose(1, false)).toEqual({ lift: 0, travel: 1, relax: 0, numbering: 'to' });
  });

  it('번호표는 준비가 시작될 때(0.8) 도착 손자리로 바뀐다. 가로로는 이동 단계에서만 간다', () => {
    for (const reduced of [false, true]) {
      expect(shiftPose(0.7999, reduced).numbering).toBe('from');
      expect(shiftPose(0.8, reduced).numbering).toBe('to');
    }
    for (let i = 0; i <= 1000; i += 1) {
      const progress = i / 1000;
      const { travel, numbering } = shiftPose(progress, false);
      const flat = movementPose(progress, false);
      expect(numbering, `진행 ${progress}`).toBe(flat.position);
      if (progress <= 0.3) expect(travel, `진행 ${progress}`).toBe(0);
      if (progress >= 0.8) expect(travel, `진행 ${progress}`).toBe(1);
    }
  });

  it('단계가 바뀌는 곳에서 높이와 가로가 튀지 않는다', () => {
    let previous = shiftPose(0, false);
    for (let i = 1; i <= 10_000; i += 1) {
      const pose = shiftPose(i / 10_000, false);
      expect(Math.abs(pose.lift - previous.lift), `진행 ${i / 10_000}`).toBeLessThan(0.05);
      expect(Math.abs(pose.travel - previous.travel), `진행 ${i / 10_000}`).toBeLessThan(0.001);
      previous = pose;
    }
  });

  it('모션 줄이기는 2D 손과 같은 정지 그림 세 장이다: 출발 · 한가운데에서 든 모양 · 도착', () => {
    const seen = new Set<string>();
    for (let i = 0; i <= 1000; i += 1) {
      const progress = i / 1000;
      const pose = shiftPose(progress, true);
      const flat = movementPose(progress, true);
      expect(pose.travel, `진행 ${progress}`).toBe(flat.translation);
      expect(pose.lift > 0, `진행 ${progress}`).toBe(flat.lift < 0);
      seen.add(`${pose.lift}/${pose.travel}`);
    }
    expect([...seen]).toEqual(['0/0', '26/0.5', '0/1']);
  });

  it('범위 밖이거나 숫자가 아닌 진행은 0~1로 보정한다', () => {
    expect(shiftPose(-3, false)).toEqual(shiftPose(0, false));
    expect(shiftPose(7, false)).toEqual(shiftPose(1, false));
    expect(shiftPose(Number.NaN, false)).toEqual(shiftPose(0, false));
  });
});

describe('움직임 폴더 (motion/)', () => {
  it('three.js 와 React 를 부르지 않는다', () => {
    expect(motionFiles.length).toBeGreaterThan(0);
    for (const name of motionFiles) expect(readMotion(name), name).not.toMatch(/from\s+['"](three|react)/);
  });
});
