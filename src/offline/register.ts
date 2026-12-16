// 서비스 워커 등록 (설계서 8.1·8.2). 첫 방문 때 자료를 미리 받고, 새 버전은 기다리게 두었다가 시작 화면에서 묻는다.
// 개발 서버에서는 등록하지 않는다(빌드한 앱에서만). 서비스 워커를 못 쓰는 브라우저는 "지원 안 함"으로 알린다.
import { registerSW } from 'virtual:pwa-register';
import { useUpdate } from '../state/updateStore';

export function registerOffline(): void {
  const update = useUpdate.getState();
  if (!('serviceWorker' in navigator)) return update.setOffline('unsupported');
  if (!import.meta.env.PROD) return update.setOffline('unsupported');
  update.setOffline('preparing');
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh: () => useUpdate.getState().setNeedRefresh(true),
    onOfflineReady: () => useUpdate.getState().setOffline('ready'),
    onRegisterError: () => useUpdate.getState().setOffline('unsupported'),
  });
  // '지금 적용': 기다리던 새 서비스 워커에게 넘겨받으라고 알리고, 넘겨받는 순간 새로고침한다(새로고침은 직접 건다)
  useUpdate.getState().setApplier(() => {
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
    void updateSW(false);
  });
  // 이미 준비돼 있던 방문(두 번째부터)은 onOfflineReady 가 다시 오지 않으므로, 서비스 워커가 쥐고 있는지 직접 본다
  void navigator.serviceWorker.ready.then(() => useUpdate.getState().setOffline('ready'));
}
