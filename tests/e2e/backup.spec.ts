import { expect, test, type Page } from '@playwright/test';
import { openLesson } from '../support/screens';

// 백업 내보내기·가져오기·되돌리기 (설계서 5.10·7.5, N7-3). 가져오기는 한 번 더 묻고, 틀린 파일이면 아무것도 바꾸지 않는다.

const settingsState = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem('melodica.v2.settings') ?? 'null') as { state: Record<string, unknown> } | null)?.state ?? null);
const observations = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem('melodica.v2.observations') ?? 'null') as { state: { items: Record<string, string> } } | null)?.state.items ?? {});

async function openData(page: Page) {
  await openLesson(page, 'L05');
  await page.getByTestId('settings').click();
  await page.getByTestId('tab-data').click();
  await expect(page.getByTestId('backup-export')).toBeVisible();
}

const file = (name: string, body: string) => ({ name, mimeType: 'application/json', buffer: Buffer.from(body) });

async function exportText(page: Page): Promise<string> {
  // 이 시험용 크롬은 한글 파일 이름을 'download'로 바꿔 알려 주므로, 눌린 링크의 download 속성으로 이름을 확인한다
  await page.evaluate(() => {
    const w = window as unknown as { __names?: string[]; __patched?: boolean };
    w.__names ??= [];
    if (w.__patched) return;
    w.__patched = true;
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) w.__names?.push(this.download);
      return click.call(this);
    };
  });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('backup-export').click()]);
  const names = await page.evaluate(() => (window as unknown as { __names: string[] }).__names);
  expect(names.at(-1)).toMatch(/^멜로디카-클래스-백업-\d{4}-\d{2}-\d{2}\.json$/);
  const path = await download.path();
  return (await import('node:fs/promises')).readFile(path, 'utf-8');
}

test('내보내기 → 설정 바꾸고 초기화 → 가져오기: 처음 내보낸 상태와 같다 (관찰 기록도)', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('melodica.v2.observations')) {
      localStorage.setItem('melodica.v2.observations', JSON.stringify({ state: { items: { 'L05:음 위치': '혼자 가능' } }, version: 2 }));
    }
  });
  await openLesson(page, 'L05');
  await page.getByTestId('settings').click();
  await page.getByTestId('contrast-high').click();
  await page.getByTestId('inset-3').click();
  await page.getByTestId('tab-sound').click();
  await page.getByTestId('latency-up').click();
  await page.getByTestId('tab-data').click();
  const before = await settingsState(page);
  const text = await exportText(page);
  const backup = JSON.parse(text) as { format: string; schemaVersion: number; settings: Record<string, unknown>; session: { lessonId: string }; observations: Record<string, string> };
  expect(backup).toMatchObject({ format: 'melodica-class-backup', schemaVersion: 2, session: { lessonId: 'L05' }, observations: { 'L05:음 위치': '혼자 가능' } });
  expect(backup.settings).toMatchObject({ contrast: 'high', edgeInset: 3, latencyMs: 10 });

  // 기본값으로 되돌리기: 한 번 더 묻는다. 취소하면 그대로
  await page.getByTestId('settings-reset').click();
  await expect(page.getByTestId('reset-confirm')).toBeVisible();
  await page.getByTestId('reset-no').click();
  expect(await settingsState(page)).toEqual(before);
  await page.getByTestId('settings-reset').click();
  await page.getByTestId('reset-yes').click();
  expect(await settingsState(page)).toMatchObject({ contrast: 'normal', edgeInset: 0, latencyMs: 0 });
  expect(await observations(page)).toEqual({ 'L05:음 위치': '혼자 가능' }); // 관찰 기록은 그대로

  // 가져오기: 한 번 더 묻는다
  await page.getByTestId('backup-file').setInputFiles(file('백업.json', text));
  await expect(page.getByTestId('import-confirm')).toContainText('지금 설정·관찰 기록이 바뀝니다');
  expect(await settingsState(page)).toMatchObject({ contrast: 'normal' }); // 아직 안 바뀜
  await page.getByTestId('import-yes').click();
  await expect(page.getByTestId('data-message')).toHaveText('가져왔어요.');
  expect(await settingsState(page)).toEqual(before);
  await expect.poll(() => page.locator('html').getAttribute('data-contrast')).toBe('high');
});

test('가져오기를 취소하면 아무것도 바뀌지 않는다', async ({ page }) => {
  await openData(page);
  const text = await exportText(page);
  await page.getByTestId('tab-display').click();
  await page.getByTestId('contrast-high').click();
  await page.getByTestId('tab-data').click();
  await page.getByTestId('backup-file').setInputFiles(file('백업.json', text));
  await page.getByTestId('import-no').click();
  await expect(page.getByTestId('import-confirm')).toHaveCount(0);
  expect(await settingsState(page)).toMatchObject({ contrast: 'high' });
});

test('틀린 파일은 거절하고 아무것도 바꾸지 않는다 (JSON 아님 · 모르는 항목 · 100KB 초과)', async ({ page }) => {
  await openData(page);
  await page.getByTestId('tab-display').click();
  await page.getByTestId('contrast-high').click();
  await page.getByTestId('tab-data').click();
  const before = await settingsState(page);
  const text = await exportText(page);
  const withExtra = JSON.stringify({ ...JSON.parse(text), 몰래: 1 });
  const badValue = JSON.stringify({ ...JSON.parse(text), settings: { ...JSON.parse(text).settings, bpm: 41 } });
  for (const bad of ['이건 JSON이 아니에요', withExtra, badValue]) {
    await page.getByTestId('backup-file').setInputFiles(file('틀림.json', bad));
    await expect(page.getByTestId('data-message')).toHaveText('지원하지 않는 백업이에요. 지금 설정은 그대로예요.');
    await expect(page.getByTestId('import-confirm')).toHaveCount(0);
    expect(await settingsState(page)).toEqual(before);
  }
  await page.getByTestId('backup-file').setInputFiles(file('큼.json', ' '.repeat(101 * 1024)));
  await expect(page.getByTestId('data-message')).toHaveText('백업 파일은 100KB 이하만 가져올 수 있어요. 지금 설정은 그대로예요.');
  expect(await settingsState(page)).toEqual(before);
});

test('1.x 설정 파일: 설정만 바뀐다고 묻고, 가져오면 설정만 옮겨 온다', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('melodica.v2.observations')) {
      localStorage.setItem('melodica.v2.observations', JSON.stringify({ state: { items: { 'L05:손자리': '다시 연습' } }, version: 2 }));
    }
  });
  await openData(page);
  const v1 = JSON.stringify({
    schemaVersion: 1, appVersion: '1.0.0', contentVersion: '1.0.0', updatedAt: '2026-11-30T00:00:00.000Z',
    data: { bpm: 80, showNames: false, reducedMotion: true },
  });
  await page.getByTestId('backup-file').setInputFiles(file('melodica-settings.json', v1));
  await expect(page.getByTestId('import-confirm')).toContainText('지금 설정이 바뀝니다');
  await page.getByTestId('import-yes').click();
  expect(await settingsState(page)).toMatchObject({ bpm: 80, showNames: false, motion: 'reduce' });
  expect(await observations(page)).toEqual({ 'L05:손자리': '다시 연습' });
});

test('자료 탭: 오프라인 줄·앱 버전·글꼴 라이선스가 보인다', async ({ page }) => {
  await openData(page);
  await expect(page.getByTestId('offline-status')).toBeVisible();
  await expect(page.getByText('멜로디카 클래스 2.0.0')).toBeVisible();
  await expect(page.getByText(/SIL Open Font License 1\.1/)).toBeVisible();
});
