// 모션 줄이기 판단 (설계서 4.7·7.4). 설정 '움직임'이 reduce 면 줄이고, full 이면 줄이지 않고, system(기본)이면 운영체제 설정을 따른다.
// 순수 함수만 둔다 — 화면(useReducedMotion)이 운영체제 설정을 읽어 여기에 넘긴다.
import type { Settings } from './settingsStore';

/** 줄여야 하는가: 설정과 운영체제 설정에서 정한다 */
export const reducesMotion = (motion: Settings['motion'], systemReduces: boolean): boolean =>
  motion === 'reduce' || (motion === 'system' && systemReduces);
