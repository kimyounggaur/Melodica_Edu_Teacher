// 손자리 이동의 단계 (설계서 5.7 9차시 · 4.7, 원 설계서 15.2·18.6-6, N5-4).
// "한 단계 앞으로"(단계별 보기)와 재생(쉬는 박 동안의 cue)이 같은 단계 이름·같은 손 진행값을 쓰도록 한 곳에 모은 순수 함수들이다:
// 단계 목록의 강조와 손 그림의 장면은 모두 shiftSceneOf 한 곳에서 나온다("둘은 같은 상태 데이터를 씁니다").
// 손 그림(draw/hand)은 모르는 쪽이라서, 손 그림의 단계 경계와 같아야 하는 값은 시험(shift-model.test.ts)이 맞춰 본다.
import type { Piece, Position } from './domain';
import { POSITION_NAME } from './positionName';

/** 단계 이름 (5.7): 지금 패널의 단계 목록이 이 차례로 놓인다. 맨 끝 '완료'는 새 손자리에 손이 놓인 모습이다 */
export const SHIFT_STEP_NAMES = ['떼기', '들기', '이동', '준비', '완료'] as const;
export type ShiftStep = 0 | 1 | 2 | 3 | 4;
/** 마지막 단계(완료) */
export const SHIFT_LAST = 4;

/** 재생 프레임이 알려 주는 이동 중의 단계(0~3)와 그 단계 안의 진행(0~1). 엔진의 PlaybackFrame.cue 와 같은 모양이다 */
export type ShiftCue = { step: 0 | 1 | 2 | 3; progress: number };

/** 손자리를 옮기는 길: 출발 손자리와 도착 손자리 */
export type ShiftRoute = { from: Position; to: Position };
export const DEFAULT_ROUTE: ShiftRoute = { from: 'c-position', to: 'f-position' };

/** 이 곡의 손자리 이동. 곡의 첫 이동(cue)이 정하고, 없으면 도 자리 → 파 자리 */
export function routeOf(piece: Piece): ShiftRoute {
  const cue = piece.cues?.[0];
  return cue ? { from: cue.from, to: cue.to } : DEFAULT_ROUTE;
}

/**
 * 지금 패널의 큰 자리 글을 두 토막으로: ["도 자리", "→ 파 자리"]. 칸이 좁으면 토막 사이에서 줄이 바뀌고, 한 줄에 들어가면 한 줄이다
 * (낱말 사이에서 줄이 바뀌어 "도 자리 → 파" / "자리"가 되지 않게 토막은 쪼개지 않는다)
 */
export const routeParts = (route: ShiftRoute): [string, string] => [POSITION_NAME[route.from], `→ ${POSITION_NAME[route.to]}`];

/** "도 자리 → 파 자리": 두 토막을 공백으로 이은 글 */
export const routeText = (route: ShiftRoute): string => routeParts(route).join(' ');

/**
 * 단계별 보기에서 손이 가 있는 진행값(0~1): 1.x 와 같은 값이다 — 떼기 0 · 들기 0.22 · 이동 0.6 · 준비 0.93.
 * 완료는 움직임이 없고 도착 손자리다. 처음(단계 없음)도 움직임이 없고 출발 손자리다.
 */
export const STEP_PROGRESS = [0, 0.22, 0.6, 0.93] as const;

/**
 * 재생 중 손 진행값의 단계 경계: 떼기 [0, .15) · 들기 [.15, .3) · 이동 [.3, .8) · 준비 [.8, 1] — 손 그림의 MOVEMENT_STAGES 와 같다.
 * 재생은 쉬는 박을 시간으로 떼기 10% · 들기 20% · 이동 50% · 준비 20%로 나누고(4.7, 엔진의 cueAt), 각 단계 안의 진행을
 * 이 경계 사이에 옮겨 손 진행값으로 쓴다. 그래서 단계 목록의 강조와 손 모양이 같은 순간에 같은 단계를 가리킨다.
 */
