// 손자리 이동의 한 장면 (설계서 4.7·5.5, N3-2). 1.x 의 movement 속성(from, to, progress)을 그대로 쓴다.
// 손 그림(RightHandRig)이 화면 없이도 시험할 수 있게 진행도 → 장면을 순수 함수로 뺐다.

/** 손을 들어 올리는 높이 (손 그림 단위, 위쪽이 음수) */
export const LIFT_HEIGHT = 22;

/** 이동 구간: 떼기 [0, 0.15) · 들기 [0.15, 0.3) · 이동 [0.3, 0.8) · 준비 [0.8, 1) · 끝 1 (1.x 와 같은 값) */
export const MOVEMENT_STAGES = { lift: 0.15, translate: 0.3, settle: 0.8 } as const;

export type MovementPhase = 'release' | 'lift' | 'translate' | 'settle' | 'ready';

export type MovementPose = {
  /** 출발 자리(0)에서 도착 자리(1)까지 가로로 간 비율 */
  translation: number;
  /** 세로로 든 높이: 0 이면 건반 위, −22 이면 가장 높이 든 모양 */
  lift: number;
  /** 손 그림 그림자의 단계 */
  phase: MovementPhase;
  /** 손가락 모양을 정할 손자리: 도착 단계(0.8)부터 새 자리 */
  position: 'from' | 'to';
};

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

/**
 * 진행도(0~1)에 맞는 손 모양.
 * 모션 줄이기가 켜지면 움직임을 없애고 정지 그림 세 장만 보인다(설계서 4.7):
 * 출발(건반 위, 진행도 0.3 앞) · 중간(손을 든 채 두 자리 한가운데, 0.3~0.8) · 도착(새 자리, 0.8 이후).
 */
export function movementPose(rawProgress: number, reducedMotion: boolean): MovementPose {
  const progress = clamp01(Number.isFinite(rawProgress) ? rawProgress : 0);
  const position = progress >= MOVEMENT_STAGES.settle ? 'to' : 'from';
  if (reducedMotion) {
    if (progress < MOVEMENT_STAGES.translate) return { translation: 0, lift: 0, phase: 'ready', position };
    if (progress < MOVEMENT_STAGES.settle) return { translation: 0.5, lift: -LIFT_HEIGHT, phase: 'translate', position };
    return { translation: 1, lift: 0, phase: 'ready', position };
  }
  const translation = clamp01((progress - MOVEMENT_STAGES.translate) / (MOVEMENT_STAGES.settle - MOVEMENT_STAGES.translate));
  const liftProgress = progress < MOVEMENT_STAGES.lift
    ? 0
    : progress < MOVEMENT_STAGES.translate
      ? (progress - MOVEMENT_STAGES.lift) / (MOVEMENT_STAGES.translate - MOVEMENT_STAGES.lift)
      : progress < MOVEMENT_STAGES.settle
        ? 1
        : (1 - progress) / (1 - MOVEMENT_STAGES.settle);
  const phase: MovementPhase = progress < MOVEMENT_STAGES.lift
    ? 'release'
    : progress < MOVEMENT_STAGES.translate
      ? 'lift'
      : progress < MOVEMENT_STAGES.settle
        ? 'translate'
        : progress < 1
          ? 'settle'
          : 'ready';
  // `|| 0`: 건반 위에서는 -0 이 아니라 0 이다
  return { translation, lift: -LIFT_HEIGHT * clamp01(liftProgress) || 0, phase, position };
}
