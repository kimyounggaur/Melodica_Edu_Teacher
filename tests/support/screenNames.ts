// 화면 이름과 차시 목록 (설계서 9.2, 7.2). 브라우저 도구를 불러오지 않아 단위 테스트에서도 쓴다.
export const SCREEN_NAMES = ['start', 'explore', 'breath', 'pairs', 'shift', 'piece', 'review', 'check', 'contents', 'settings', 'memo'] as const;
export type ScreenName = (typeof SCREEN_NAMES)[number];

/** 조작 수·아이콘만 있는 버튼(C1)을 재는 화면. 시작·목차·설정·메모는 해당 없음 */
export const C1_SCREENS: readonly ScreenName[] = ['explore', 'breath', 'pairs', 'shift', 'piece', 'review', 'check'];

export const LESSON_IDS = ['L01', 'L02', 'L03', 'L04', 'L05', 'L06', 'L07', 'L08', 'L09', 'L10', 'L11', 'L12'] as const;
export type LessonId = (typeof LESSON_IDS)[number];

/** 차시 유형별 차시 (설계서 7.2) */
export const KIND_LESSONS = {
  explore: ['L01', 'L02', 'L05', 'L06', 'L07'],
  breath: ['L03', 'L04'],
  pairs: ['L08'],
  shift: ['L09'],
  piece: ['L10', 'L11'],
  review: ['L12'],
} as const satisfies Record<string, readonly LessonId[]>;

/** 연습이 있는 차시와 연습 곡 이름 (설계서 7.2, 1.x content.ts) */
export const PRACTICES: Partial<Record<LessonId, readonly string[]>> = {
  L03: ['long2', 'long4'],
  L04: ['tongue4', 'rest4', 'long4', 'tie-demo'],
  L10: ['wb-exercise-steps-01', 'rhythm-a', 'rhythm-b', 'rhythm-c'],
  L11: ['wb-exercise-high-02', 'tie-demo'],
  L12: ['wb-exercise-steps-01', 'wb-exercise-high-02', 'rhythm-a', 'tie-demo'],
};

/** 8차시의 음 쌍 일곱 개 (도↔레 … 시↔높은 도) */
export const PAIR_IDS = ['pair-cd', 'pair-de', 'pair-ef', 'pair-fg', 'pair-ga', 'pair-ab', 'pair-bc'] as const;

/** 설정 대화상자의 탭 다섯 개 (5.10) */
export const SETTINGS_TABS = ['tab-display', 'tab-sound', 'tab-input', 'tab-instrument', 'tab-data'] as const;
