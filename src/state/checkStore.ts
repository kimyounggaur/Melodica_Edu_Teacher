// 확인 화면의 상태 (설계서 3.6·5.8): 지금 문제 번호, 정답을 공개한 문제, 문제마다 선생님이 표시한 답("고른 답").
//  · 저장하지 않는다. 새로고침하면 사라지고, 차시를 열 때마다(lessonStore.enterLesson) 처음으로 돌아간다.
//  · "문제 번호와 공개 상태는 그 차시에 머무는 동안 기억합니다"(5.8): 확인 → 다른 활동 → 확인으로 돌아와도 그대로다.
//  · 문제는 `CheckItem.key`로 알아본다. 표시한 답은 선택지 번호(선택형) 또는 건반 MIDI(Q01)다.
import { create } from 'zustand';

type CheckState = {
  /** 지금 문제 번호(0부터) */
  index: number;
  /** 정답을 공개한 문제 */
  revealed: Readonly<Record<string, true>>;
  /** 문제마다 표시한 답 */
  marks: Readonly<Record<string, readonly number[]>>;
  /** 문제 번호를 옮긴다. 0 ~ total−1 안으로 맞춘다 */
  go: (index: number, total: number) => void;
  /** 정답 보기 ↔ 정답 다시 가리기 */
  toggleReveal: (key: string) => void;
  /** 답을 표시하거나 지운다(이미 표시한 것을 다시 누르면 지운다). many 가 아니면 하나만 표시한다 */
  toggleMark: (key: string, value: number, many: boolean) => void;
  /** 처음으로: 차시를 열 때 */
  reset: () => void;
};

const FIRST = { index: 0, revealed: {}, marks: {} } as const;

export const useCheck = create<CheckState>()((set) => ({
  ...FIRST,
  go: (index, total) => set({ index: Math.max(0, Math.min(Math.max(0, total - 1), Math.trunc(index))) }),
  toggleReveal: (key) =>
    set((s) => {
      if (s.revealed[key]) {
        const { [key]: _removed, ...rest } = s.revealed;
        return { revealed: rest };
      }
      return { revealed: { ...s.revealed, [key]: true } };
    }),
  toggleMark: (key, value, many) =>
    set((s) => {
      const now = s.marks[key] ?? [];
      const next = now.includes(value) ? now.filter((v) => v !== value) : many ? [...now, value] : [value];
      return { marks: { ...s.marks, [key]: next } };
    }),
  reset: () => set({ ...FIRST }),
}));

/** 표시한 답이 없는 문제가 늘 같은 빈 배열을 돌려주게 해서, 구독하는 쪽이 헛되이 다시 그려지지 않게 한다 */
const NO_MARKS: readonly number[] = [];
export const selectMarks = (key: string) => (s: Pick<CheckState, 'marks'>): readonly number[] => s.marks[key] ?? NO_MARKS;
export const selectRevealed = (key: string) => (s: Pick<CheckState, 'revealed'>): boolean => s.revealed[key] === true;
