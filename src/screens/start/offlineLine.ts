// 시작 화면 아래 상태줄의 오프라인 한 줄 (설계서 5.1·8.1). 버전은 위 줄에 따로 보이므로 여기에는 넣지 않는다.
// (설정 '자료' 탭의 한 줄은 updateStore.offlineLine 이 그대로 맡는다.)
import type { OfflineState } from '../../state/updateStore';
import type { StatusLine } from './soundLine';

export function startOfflineLine(state: OfflineState): StatusLine & { ready: boolean } {
  switch (state) {
    case 'ready':
      return { head: '오프라인 준비됨', detail: '인터넷 없이도 수업해요', ready: true };
    case 'preparing':
      return { head: '오프라인 준비 중', detail: '잠시만요', ready: false };
    case 'unsupported':
      return { head: '오프라인 쓸 수 없음', detail: '이 브라우저는 오프라인을 지원하지 않아요', ready: false };
    default:
      return { head: '오프라인 확인 중', detail: '잠시만요', ready: false };
  }
}