export const STAGE_EDGES = [0, 0.15, 0.3, 0.8, 1] as const;

const clamp01 = (value: number): number => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

/** 재생 중의 손 진행값(0~1): 단계 안의 진행을 그 단계의 손 진행 구간에 옮긴다 */
export function cueProgressOf(cue: ShiftCue): number {
  const start = STAGE_EDGES[cue.step];
  const end = STAGE_EDGES[cue.step + 1];
  return start + (end - start) * clamp01(cue.progress);
}

/** 한 단계 앞으로: 처음(null)에서는 떼기, 끝(완료)에서는 그대로 */
export const nextStep = (step: ShiftStep | null): ShiftStep => (step === null ? 0 : (Math.min(SHIFT_LAST, step + 1) as ShiftStep));

/** 손 그림에 줄 이동: 출발·도착 손자리와 진행값(1.x 의 movement 속성과 같은 모양) */
export type ShiftMovement = { from: Position; to: Position; progress: number };

/** 이 순간의 입력: 단계 목록과 손 그림이 같은 값에서 장면을 만든다 */
export type ShiftInput = {
  /** 재생 중인가(예비박·재생·일시정지). 아니면 단계별 보기다 */
  running: boolean;
  /** 재생 프레임이 가리키는 손자리: 곡이 정한 손자리로, 이동이 끝난 뒤에 도착 손자리가 된다 */
  position: Position;
  /** 재생 프레임이 알려 주는 이동 중의 단계. 이동 중이 아니면 null */
  cue: ShiftCue | null;
  /** 단계별 보기의 단계. 처음이면 null */
  step: ShiftStep | null;
};

/** 이 순간의 화면 장면 */
export type ShiftScene = {
  /** 단계 목록에서 강조할 단계. 없으면 null */
  step: ShiftStep | null;
  /** 손이 놓인(활성) 손자리. 이동 중에는 출발 손자리다: 새 손자리는 '준비'가 끝났을 때 켜진다(번호만 먼저 바뀌지 않는다) */
  position: Position;
  /** 손이 움직이는 중이면 그 이동, 놓여 있으면 null */
  movement: ShiftMovement | null;
};

/**
 * 장면 하나. 재생 중에는 프레임이 정하고, 아니면 단계별 보기의 단계가 정한다:
 *  · 재생·이동 중(cue): 그 단계, 손은 cue 의 진행값
 *  · 재생·이동 밖: 손은 곡의 손자리에 놓여 있고, 도착 손자리이면 완료, 아니면 단계 없음
 *  · 단계별 보기: 처음(null)·완료(4)는 놓여 있고, 0~3 은 1.x 의 진행값으로 움직이는 중이다
 */
export function shiftSceneOf(input: ShiftInput, route: ShiftRoute): ShiftScene {
  const { from, to } = route;
  if (input.running) {
    if (input.cue) return { step: input.cue.step, position: from, movement: { from, to, progress: cueProgressOf(input.cue) } };
    return { step: input.position === to ? SHIFT_LAST : null, position: input.position, movement: null };
  }
  const { step } = input;
  if (step === null) return { step, position: from, movement: null };
  if (step === SHIFT_LAST) return { step, position: to, movement: null };
  return { step, position: from, movement: { from, to, progress: STEP_PROGRESS[step] } };
}

/**
 * 재생이 멈춘 뒤의 단계 (원 설계서 18.6-6): 멈추기 직전 프레임에서 '준비'가 이미 끝나 도착 손자리가 켜졌으면 도착 손자리에 남고(완료),
 * 그 전이면 이동 시작 직전의 출발 손자리 준비 모양으로 돌아간다(단계 없음). 가까운 손자리를 임의로 추정하지 않는다.
 */
export function heldStepOf(last: Pick<ShiftInput, 'position' | 'cue'>, route: ShiftRoute): ShiftStep | null {
  return last.cue === null && last.position === route.to ? SHIFT_LAST : null;
}
