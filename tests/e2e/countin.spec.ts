import { expect, test, type Page } from '@playwright/test';
import { boxesOf, clipped, fitsInRegion, intersects, measureContrast, measureText, obscuredControls, overlaps, regionOf, stageInfo } from '../support/inspect';
import { itemTest } from '../support/pending';
import { startSampling, stopSampling } from '../support/playback';
import { openLesson } from '../support/screens';

// 인수 테스트(설계서 N0-3): B6. 완성한 PR(N4-4)이 tests/pending.json에서 번호를 지운다.

itemTest('B6', '예비박 숫자가 지금 패널(좁은 배치는 정보 띠) 안에 있고 악보와 겹치지 않음', async ({ page }) => {
  await openLesson(page, 'L05');
  const { layout } = await stageInfo(page);
  await page.getByTestId('act-listen').click(); // 예비박이 켜져 있으면 예비박부터 시작

  const countIn = page.getByTestId('count-in');
  await expect(countIn).toBeVisible();
  await expect(countIn).toHaveText(/^\s*[1-4]\s*$/);

  // 다른 영역 위에 뜨지 않고 자기 영역(지금 패널·정보 띠) 안에 있다
  expect(await regionOf(page, 'count-in')).toBe(layout === 'wide' ? 'now' : 'info');

  // 악보와 겹치지 않는다
  const [count] = await boxesOf(page, '[data-testid="count-in"]');
  const [staff] = await boxesOf(page, '[data-testid="staff"]');
  expect(count).toBeDefined();
  expect(staff).toBeDefined();
  expect(intersects(count, staff)).toBe(false);
  expect(await overlaps(page)).toEqual([]);
});

// ---- 아래는 N4-4가 더한 확인 (B6 밖) ----

const seedSettings = (state: Record<string, unknown>) => (page: Page) =>
  page.addInitScript((value) => localStorage.setItem('melodica.v2.settings', JSON.stringify({ state: value, version: 2 })), state);

test('예비박 숫자는 큰 계이름이 쓰던 상자를 그대로 쓰고, 글자 크기는 넓은 120 · 좁은 72 (4.4, 4.8)', async ({ page }) => {
  await seedSettings({ bpm: 120 })(page);
  await openLesson(page, 'L05');
  const { layout } = await stageInfo(page);
  const [before] = await boxesOf(page, '[data-testid="now-note"]');
  expect(before).toBeDefined();

  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('count-in')).toBeVisible();
  const [during] = await boxesOf(page, '[data-testid="count-in"]');
  // 다른 영역 위로 뜨는 상자를 만들지 않는다: 큰 계이름의 자리가 그대로 숫자의 자리다
  expect(during).toEqual(before);
  expect(await page.getByTestId('now-note').count(), '예비박 동안 큰 계이름 자리는 숫자가 쓴다').toBe(0);
  const size = await page.getByTestId('count-in').evaluate((el) => getComputedStyle(el).fontSize);
  expect(size).toBe(layout === 'wide' ? '120px' : '72px');
  // 학생이 읽는 큰 글자라 잘리면 안 된다
  await expect(page.getByTestId('count-in')).toHaveAttribute('data-must-show', 'true');
  await expect(page.getByTestId('count-in')).toHaveAttribute('data-audience', 'student');
});

test('예비박은 4·3·2·1 차례로 한 번씩 보이고, 끝나면 큰 계이름이 돌아온다 (손연습도 같다)', async ({ page }) => {
  await seedSettings({ bpm: 120 })(page);
  await openLesson(page, 'L05');
  for (const button of ['act-listen', 'act-hands'] as const) {
    await startSampling(page);
    await page.getByTestId(button).click();
    await expect(page.getByTestId('count-in')).toBeVisible();
    await expect(page.getByTestId('count-in')).toBeHidden({ timeout: 6_000 });
    await expect(page.getByTestId('now-note')).toHaveAttribute('data-kind', 'note');
    await page.getByTestId('stop').click();
    const samples = await stopSampling(page);
    const digits = samples.map((s) => s.count).filter((d): d is string => d !== null).filter((d, i, all) => d !== all[i - 1]);
    expect(digits, button).toEqual(['4', '3', '2', '1']);
  }
});

test('예비박을 끄면 예비박 숫자는 나오지 않는다', async ({ page }) => {
  await seedSettings({ bpm: 120, countIn: false })(page);
  await openLesson(page, 'L05');
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('now-note')).toHaveAttribute('data-kind', 'note');
  await expect(page.getByTestId('count-in')).toHaveCount(0);
});

test('예비박 중에 일시정지하면 숫자가 사라지고, 다시 시작하면 4부터 다시 센다 (6.6: 예비박은 언제나 한 마디)', async ({ page }) => {
  await seedSettings({ bpm: 120 })(page);
  await openLesson(page, 'L10');
  await page.getByTestId('act-listen').click();
  await page.waitForFunction(() => document.querySelector('[data-testid="count-in"]')?.textContent?.trim() === '2');
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'paused');
  await expect(page.getByTestId('count-in')).toHaveCount(0);
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('count-in')).toHaveText('4');
});

test('예비박·음·쉼의 순간에도 지금 패널 안에서 잘림·겹침·가려짐이 없고 글자 크기·대비를 지킨다 (4.4, 4.8)', async ({ page }) => {
  await seedSettings({ bpm: 40 })(page); // 한 박이 1.5초라 한 순간에 여러 점검을 할 수 있다
  await openLesson(page, 'L05');
  const { layout } = await stageInfo(page);
  const panel = layout === 'wide' ? 'now' : 'info';
  const check = async (testid: string, label: string) => {
    expect(await regionOf(page, testid), `${label}의 영역`).toBe(panel);
    const fit = await fitsInRegion(page, testid);
    expect(fit.ok, `${label}: ${fit.why}`).toBe(true);
    expect(await clipped(page), `${label} 잘림`).toEqual([]);
    expect(await overlaps(page), `${label} 영역 겹침`).toEqual([]);
    expect((await measureText(page)).violations, `${label} 글자 크기`).toEqual([]);
    expect((await measureContrast(page)).violations, `${label} 글자 대비`).toEqual([]);
    expect(await obscuredControls(page), `${label} 가려진 조작`).toEqual([]);
  };
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('count-in')).toHaveText('4');
  await check('count-in', '예비박 4');
  await page.waitForFunction(() => document.querySelector('[data-testid="now-note"]')?.getAttribute('data-kind') === 'note', undefined, { timeout: 15_000 });
  await check('now-note', '음');
  await page.waitForFunction(() => document.querySelector('[data-testid="now-note"]')?.getAttribute('data-kind') === 'rest', undefined, { timeout: 15_000 });
  await check('now-note', '쉼');
});
