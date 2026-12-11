import { createContext, useContext } from 'react';
import type { LayoutKind } from './geometry';

/**
 * 무대 안의 화면이 알아야 하는 것: 무대 폭, 배치, 화면 배율, 무대 요소 자체.
 * `container`는 대화상자·펼침 메뉴를 무대 안에 그리기 위한 자리다(설계서 4.8: 다른 영역 위에 뜨는 것은 이 둘뿐이고,
 * 무대와 함께 줄고 커져야 글자 크기 규칙이 그대로 맞는다). 무대가 처음 그려지는 순간에는 아직 null일 수 있다.
 */
export type StageInfo = { width: number; layout: LayoutKind; scale: number; container: HTMLElement | null };

export const StageContext = createContext<StageInfo | null>(null);

/** 무대 안에서만 쓴다. 무대 밖에서 부르면 바로 알 수 있게 오류를 낸다. */
export function useStage(): StageInfo {
  const info = useContext(StageContext);
  if (!info) throw new Error('useStage는 <Stage> 안에서만 쓸 수 있어요');
  return info;
}
