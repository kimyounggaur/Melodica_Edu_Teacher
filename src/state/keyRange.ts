// 건반이 보여 주는 범위 (설계서 5.5·6.4). 순수 함수만 둔다 — 화면도 저장소도 모른다.
import type { KeyRange } from '../input/commands';
import { pitchName } from '../music/domain';
import type { Octave } from '../storage/shapes';

/** 기본 범위의 낮은 도: 도(C4) */
export const BASE_LOW = 60;

/** 옥타브(낮게 −1 · 기본 0 · 높게 +1)가 정하는 범위: 낮은 도 ~ 한 옥타브 위 도. 기본은 C4~C5, 낮게 C3~C4, 높게 C5~C6 */
export const octaveRange = (octave: Octave): KeyRange => {
  const low = BASE_LOW + octave * 12;
  return { low, high: low + 12 };
};

/**
 * 지금 보이는 범위. 범위 밖의 음을 눌러서 옮겨 간 곳(shownLow)이 있으면 그곳, 없으면 옥타브가 정한 범위다(6.4).
 * 옮겨 가도 옥타브 설정은 바뀌지 않는다 — 숫자키 Shift+2 한 번으로 "높게"가 저장되지 않게.
 */
export const visibleRangeOf = (octave: Octave, shownLow: number | null): KeyRange =>
  shownLow === null ? octaveRange(octave) : { low: shownLow, high: shownLow + 12 };

/** 건반 카드 머리말: "확대 보기 · 도(C4)~높은 도(C5)" (옥타브를 바꾸면 함께 바뀐다, 원 설계서 13.1) */
export const rangeTitle = (range: KeyRange): string =>
  `확대 보기 · 도(${pitchName(range.low)})~높은 도(${pitchName(range.high)})`;

/** 실제 악기 음역 밖의 음을 눌렀을 때의 알림 (5.5) */
export const OUTSIDE_INSTRUMENT_NOTICE = '실제 악기 음역 밖의 음이에요';

/** 설정한 악기 음역 밖의 음인가. 음역을 정하지 않았거나(null) 한쪽만 정했으면 검사하지 않는다(6.5) */
export const outsideInstrument = (midi: number, low: number | null, high: number | null): boolean =>
  low !== null && high !== null && (midi < low || midi > high);
