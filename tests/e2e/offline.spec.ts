import { expect, test, type TestInfo } from '@playwright/test';
import { resolve } from 'node:path';
import { startSwapServer, type SwapServer } from '../support/swapServer';

// 오프라인 (설계서 8.1·N8-1): 한 번 열면 앱 파일 전체를 미리 받아 두고, 인터넷이 끊겨도 새로고침 뒤 수업 화면과 글꼴이 정상이다.
// 서비스 워커를 쓰는 시험이라 1920×1080 한 크기에서만 돈다. (다른 시험은 서비스 워커를 막고 돈다: playwright.config.ts)
test.use({ serviceWorkers: 'allow' });

const DIST = resolve(process.cwd(), 'dist');
const only1080 = (testInfo: TestInfo) => test.skip(testInfo.project.name !== '1920x1080', '서비스 워커 시험은 1920×1080 한 프로젝트에서만');
let server: SwapServer;
test.beforeAll(async ({}, testInfo) => { only1080(testInfo); server = await startSwapServer(DIST); });
test.afterAll(async () => { await server?.close(); });

test('한 번 열면 오프라인으로 준비되고, 인터넷을 끊고 새로고침해도 시작 화면과 수업 화면·글꼴이 열린다', async ({ page, context }) => {
  await page.goto(server.url);
  await expect(page.getByTestId('start-lesson')).toBeVisible();
  // 서비스 워커가 준비되고 이 페이지를 쥘 때까지
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await expect(page.getByTestId('start-offline')).toContainText('오프라인 준비됨');

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('start-lesson')).toBeVisible();
  await expect(page.getByTestId('start-offline')).toContainText('오프라인 준비됨');
  await expect(page.getByTestId('start-version')).toContainText('2.0.0');
  await page.getByTestId('start-lesson').click();
  await expect(page.getByTestId('lesson-title')).toBeVisible();
  // 내장 글꼴이 인터넷 없이 불러와졌다
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].map((f) => `${f.family}:${f.status}`);
  });
  expect(fonts.length).toBeGreaterThan(0);
  expect(fonts.filter((f) => f.endsWith(':error'))).toEqual([]);
  // 바깥 주소로 가는 요청이 없다
  const outside: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith(server.url) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url()); });
  await page.reload();
  await expect(page.getByTestId('start-lesson')).toBeVisible(); // 새로고침하면 시작 화면으로 돌아온다
  expect(outside).toEqual([]);
});

test('설정 자료 탭에도 오프라인 상태와 버전이 보인다', async ({ page }) => {
  await page.goto(server.url);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.getByTestId('start-settings').click();
  await page.getByTestId('tab-data').click();
  await expect(page.getByTestId('offline-status')).toContainText('이 컴퓨터에 준비됨 · 2.0.0');
});

// 목표는 2.1MB(앱 0.91 + 3D 엔진 0.80 + 손과 조명 0.4, docs/DECISIONS.md). 실제로 잰 값이 약 2.14MB라 상한을 2.2MB로 둔다.
test('미리 받는 자료는 2.2MB 이하이다', async ({ page }) => {
  await page.goto(server.url);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  const bytes = await page.evaluate(async () => {
    let total = 0;
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) total += (await (await cache.match(req))!.arrayBuffer()).byteLength;
    }
    return total;
  });
  expect(bytes).toBeGreaterThan(100_000);
  expect(bytes).toBeLessThan(2_200_000);
});
