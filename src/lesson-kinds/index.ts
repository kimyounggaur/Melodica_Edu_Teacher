// 차시 유형별 화면 (설계서 5.7, N5). 수업 화면의 틀(LessonScreen·카드들)은 유형을 모르고, 유형마다 다른 조작은 여기서 받아 간다.
// 한 유형이 채우는 자리(없으면 비어 있다):
//  · KeyboardControls  건반 카드 머리말 오른쪽의 조작들
//  · Chips             음 칩 줄(지금 패널 5행 · 정보 띠 셋째 칸)
import type { ComponentType } from 'react';
import type { LessonKind } from '../content';
import type { LessonView } from '../screens/lesson/lessonView';
import { exploreScreen } from './explore';

export type KindProps = { view: LessonView };
export type KindScreen = {
  KeyboardControls?: ComponentType<KindProps>;
  Chips?: ComponentType<KindProps>;
};

const SCREENS: Partial<Record<LessonKind, KindScreen>> = {
  explore: exploreScreen,
};

const EMPTY: KindScreen = {};

/** 이 유형의 화면 조각. 아직 만들지 않은 유형은 비어 있다 */
export const kindScreenOf = (kind: LessonKind): KindScreen => SCREENS[kind] ?? EMPTY;
