// 모션 줄이기 (설계서 4.7·7.4): 설정 '움직임'과 운영체제의 "움직임 줄이기"를 합쳐 화면에 알린다. 판단은 motion.ts.
import { useSyncExternalStore } from 'react';
import { reducesMotion } from './motion';
import { useSettings } from './settingsStore';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(notify: () => void): () => void {
  const query = window.matchMedia(QUERY);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
}
const readSystem = () => window.matchMedia(QUERY).matches;

export function useReducedMotion(): boolean {
  const motion = useSettings((s) => s.motion);
  const system = useSyncExternalStore(subscribe, readSystem, () => false);
  return reducesMotion(motion, system);
}
