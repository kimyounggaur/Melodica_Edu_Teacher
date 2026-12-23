import { expect, test, type TestInfo } from '@playwright/test';
import { resolve } from 'node:path';
import { startSwapServer, type SwapServer } from '../support/swapServer';

// 새 버전 알림 (설계서 8.2·N8-1): 새 서비스 워커는 기다리게 두고, 알림은 시작 화면에서만 보인다. 수업 화면에는 보이지 않는다.
test.use({ serviceWorkers: 'allow' });

const DIST = resolve(process.cwd(), 'dist');
const only1080 = (testInfo: TestInfo) => test.skip(testInfo.project.name !== '1920x1080', '서비스 워커 시험은 1920×1080 한 프로젝트에서만');
let server: SwapServer;
test.beforeEach(async ({}, testInfo) => { only1080(testInfo); server = await startSwapServer(DIST); });
test.afterEach(async () => { await server?.close(); });

async function newVersionWaiting(page: import('@playwright/test').Page) {
  await page.goto(server.url);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  expect(await page.getByTestId('update-banner').count()).toBe(0); // 처음에는 알림 없음
  server.setSwSuffix('\n// 새 배포\n'); // 같은 주소에서 서비스 워커 파일만 달라진다
  await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting !== null)).toBe(true);
}

test('새 버전이 받아지면 시작 화면에만 알림이 뜨고, 수업 화면에는 없다', async ({ page }) => {
  await newVersionWaiting(page);
  await expect(page.getByTestId('update-banner')).toBeVisible();
  await expect(page.getByTestId('update-apply')).toBeVisible();
  // 띠는 화면 내용을 밀거나 가리지 않는다: 지난 차시 표·'수업 시작'과 겹치지 않고, 한 화면의 primary 단추는 '수업 시작' 하나뿐이다
  const banner = (await page.getByTestId('update-banner').boundingBox())!;
  for (const id of ['start-chip', 'start-title', 'start-lesson']) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.y >= banner.y + banner.height || box.y + box.height <= banner.y, `${id} 가 알림 띠와 겹침`).toBe(true);
  }
  await expect(page.locator('[data-tone="primary"]')).toHaveCount(1);
  // 수업 화면에는 아무것도 보이지 않는다
  await page.getByTestId('start-pick').click();
  await page.getByTestId('lesson-sheet').getByTestId('lesson-L02').click();
  await expect(page.getByTestId('lesson-title')).toBeVisible();
  await expect(page.getByTestId('update-banner')).toHaveCount(0);
  // 수업 중에 새 서비스 워커로 넘어가지 않는다
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting !== null)).toBe(true);
});

test("'다음에'를 누르면 알림이 사라지고 새 버전은 계속 기다린다", async ({ page }) => {
  await newVersionWaiting(page);
  await page.getByTestId('update-later').click();
  await expect(page.getByTestId('update-banner')).toHaveCount(0);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting !== null)).toBe(true);
});

test("'지금 적용'을 누르면 새 서비스 워커가 넘겨받고 다시 열린 시작 화면에는 알림이 없다", async ({ page }) => {
  await newVersionWaiting(page);
  await Promise.all([page.waitForEvent('load'), page.getByTestId('update-apply').click()]);
  await expect(page.getByTestId('start-lesson')).toBeVisible();
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting ?? null)).toBeNull();
  await expect(page.getByTestId('update-banner')).toHaveCount(0);
});

// 배너는 떠 있는데 기다리는 서비스 워커가 이미 없는 경우: 서비스 워커에 잡히지 않은 탭(강력 새로고침 뒤)은
// 다른 탭에서 적용해도 혼자 새로고침되지 않고 배너가 남는다. 그때 '지금 적용'이 먹통이면 안 된다.
test("다른 탭에서 먼저 적용한 뒤에도 남은 '지금 적용'이 새 버전을 연다", async ({ page, context }) => {
  await page.goto(server.url);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  const other = await context.newPage();
  await other.goto(server.url);
  await other.evaluate(async () => { await navigator.serviceWorker.ready; });
  const cdp = await context.newCDPSession(other);
  await cdp.send('Page.enable');
  await Promise.all([other.waitForEvent('load'), cdp.send('Page.reload', { ignoreCache: true })]);
  await expect(other.getByTestId('start-lesson')).toBeVisible();
  expect(await other.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
  server.setSwSuffix('\n// 새 배포\n');
  await other.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
  await expect(other.getByTestId('update-banner')).toBeVisible();
  await expect(page.getByTestId('update-banner')).toBeVisible();

  await Promise.all([page.waitForEvent('load'), page.getByTestId('update-apply').click()]);
  await expect.poll(() => other.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting ?? null)).toBeNull();
  await expect(other.getByTestId('update-banner')).toBeVisible(); // 이 탭에는 배너가 남는다

  await Promise.all([other.waitForEvent('load', { timeout: 5000 }), other.getByTestId('update-apply').click()]);
  await expect(other.getByTestId('start-lesson')).toBeVisible();
  await expect(other.getByTestId('update-banner')).toHaveCount(0);
});
