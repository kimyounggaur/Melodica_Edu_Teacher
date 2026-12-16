import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { resolve } from 'node:path';
import { startSwapServer, type SwapServer } from '../support/swapServer';

// 1.x → 2.0 넘어오기 (설계서 8.3·N8-2): 같은 주소에 1.x 가 떠 있던 컴퓨터가 2.0 배포 뒤 새로고침만으로 2.0 이 되고,
// 1.x 가 남긴 캐시는 사라지며, 1.x 가 저장한 설정·지난 차시·관찰 기록이 2.0 에서 보인다. 그 뒤 인터넷을 끊어도 2.0 이 열린다.
// 1.x 는 태그 v1.1.0 을 빌드한 결과(tests/fixtures/v1-dist/)를 그대로 쓴다. 서비스 워커 시험이라 1920×1080 한 프로젝트에서만 돈다.
test.use({ serviceWorkers: 'allow' });

const V1_DIST = resolve(process.cwd(), 'tests/fixtures/v1-dist');
const V2_DIST = resolve(process.cwd(), 'dist');

let server: SwapServer;
test.beforeEach(async ({}, testInfo: TestInfo) => {
  test.skip(testInfo.project.name !== '1920x1080', '서비스 워커 시험은 1920×1080 한 프로젝트에서만');
  server = await startSwapServer(V1_DIST);
});
test.afterEach(async () => { await server?.close(); });

/** 1.x 의 서비스 워커에게 '오프라인 준비'를 시킨다(1.x 화면의 버튼이 보내는 것과 같은 메시지). */
async function prepareV1(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    const sw = registration.active;
    if (!sw) throw new Error('1.x 서비스 워커가 활성화되지 않았습니다');
    await new Promise<void>((resolveDone, reject) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = ({ data }) => {
        if (data.type === 'PROGRESS') return;
        if (data.type === 'ERROR') reject(new Error(data.message));
        else resolveDone();
      };
      sw.postMessage({ kind: 'PREPARE' }, [channel.port2]);
    });
  });
}

const cacheNames = (page: Page) => page.evaluate(() => caches.keys());
const v1Caches = async (page: Page) => (await cacheNames(page)).filter((k) => k === 'melodica-offline-meta-v1' || k.startsWith('melodica-bundle-'));

/** 1.x 가 실제로 저장하던 모양(봉투)으로 저장값을 넣는다. */
async function saveAsV1(page: Page): Promise<void> {
  await page.evaluate(() => {
    const wrap = (data: unknown) => JSON.stringify({ schemaVersion: 1, appVersion: '1.1.0', contentVersion: '1.0.0', updatedAt: new Date().toISOString(), data });
    localStorage.setItem('melodica.settings.v1', wrap({ bpm: 80, volume: 0.3, showNames: true, showFingers: true, showHand: true, reducedMotion: false, ctrlEnabled: false, instrumentLow: null, instrumentHigh: null }));
    localStorage.setItem('melodica.session.v1', wrap({ lessonId: 'L05', position: 'c-position' }));
    localStorage.setItem('melodica.observations.v1', wrap({ 'L05:음 위치': '혼자 가능' }));
  });
}

test('1.x 를 쓰던 컴퓨터가 새로고침만으로 2.0 이 되고, 1.x 캐시는 사라지고, 1.x 저장값이 보이고, 그 뒤 오프라인으로도 열린다', async ({ page, context }) => {
  // 1) 1.x 가 떠 있고 오프라인 준비까지 끝난 컴퓨터
  await page.goto(server.url);
  await expect(page.locator('#root')).not.toBeEmpty();
  await prepareV1(page);
  expect((await v1Caches(page)).length).toBeGreaterThan(0);
  await saveAsV1(page);

  // 2) 같은 주소에 2.0 이 배포된다 → 교사는 새로고침한다
  server.setRoot(V2_DIST);
  await page.reload();
  await expect(page.getByTestId('start-lesson')).toBeVisible();

  // 3) 1.x 캐시가 30초 안에 사라지고, 서비스 워커는 2.0 것이 맡는다
  await expect.poll(async () => (await v1Caches(page)).length, { timeout: 30_000 }).toBe(0);
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting ?? null)).toBeNull();
  // 두 번째 새로고침(설계서: 새로고침 두 번 안에) — 이제 2.0 서비스 워커가 페이지를 쥔다
  await page.reload();
  await expect(page.getByTestId('start-lesson')).toBeVisible();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await expect(page.getByTestId('start-offline')).toContainText('오프라인 준비됨');
  await expect(page.getByTestId('start-version')).toContainText('2.0.0');

  // 4) 1.x 가 저장한 것들이 2.0 에서 보인다: 지난 차시, 설정(음량 0.3 → 6/12), 관찰 기록
  await expect(page.getByTestId('start-chip')).toContainText('지난번에 한 차시 · 5차시');
  await expect(page.getByTestId('start-sub')).toContainText('5차시');
  await page.getByTestId('start-settings').click();
  await page.getByTestId('tab-sound').click();
  await expect(page.getByTestId('volume-value')).toHaveText('6 / 12');
  await page.keyboard.press('Escape');
  await page.getByTestId('start-lesson').click();
  await expect(page.getByTestId('lesson-title')).toContainText('5차시');
  await page.getByTestId('memo').click();
  await expect(page.getByTestId('observe-음 위치-혼자 가능')).toHaveAttribute('aria-checked', 'true');

  // 5) 인터넷을 끊고 새로고침해도 2.0 이 열린다
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('start-lesson')).toBeVisible();
  await expect(page.getByTestId('start-offline')).toContainText('오프라인 준비됨');
  await expect(page.getByTestId('start-version')).toContainText('2.0.0');
  // 1.x 의 저장값은 지우지 않았다(되돌릴 수 있게)
  expect(await page.evaluate(() => localStorage.getItem('melodica.session.v1') !== null)).toBe(true);
});
