// 손자리 이동의 한 장면 (3D 손 모션 설계서 5.6): 손 진행값(0~1) → 든 높이 · 가로로 간 비율 · 느슨함 · 번호표가 따를 손자리.
// 진행값과 단계 경계는 단계 목록·2D 손과 같은 것이다(music/shiftModel 의 STAGE_EDGES: 떼기 0.15 · 들기 0.3 · 이동 0.8 · 준비 1).
import { STAGE_EDGES } from '../../../music/shiftModel';
import { clamp01 } from '../hand3dModel';
import { PROFILE } from './profile';
import { ease } from './stroke';

export type ShiftPose = {
  /** 건반 위로 든 높이(mm) */
  lift: number;
  /** 출발 손자리(0)에서 도착 손자리(1)까지 가로로 간 비율 */
  travel: number;
  /** 든 손의 느슨함: 0 ~ PROFILE.shiftRelax */
  relax: number;
  /** 번호표가 따를 손자리. '준비'가 시작될 때(0.8) 도착 손자리로 바뀐다 */
  numbering: 'from' | 'to';
};

const [, RELEASED, LIFTED, MOVED] = STAGE_EDGES;

/** 모션 줄이기이면 2D 손과 같은 정지 그림 세 장이다: 출발 · 두 손자리 한가운데에서 든 모양 · 도착 */
export function shiftPose(progress: number, reduced: boolean): ShiftPose {
  const p = clamp01(Number.isFinite(progress) ? progress : 0);
  const { shiftReleaseMm, shiftLiftMm, shiftArcMm, shiftRelax } = PROFILE;
  const pose = (lift: number, travel: number): ShiftPose => ({
    lift,
    travel,
    relax: shiftRelax * clamp01(lift / shiftLiftMm),
    numbering: p >= MOVED ? 'to' : 'from',
  });
  if (reduced) return p < LIFTED ? pose(0, 0) : p < MOVED ? pose(shiftLiftMm, 0.5) : pose(0, 1);
  if (p < RELEASED) return pose(shiftReleaseMm * ease(p / RELEASED), 0);
  if (p < LIFTED) return pose(shiftReleaseMm + (shiftLiftMm - shiftReleaseMm) * ease((p - RELEASED) / (LIFTED - RELEASED)), 0);
  if (p < MOVED) {
    const k = (p - LIFTED) / (MOVED - LIFTED);
    return pose(shiftLiftMm + shiftArcMm * Math.sin(Math.PI * k), ease(k));
  }
  return pose(shiftLiftMm * (1 - ease((p - MOVED) / (1 - MOVED))), 1);
}
