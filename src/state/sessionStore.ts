// 수업 위치 저장소 (설계서 3.6·7.4): 마지막 차시와, 차시별로 마지막에 고른 연습·음·음 쌍·손자리·옥타브·구간.
// 저장 키 melodica.v2.session, persist 버전 2. 설정 저장소와 같은 방식으로 첫 실행 때 1.x 값을 옮기고, 1.x 키는 지우지 않는다.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { LessonId } from '../content/schema';
import { FIRST_LESSON, mergePerLesson, readSession, type PerLesson, type SessionData } from '../storage/shapes';
import { readV1, type V1Session } from '../storage/v1Import';

export type { PerLesson, SessionData };
export const SESSION_KEY = 'melodica.v2.session';

type SessionState = SessionData & {
  /** 마지막 차시를 기록한다 */
  setLesson: (id: LessonId) => void;
  /** 그 차시의 마지막 선택을 바꾼다. 값이 undefined 면 그 항목을 지우고, 모양이 틀린 값은 무시한다 */
  setPerLesson: (id: LessonId, patch: Partial<PerLesson>) => void;
  reset: () => void;
};

/** 1.x 의 { lessonId, position } 을 2.0 모양으로. 손자리는 마지막 차시의 것으로 옮긴다 */
export function sessionFromV1(v1: V1Session | null): SessionData | null {
  if (!v1) return null;
  return { lessonId: v1.lessonId, perLesson: v1.position ? { [v1.lessonId]: { position: v1.position } } : {} };
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      lessonId: FIRST_LESSON,
      perLesson: {},
      setLesson: (lessonId) => set({ lessonId }),
      setPerLesson: (id, patch) =>
        set((s) => ({ perLesson: { ...s.perLesson, [id]: mergePerLesson(s.perLesson[id], patch) } })),
      reset: () => set({ lessonId: FIRST_LESSON, perLesson: {} }),
    }),
    {
      name: SESSION_KEY,
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ lessonId, perLesson }) => ({ lessonId, perLesson }),
      // 2.0 저장값이 있으면 그것(모양이 틀린 항목만 버림), 없으면(첫 실행) 1.x 값을 옮긴다
      merge: (persisted, current) => ({
        ...current,
        ...(readSession(persisted, false) ?? sessionFromV1(readV1(localStorage).session) ?? {}),
      }),
    },
  ),
);
