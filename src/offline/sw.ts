/// <reference lib="webworker" />
// 오프라인용 서비스 워커 (설계서 8.1·8.3 — 검증된 코드). 첫 방문 때 앱 파일 전체를 미리 받아 두고(빌드가 목록을 넣는다),
// 모든 페이지 요청은 미리 받아 둔 index.html 로 답한다. 해시가 붙은 파일이라 바뀐 파일만 새로 받고, 예전 것은 지운다.
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> };

/** 1.x(지금 앱)의 서비스 워커가 쓰던 캐시 이름 */
const V1_META = 'melodica-offline-meta-v1';
const V1_PREFIX = 'melodica-bundle-';

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

self.addEventListener('install', (event) => {
  // 1.x 가 남긴 캐시가 있으면 1.x 화면은 새 버전을 알릴 방법이 없으므로, 기다리지 않고 넘겨받는다(한 번뿐).
  event.waitUntil(caches.has(V1_META).then((fromV1) => (fromV1 ? self.skipWaiting() : undefined)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key === V1_META || key.startsWith(V1_PREFIX)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

// 2.x 사이의 업데이트는 교사가 시작 화면에서 '지금 적용'을 눌렀을 때만 넘어간다.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});
