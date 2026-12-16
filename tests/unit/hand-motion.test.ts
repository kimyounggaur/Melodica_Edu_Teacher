import { describe, expect, it } from 'vitest';
import { BADGE_GAP, BADGE_RADIUS_RATIO, FINGER_LABEL_SIZE, badgeSize } from '../../src/draw/hand/FingerBadge';
import { LIFT_HEIGHT, MOVEMENT_STAGES, movementPose } from '../../src/draw/hand/movementPose';

// 손 그림의 순수한 부분 (설계서 4.4·4.7·5.5, N3-2): 번호표 크기와 손자리 이동의 한 장면.

describe('번호표 크기 (4.4: 글자 max(32, 30 ÷ 그림 배율), 반지름 = 글자 × 0.82)', () => {
  it('넓은 배치(배율 1.000)는 글자 32, 반지름 26.24 — 설계서의 "32일 때 26"', () => {
    const size = badgeSize(1);
    expect(size.font).toBe(32);
    expect(size.radius).toBeCloseTo(26.24, 10);
    expect(Math.round(size.radius)).toBe(26);
  });

  it('그림이 줄면 무대에서 30을 지키도록 글자를 키운다 (배율 0.855·0.854)', () => {
    for (const scale of [0.855, 0.854]) {
      const size = badgeSize(scale);
      expect(size.font).toBeCloseTo(30 / scale, 10);
      expect(size.font * scale).toBeGreaterThanOrEqual(30 - 1e-9);
      expect(size.radius).toBeCloseTo(size.font * 0.82, 10);
    }
    expect(badgeSize(0.855).font).toBeCloseTo(35.09, 2);
  });

  it('배율이 0.9375보다 커지면 기본 32가 남는다 (30 ÷ 0.9375 = 32)', () => {
    expect(badgeSize(0.9375).font).toBeCloseTo(32, 10);
    expect(badgeSize(0.96).font).toBe(32);
    expect(badgeSize(2).font).toBe(32);
    expect(badgeSize(0.9).font).toBeCloseTo(33.333, 3);
  });

  it('값을 설계서 그대로 둔다', () => {
    expect(FINGER_LABEL_SIZE).toBe(32);
    expect(BADGE_RADIUS_RATIO).toBe(0.82);
    expect(BADGE_GAP).toBe(22);
  });
});

/** 1.x(태그 v1.1.0 의 src/RightHandRigV2.tsx)의 진행도 → 장면 식. 옮긴 뒤에도 같은 값이 나오는지 견주는 기준이다. */
function legacyPose(progress: number) {
  const translation = Math.max(0, Math.min(1, (progress - 0.3) / 0.5));
  const liftProgress = progress < 0.15 ? 0 : progress < 0.3 ? (progress - 0.15) / 0.15 : progress < 0.8 ? 1 : (1 - progress) / 0.2;
  const lift = -22 * Math.max(0, Math.min(1, liftProgress));
  const phase = progress < 0.15 ? 'release' : progress < 0.3 ? 'lift' : progress < 0.8 ? 'translate' : progress < 1 ? 'settle' : 'ready';
  return { translation, lift, phase };
}

