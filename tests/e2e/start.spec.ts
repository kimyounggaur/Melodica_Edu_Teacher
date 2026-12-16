import { expect, test } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { audioCounts, countAudio } from '../support/audio';
import { itemTest } from '../support/pending';
import { clipped, obscuredControls } from '../support/inspect';
import { openStart, pickLesson, pressKey } from '../support/screens';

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

test("처음 방문: 1차시를 '처음 시작'으로 보이고, '다음 차시로'는 없고, 백업 안내가 있다", async ({ page }) => {
  await openStart(page);
  await expect(page.getByTestId('start-chip')).toHaveText('처음 시작 · 1차시');
  await expect(page.getByTestId('start-sub')).toContainText('1차시');
  await expect(page.getByTestId('start-next')).toHaveCount(0);
  await expect(page.getByTestId('start-hint')).toContainText('설정 › 자료에서 백업을 가져올');
  await expect(page.getByTestId('start-pick')).toBeVisible();
  // 저장된 것이 없으니 시트에도 '지난번'·'다음' 표시가 없다
  await page.getByTestId('start-pick').click();
  await expect(page.getByTestId('lesson-sheet')).toBeVisible();
  await expect(page.locator('[data-last="true"]')).toHaveCount(0);
  await expect(page.locator('[data-next="true"]')).toHaveCount(0);
});

test('차시 이름·목표·건반 그림: 1차시는 도 두 곳(번호 없음), 5차시는 도·레·미에 1·2·3', async ({ page }) => {
  await openStart(page);
  await expect(page.getByTestId('start-title')).toContainText('검은건반 묶음에서 도 찾기');
  await expect(page.getByTestId('start-objective')).not.toBeEmpty();
  await expect(page.locator('[data-testid="start-thumb"] [data-on="true"]')).toHaveCount(2);
  await expect(page.locator('.st-thumb-finger')).toHaveCount(0); // 1차시는 손 그림이 없는 차시
  await pickLesson(page, 'L05');
  await expect(page.getByTestId('lesson-title')).toContainText('5차시');
  await page.goto('/');
  await expect(page.getByTestId('start-title')).toContainText('도·레·미의 악보와 건반');
  await expect(page.locator('[data-testid="start-thumb"] [data-on="true"]')).toHaveCount(3);
  await expect(page.locator('.st-thumb-finger')).toHaveText(['1', '2', '3']);
});

test("처음 연 시작 화면: 소리는 '준비하는 중'이 아니라 '시작하면 준비돼요'라고 알리고 '소리 확인'이 있다", async ({ page }) => {
  await openStart(page);
  await expect(page.getByTestId('start-sound')).toContainText('소리 켬');
  await expect(page.getByTestId('start-sound')).toContainText('시작하면 준비돼요');
  await expect(page.getByTestId('start-sound')).not.toContainText('준비하는 중');
  await expect(page.getByTestId('start-sound-check')).toBeVisible();
  await expect(page.getByTestId('start-offline')).toContainText('오프라인');
});

test("'소리 확인': 한 번 누르면 소리 장치를 깨우고 도를 한 번 내며, 줄이 '준비됐어요'로 바뀐다", async ({ page }) => {
  await countAudio(page);
  await openStart(page);
  expect((await audioCounts(page)).contexts).toBe(0); // 누르기 전에는 소리 장치를 만들지 않는다
  await page.getByTestId('start-sound-check').click();
  await expect(page.getByTestId('start-sound')).toContainText('준비됐어요');
  await expect.poll(async () => (await audioCounts(page)).oscillators).toBe(1);
  expect((await audioCounts(page)).contexts).toBe(1);
  await expect(page.getByTestId('start-screen')).toBeVisible(); // 수업은 열리지 않는다
  await page.getByTestId('start-lesson').click(); // 이어서 수업을 시작해도 장치는 늘지 않는다
  await expect(page.getByTestId('lesson-title')).toBeVisible();
  expect((await audioCounts(page)).contexts).toBe(1);
});

