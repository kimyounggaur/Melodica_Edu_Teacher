// 관찰 기록 저장소 (설계서 3.6·7.4): "L05:음 위치" 같은 키에 네 단계 값(미확인·혼자 가능·힌트로 가능·다시 연습).
// 저장 키 melodica.v2.observations, persist 버전 2. 첫 실행 때 1.x 값을 옮기고(형식이 틀린 항목은 버림), 1.x 키는 지우지 않는다.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { LessonId } from '../content/schema';
import {
  isObj, isObservation, isObservationKey, readObservations, type Observation, type ObservationData,
} from '../storage/shapes';
import { readV1 } from '../storage/v1Import';

export { OBSERVATION_VALUES } from '../storage/shapes';
export type { Observation, ObservationData };
export const OBSERVATIONS_KEY = 'melodica.v2.observations';

/** "L05:음 위치" 처럼 차시와 관찰 항목 이름을 이은 키 */
export const observationKey = (lessonId: LessonId, label: string): string => `${lessonId}:${label}`;

type ObservationState = {
  items: ObservationData;
  /** 키나 값의 모양이 틀리면 무시한다 */
  set: (key: string, value: Observation) => void;
  clear: () => void;
};

export const useObservations = create<ObservationState>()(
  persist(
    (set) => ({
      items: {},
      set: (key, value) => {
        if (!isObservationKey(key) || !isObservation(value)) return;
        set((s) => ({ items: { ...s.items, [key]: value } }));
      },
      clear: () => set({ items: {} }),
    }),
    {
      name: OBSERVATIONS_KEY,
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ items }) => ({ items }),
      merge: (persisted, current) => {
        const own = isObj(persisted) ? readObservations(persisted.items, false) : null;
        return { ...current, items: own ?? readV1(localStorage).observations };
      },
    },
  ),
);
