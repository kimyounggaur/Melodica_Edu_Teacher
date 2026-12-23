// '지금 적용' (설계서 8.2). 배너가 떠 있어도 기다리는 서비스 워커가 이미 없을 수 있다:
// 다른 탭에서 먼저 적용했거나, 서비스 워커에 잡히지 않은 탭(강력 새로고침 뒤)이라 새 워커가 바로 넘어간 경우다.
// 그때는 알릴 상대도 새로 올 controllerchange 도 없으므로 바로 새로고침한다.

/** 넘겨받는 신호를 기다리는 시간. 지나면 그냥 새로고침한다(단추가 먹통으로 남지 않게) */
export const TAKEOVER_WAIT_MS = 4000;

export async function applyUpdate(container: ServiceWorkerContainer, reload: () => void): Promise<void> {
  let reloaded = false;
  const reloadOnce = () => {
    if (reloaded) return;
    reloaded = true;
    reload();
  };
  const registration = await container.getRegistration().catch(() => undefined);
  const waiting = registration?.waiting;
  if (!waiting) return reloadOnce();
  container.addEventListener('controllerchange', reloadOnce, { once: true });
  setTimeout(reloadOnce, TAKEOVER_WAIT_MS);
  waiting.postMessage({ type: 'SKIP_WAITING' });
}
