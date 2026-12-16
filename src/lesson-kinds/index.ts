// 차시 유형별 화면 (설계서 5.7, N5). 수업 화면의 틀(LessonScreen·카드들)은 유형을 모르고, 유형마다 다른 조작은 여기서 받아 간다.
// 한 유형이 채우는 자리(없으면 비어 있다):
//  · Center            가운데 큰 카드(없으면 건반 카드): 숨·박 판 등
//  · ScoreControls     악보 카드 머리말 이름 오른쪽의 조작: 연습 고르기 · 음 쌍 바꾸기 · 구간 칩
//  · KeyboardControls  건반 카드 머리말 오른쪽의 조작들
//  · Chips             음 칩 줄(지금 패널 5행 · 정보 띠 셋째 칸)
//  · Steps             단계 목록과 그 조작(지금 패널 음 정보와 수행 지시 사이 · 정보 띠 셋째 칸): 손자리 이동
//  · Hand              건반 위의 손 층(없으면 기본 손 층): 손자리 이동은 출발·도착 윤곽과 단계에 따른 움직임
import type { ComponentType } from 'react';
import type { LessonKind } from '../content';
import type { HandLayerProps } from '../draw/hand/HandLayer';
import type { LessonView } from '../screens/lesson/lessonView';
import { breathScreen } from './breath';
import { exploreScreen } from './explore';
import { pairsScreen } from './pairs';
import { pieceScreen } from './piece';
import { shiftScreen } from './shift';

export type KindProps = { view: LessonView };
export type KindScreen = {
  Center?: ComponentType<KindProps>;
  ScoreControls?: ComponentType<KindProps>;
  KeyboardControls?: ComponentType<KindProps>;
  Chips?: ComponentType<KindProps>;
  Steps?: ComponentType<KindProps>;
  /** `base` 는 건반 카드가 만든 기본 손 층 값이다. 이 유형이 그 위에 더하거나 바꿔서 그린다 */
  Hand?: ComponentType<KindProps & { base: HandLayerProps }>;
};

const SCREENS: Partial<Record<LessonKind, KindScreen>> = {
  explore: exploreScreen,
  breath: breathScreen,
  pairs: pairsScreen,
  shift: shiftScreen,
  piece: pieceScreen,
  review: pieceScreen,
};

const EMPTY: KindScreen = {};

/** 이 유형의 화면 조각. 아직 만들지 않은 유형은 비어 있다 */
export const kindScreenOf = (kind: LessonKind): KindScreen => SCREENS[kind] ?? EMPTY;
