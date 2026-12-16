// 오프라인 준비와 새 버전 알림 상태 (설계서 8.2). 저장하지 않는다 — 브라우저의 서비스 워커가 진짜 상태이고, 이 저장소는 화면에 알리는 창구다.
import { create } from 'zustand';

/** unsupported: 이 브라우저는 서비스 워커를 못 씀 · checking: 확인 중 · preparing: 자료를 받는 중 · ready: 이 컴퓨터에 준비됨 */
export type OfflineState = 'unsupported' | 'checking' | 'preparing' | 'ready';

type UpdateState = {
  offline: OfflineState;
  /** 새 버전이 받아져 기다리는 중(시작 화면에서만 알림) */
  needRefresh: boolean;
  /** 이번 방문에서 '다음에'를 눌렀다 */
  dismissed: boolean;
  /** '지금 적용': 기다리던 새 서비스 워커를 넘겨받고 새로고침. register.ts 가 채운다 */
  applyUpdate: () => void;
  setOffline: (offline: OfflineState) => void;
  setNeedRefresh: (needRefresh: boolean) => void;
  dismiss: () => void;
  setApplier: (applyUpdate: () => void) => void;
};

export const useUpdate = create<UpdateState>()((set) => ({
  offline: 'checking',
  needRefresh: false,
  dismissed: false,
  applyUpdate: () => undefined,
  setOffline: (offline) => set({ offline }),
  setNeedRefresh: (needRefresh) => set({ needRefresh }),
  dismiss: () => set({ dismissed: true }),
  setApplier: (applyUpdate) => set({ applyUpdate }),
}));

/** 상태를 한 줄로 (시작 화면 상태 카드와 설정 '자료' 탭) */
export function offlineLine(state: OfflineState, version: string): string {
  switch (state) {
    case 'ready': return `이 컴퓨터에 준비됨 · ${version}`;
    case 'preparing': return '준비 중';
    case 'unsupported': return '이 브라우저는 오프라인을 지원하지 않아요';
    default: return '확인 중';
  }
}