describe('손자리 이동: 모션 줄이기가 꺼져 있으면 1.x 와 같다', () => {
  it('진행도 0~1 전 구간에서 1.x 식과 같은 값을 낸다', () => {
    for (let i = 0; i <= 1000; i += 1) {
      const progress = i / 1000;
      const expected = legacyPose(progress);
      const actual = movementPose(progress, false);
      expect(actual.translation, `진행도 ${progress}: 가로 이동`).toBeCloseTo(expected.translation, 12);
      expect(actual.lift, `진행도 ${progress}: 든 높이`).toBeCloseTo(expected.lift, 12);
      expect(actual.phase, `진행도 ${progress}: 단계`).toBe(expected.phase);
    }
  });

  it('구간 경계: 떼기 0.15 · 들기 0.3 · 이동 0.8 · 준비 1', () => {
    expect(MOVEMENT_STAGES).toEqual({ lift: 0.15, translate: 0.3, settle: 0.8 });
    expect(movementPose(0.1499, false).phase).toBe('release');
    expect(movementPose(0.15, false).phase).toBe('lift');
    expect(movementPose(0.2999, false).phase).toBe('lift');
    expect(movementPose(0.3, false).phase).toBe('translate');
    expect(movementPose(0.7999, false).phase).toBe('translate');
    expect(movementPose(0.8, false).phase).toBe('settle');
    expect(movementPose(0.9999, false).phase).toBe('settle');
    expect(movementPose(1, false).phase).toBe('ready');
  });

  it('가장 높이 든 높이는 22, 가로 이동은 이동 구간(0.3~0.8)에서만 일어난다', () => {
    expect(LIFT_HEIGHT).toBe(22);
    expect(movementPose(0.3, false)).toMatchObject({ translation: 0, lift: -22 });
    expect(movementPose(0.55, false).translation).toBeCloseTo(0.5, 12);
    expect(movementPose(0.55, false).lift).toBe(-22);
    expect(movementPose(0.8, false)).toMatchObject({ translation: 1, lift: -22 });
    expect(movementPose(0, false)).toMatchObject({ translation: 0, lift: 0, position: 'from' });
    expect(movementPose(1, false)).toMatchObject({ translation: 1, lift: 0, position: 'to' });
  });

  it('새 손자리는 0.8(준비)부터 켜진다: 이동 중에 손 번호만 먼저 바뀌지 않는다 (5.7)', () => {
    expect(movementPose(0.7999, false).position).toBe('from');
    expect(movementPose(0.8, false).position).toBe('to');
    expect(movementPose(0.7999, true).position).toBe('from');
    expect(movementPose(0.8, true).position).toBe('to');
  });

  it('범위 밖·숫자 아님은 0~1로 보정한다', () => {
    expect(movementPose(-3, false)).toEqual(movementPose(0, false));
    expect(movementPose(7, false)).toEqual(movementPose(1, false));
    expect(movementPose(Number.NaN, false)).toEqual(movementPose(0, false));
    expect(movementPose(Number.POSITIVE_INFINITY, true)).toEqual(movementPose(0, true));
  });
});

describe('손자리 이동: 모션 줄이기는 출발·중간·도착 세 장의 정지 그림 (4.7)', () => {
  it('세 장뿐이다: 출발(건반 위) · 중간(든 채 두 자리 한가운데) · 도착(새 자리)', () => {
    const seen = new Set<string>();
    for (let i = 0; i <= 1000; i += 1) {
      const pose = movementPose(i / 1000, true);
      seen.add(JSON.stringify(pose));
    }
    expect(seen.size).toBe(3);
    expect(movementPose(0, true)).toEqual({ translation: 0, lift: 0, phase: 'ready', position: 'from' });
    expect(movementPose(0.55, true)).toEqual({ translation: 0.5, lift: -22, phase: 'translate', position: 'from' });
    expect(movementPose(1, true)).toEqual({ translation: 1, lift: 0, phase: 'ready', position: 'to' });
  });

  it('장면이 바뀌는 곳은 0.3 과 0.8 이다', () => {
    expect(movementPose(0.2999, true)).toEqual(movementPose(0, true));
    expect(movementPose(0.3, true)).toEqual(movementPose(0.55, true));
    expect(movementPose(0.7999, true)).toEqual(movementPose(0.55, true));
    expect(movementPose(0.8, true)).toEqual(movementPose(1, true));
  });

  it('단계별 보기의 네 단계(진행도 0·0.22·0.6·0.93)는 출발·출발·중간·도착이다', () => {
    const steps = [0, 0.22, 0.6, 0.93].map((progress) => movementPose(progress, true));
    expect(steps.map((pose) => pose.translation)).toEqual([0, 0, 0.5, 1]);
    expect(steps.map((pose) => pose.lift)).toEqual([0, 0, -22, 0]);
  });
});
