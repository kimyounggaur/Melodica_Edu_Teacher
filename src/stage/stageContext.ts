import { createContext, useContext } from 'react';
import type { LayoutKind } from './geometry';

/** 무대 안의 화면이 알아야 하는 것: 무대 폭, 배치, 화면 배율 */
export type StageInfo = { width: number; layout: LayoutKind; scale: number };

export const StageContext = createContext<StageInfo | null>(null);

/** 무대 안에서만 쓴다. 무대 밖에서 부르면 바로 알 수 있게 오류를 낸다. */
export function useStage(): StageInfo {
  const info = useContext(StageContext);
  if (!info) throw new Error('useStage는 <Stage> 안에서만 쓸 수 있어요');
  return info;
}
