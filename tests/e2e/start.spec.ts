import { expect, test } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { audioCounts, countAudio } from '../support/audio';
import { itemTest } from '../support/pending';
import { clipped, obscuredControls } from '../support/inspect';
import { openStart, pressKey } from '../support/screens';

// 인수 테스트(설계서 N0-3): A1:start · A2:start · B1:first. 완성한 PR(N7-1)이 tests/pending.json에서 번호를 지운다.
screenAcceptance('start');

itemTest('B1:first', "시작 화면 '수업 시작' 한 번 → 소리 장치 1개, 이어 건반 클릭 → 발음", async ({ page }) => {
  await countAudio(page);
  await openStart(page);
  await page.getByTestId('start-lesson').click();
  await expect(page.getByTestId('lesson-title')).toBeVisible();
  expect((await audioCounts(page)).contexts).toBe(1);
  await pressKey(page, 60); // 처음 방문이면 1차시(도·높은 도), 건반 C4는 있다
  await expect.poll(async () => (await audioCounts(page)).oscillators).toBe(1);
  expect((await audioCounts(page)).contexts).toBe(1); // 건반을 눌러도 소리 장치는 늘지 않는다
});

test('처음 방문: 1차시가 이어서 열리고 \'1차시부터\' 버튼은 없다', async ({ page }) => {
  await openStart(page);
  await expect(page.getByTestId('start-lesson')).toContainText('1차시');
  await expect(page.getByTestId('start-first')).toHaveCount(0);
  await expect(page.locator('[data-last="true"]')).toHaveCount(0);
});

test('처음 연 시작 화면: 소리는 "준비하는 중"이 아니라 "수업 시작을 누르면 준비돼요"라고 알린다', async ({ page }) => {
  await openStart(page);
  await expect(page.getByTestId('start-sound')).toContainText("'수업 시작'을 누르면 준비돼요");
  await expect(page.getByTestId('start-sound')).not.toContainText('준비하는 중');
});

test('지난번 차시: 5차시를 열었다 돌아오면 \'이어서: 5차시\'와 \'1차시부터\'가 보이고 눌러서 5차시가 열린다', async ({ page }) => {
  await openStart(page);
  await page.getByTestId('lesson-L05').click();
  await expect(page.getByTestId('lesson-title')).toContainText('5차시');
  await page.goto('/');
  await expect(page.getByTestId('start-lesson')).toContainText('이어서: 5차시');
  await expect(page.getByTestId('lesson-L05')).toHaveAttribute('data-last', 'true');
  await expect(page.getByTestId('lesson-L05')).toContainText('지난번');
  await expect(page.getByTestId('start-first')).toBeVisible();
  await page.getByTestId('start-lesson').click();
  await expect(page.getByTestId('lesson-title')).toContainText('5차시');
  await page.goto('/');
  await page.getByTestId('start-first').click();
  await expect(page.getByTestId('lesson-title')).toContainText('1차시');
});

test('차시 버튼 12개가 모두 있고 누르면 그 차시가 열린다', async ({ page }) => {
  await openStart(page);
  for (let n = 1; n <= 12; n++) await expect(page.getByTestId(`lesson-L${String(n).padStart(2, '0')}`)).toBeVisible();
  await page.getByTestId('lesson-L12').click();
  await expect(page.getByTestId('lesson-title')).toContainText('12차시');
});

test('사용 안내: 그림 2장과 대체 글, 닫으면 시작 화면으로', async ({ page }) => {
  await openStart(page);
  await page.getByTestId('help').click();
  const dialog = page.getByTestId('help-dialog');
  await expect(dialog).toBeVisible();
  const images = dialog.locator('img');
  await expect(images).toHaveCount(2);
  for (let i = 0; i < 2; i++) {
    await expect(images.nth(i)).toHaveAttribute('alt', /.+/);
    expect(await images.nth(i).evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
  await expect(dialog).toContainText('호흡이 불편하면');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('start-lesson')).toBeVisible();
});

test('시작 화면: 잘리거나 가려진 곳이 없다 (사용 안내를 열었을 때도)', async ({ page }) => {
  await openStart(page);
  expect(await clipped(page)).toEqual([]);
  expect(await obscuredControls(page)).toEqual([]);
  await page.getByTestId('help').click();
  await expect(page.getByTestId('help-dialog')).toBeVisible();
  expect(await clipped(page)).toEqual([]);
});

test('전체화면 설정이 꺼져 있으면 수업 시작이 전체화면을 요청하지 않는다', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('melodica.v2.settings', JSON.stringify({ state: { fullscreenOnStart: false }, version: 2 }));
    (window as unknown as { __fs: number }).__fs = 0;
    Element.prototype.requestFullscreen = () => {
      (window as unknown as { __fs: number }).__fs++;
      return Promise.resolve();
    };
  });
  await openStart(page);
  await page.getByTestId('start-lesson').click();
  await expect(page.getByTestId('lesson-title')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __fs: number }).__fs)).toBe(0);
});

test('전체화면 설정이 켜져 있으면(기본) 수업 시작 한 번에 전체화면을 요청하고, 거절돼도 수업은 열린다', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __fs: number }).__fs = 0;
    Element.prototype.requestFullscreen = () => {
      (window as unknown as { __fs: number }).__fs++;
      return Promise.reject(new Error('거절'));
    };
  });
  await openStart(page);
  await page.getByTestId('start-lesson').click();
  await expect(page.getByTestId('lesson-title')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __fs: number }).__fs)).toBe(1);
});

test('지원하지 않는 브라우저: CSS 기능이 없으면 안내만 보인다', async ({ page }) => {
  await page.addInitScript(() => {
    const original = CSS.supports.bind(CSS);
    CSS.supports = (...args: [string, string] | [string]) => (String(args[1] ?? args[0]).includes('color-mix') ? false : (original as (...a: unknown[]) => boolean)(...args));
  });
  await page.goto('/');
  await expect(page.getByTestId('unsupported')).toContainText('너무 오래되어');
  await expect(page.getByTestId('start-lesson')).toHaveCount(0);
});