test("설정에서 소리를 껐으면 '소리 끔 · 설정에서 켤 수 있어요'이고 '소리 확인'은 없고, '수업 시작' 아래 줄도 '소리 끔'이다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('melodica.v2.settings', JSON.stringify({ state: { soundOn: false }, version: 2 })));
  await openStart(page);
  await expect(page.getByTestId('start-sound')).toContainText('소리 끔');
  await expect(page.getByTestId('start-sound')).toContainText('설정에서 켤 수 있어요');
  await expect(page.getByTestId('start-sound-check')).toHaveCount(0);
  await expect(page.getByTestId('start-sub')).toContainText('소리 끔');
});

test("지난번 차시: 5차시를 열었다 돌아오면 '지난번에 한 차시 · 5차시'와 '다음 차시로 · 6차시'가 보이고, 각각 5차시·6차시가 열린다", async ({ page }) => {
  await openStart(page);
  await pickLesson(page, 'L05');
  await expect(page.getByTestId('lesson-title')).toContainText('5차시');
  await page.goto('/');
  await expect(page.getByTestId('start-chip')).toHaveText('지난번에 한 차시 · 5차시');
  await expect(page.getByTestId('start-sub')).toContainText('5차시');
  await expect(page.getByTestId('start-hint')).toHaveCount(0);
  await expect(page.getByTestId('start-next')).toContainText('다음 차시로 · 6차시');
  await page.getByTestId('start-lesson').click();
  await expect(page.getByTestId('lesson-title')).toContainText('5차시');
  await page.goto('/');
  await page.getByTestId('start-next').click();
  await expect(page.getByTestId('lesson-title')).toContainText('6차시');
});

test("12차시를 열었다 돌아오면 '다음 차시로'가 없다", async ({ page }) => {
  await openStart(page);
  await pickLesson(page, 'L12');
  await expect(page.getByTestId('lesson-title')).toContainText('12차시');
  await page.goto('/');
  await expect(page.getByTestId('start-chip')).toHaveText('지난번에 한 차시 · 12차시');
  await expect(page.getByTestId('start-next')).toHaveCount(0);
});

test('차시 고르기 시트: 타일 12개 · 열 수 · 지난번/다음 표시 · 스크롤 없이 모두 보인다 · 누르면 그 차시가 열린다', async ({ page }, testInfo) => {
  await openStart(page);
  await pickLesson(page, 'L05');
  await page.goto('/');
  await page.getByTestId('start-pick').click();
  const sheet = page.getByTestId('lesson-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('[data-testid^="lesson-L"]')).toHaveCount(12);
  for (let n = 1; n <= 12; n++) await expect(sheet.getByTestId(`lesson-L${String(n).padStart(2, '0')}`)).toBeVisible();
  // 지난번(5)과 다음(6)만 표시가 붙는다
  await expect(sheet.getByTestId('lesson-L05')).toHaveAttribute('data-last', 'true');
  await expect(sheet.getByTestId('lesson-L05')).toContainText('지난번');
  await expect(sheet.getByTestId('lesson-L06')).toHaveAttribute('data-next', 'true');
  await expect(sheet.getByTestId('lesson-L06')).toContainText('다음');
  await expect(sheet.locator('[data-last="true"]')).toHaveCount(1);
  await expect(sheet.locator('[data-next="true"]')).toHaveCount(1);
  // 넓은 배치 4열 · 좁은 배치 3열
  const wide = await page.getByTestId('start-screen').getAttribute('data-layout');
  const columns = await sheet.getByTestId('lesson-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(columns, `${testInfo.project.name} 열 수`).toBe(wide === 'wide' ? 4 : 3);
  // 시트 본문이 스크롤되지 않는다(열두 타일이 한 번에 보인다)
  const overflow = await sheet.locator('.ui-dialog-body').evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(overflow, '시트 본문 넘침(px)').toBeLessThanOrEqual(1);
  // 닫으면 시작 화면으로(Esc)
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await page.getByTestId('start-pick').click();
  await sheet.getByTestId('lesson-L12').click();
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

test('시작 화면: 잘리거나 가려진 곳이 없다 (사용 안내·차시 고르기를 열었을 때도)', async ({ page }) => {
  await openStart(page);
  expect(await clipped(page)).toEqual([]);
  expect(await obscuredControls(page)).toEqual([]);
  await page.getByTestId('help').click();
  await expect(page.getByTestId('help-dialog')).toBeVisible();
  expect(await clipped(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByTestId('start-pick').click();
  await expect(page.getByTestId('lesson-sheet')).toBeVisible();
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
