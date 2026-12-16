import { expect, test, type Page } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { audioCounts, countAudio } from '../support/audio';
import { clipped, overlaps } from '../support/inspect';
import { openLesson, openStart, waitForStage } from '../support/screens';

// 인수 테스트(설계서 N0-3): A1·A2. 완성한 PR(N7-3)이 tests/pending.json에서 번호를 지운다. A2는 보통·높게 둘 다 잰다.
screenAcceptance('settings');

const SETTINGS_TABS = ['tab-display', 'tab-sound', 'tab-input', 'tab-instrument', 'tab-data'] as const;

const openSettings = async (page: Page, tab?: string) => {
  await openLesson(page, 'L05');
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('settings-dialog')).toBeVisible();
  if (tab) await page.getByTestId(tab).click();
};
/** 버튼이 눌릴 수 있는 동안 누른다(끝에 닿으면 멈춘다) */
const pressUntilDisabled = async (page: Page, testId: string) => {
  const button = page.getByTestId(testId);
  for (let i = 0; i < 200 && (await button.isEnabled()); i++) await button.click();
};
const html = (page: Page, attr: string) => page.locator('html').getAttribute(attr);
const scale = async (page: Page) => Number(await page.locator('[data-stage]').first().getAttribute('data-scale'));
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('melodica.v2.settings') ?? 'null') as { state: Record<string, unknown> } | null);

test('설정: 탭 다섯 개가 있고 각 탭 내용이 보인다', async ({ page }) => {
  await openSettings(page);
  for (const tab of SETTINGS_TABS) {
    await page.getByTestId(tab).click();
    await expect(page.getByRole('tabpanel')).toBeVisible();
  }
  expect(SETTINGS_TABS).toHaveLength(5);
});

test('시작 화면의 설정 버튼도 같은 대화상자를 연다', async ({ page }) => {
  await openStart(page);
  await page.getByTestId('start-settings').click();
  await expect(page.getByTestId('settings-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-dialog')).toHaveCount(0);
});

test('설정을 열면 재생이 일시정지된다', async ({ page }) => {
  await openLesson(page, 'L05');
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'running');
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'paused');
});

test('대비 높게 → html[data-contrast=high], 바로 저장되고 새로고침 뒤에도 그대로', async ({ page }) => {
  await openSettings(page, 'tab-display');
  expect(await html(page, 'data-contrast')).toBe('normal');
  await page.getByTestId('contrast-high').click();
  await expect.poll(() => html(page, 'data-contrast')).toBe('high');
  expect((await stored(page))?.state.contrast).toBe('high');
  await page.reload();
  await waitForStage(page);
  expect(await html(page, 'data-contrast')).toBe('high');
});

test('모션: 켬 → data-motion=reduce, 끔 → 속성 없음(기기가 줄이라 해도), 기기 설정 따름 → 기기를 따른다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSettings(page, 'tab-display');
  await expect.poll(() => html(page, 'data-motion')).toBe('reduce'); // 기본: 기기 설정 따름
  await page.getByTestId('motion-full').click();
  await expect.poll(() => html(page, 'data-motion')).toBeNull();
  await page.getByTestId('motion-system').click();
  await expect.poll(() => html(page, 'data-motion')).toBe('reduce');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(() => html(page, 'data-motion')).toBeNull();
  await page.getByTestId('motion-reduce').click();
  await expect.poll(() => html(page, 'data-motion')).toBe('reduce');
});

test('TV 가장자리 여백 5% → 무대 배율이 0.9배, 3% → 0.94배, 없음 → 처음대로', async ({ page }) => {
  await openSettings(page, 'tab-display');
  const base = await scale(page);
  await page.getByTestId('inset-5').click();
  await expect.poll(async () => (await scale(page)) / base).toBeCloseTo(0.9, 2);
  await page.getByTestId('inset-3').click();
  await expect.poll(async () => (await scale(page)) / base).toBeCloseTo(0.94, 2);
  await page.getByTestId('inset-0').click();
  await expect.poll(async () => (await scale(page)) / base).toBeCloseTo(1, 3);
});

test('설정 전부: 바꾼 뒤 새로고침해도 그대로다 (B12의 설정 부분)', async ({ page }) => {
  await openSettings(page, 'tab-display');
  await page.getByTestId('contrast-high').click();
  await page.getByTestId('motion-reduce').click();
  await page.getByTestId('inset-3').click();
  await page.getByTestId('fullscreen-on-start').click();
  await page.getByTestId('setting-key-hints').click();
  await page.getByTestId('tab-sound').click();
  await page.getByTestId('volume-up').click();
  await page.getByTestId('beat-volume-down').click();
  await page.getByTestId('latency-up').click();
  await page.getByTestId('latency-up').click();
  await page.getByTestId('tab-input').click();
  await page.getByTestId('ctrl-low-octave').click();
  await page.getByTestId('tab-instrument').click();
  await page.getByTestId('range-custom').click();
  await page.getByTestId('range-low-up').click();
  const before = (await stored(page))?.state;
  expect(before).toMatchObject({
    contrast: 'high', motion: 'reduce', edgeInset: 3, fullscreenOnStart: false, keyHints: true,
    volume: 0.3, beatVolume: 0.4, latencyMs: 20, ctrlLowOctave: true, instrumentLow: 54, instrumentHigh: 84,
  });
  await page.reload();
  await waitForStage(page);
  expect((await stored(page))?.state).toEqual(before);
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('contrast-high')).toBeChecked();
  await expect(page.getByTestId('motion-reduce')).toBeChecked();
  await expect(page.getByTestId('inset-3')).toBeChecked();
  await expect(page.getByTestId('fullscreen-on-start')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('setting-key-hints')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('tab-sound').click();
  await expect(page.getByTestId('volume-value')).toHaveText('6 / 12');
  await expect(page.getByTestId('latency-value')).toHaveText('20ms');
});

test('소리: 음량은 0~0.6 안에서 0.05씩, 박자 소리 크기는 0~1, 화면 늦추기는 0~300ms', async ({ page }) => {
  await openSettings(page, 'tab-sound');
  const volume = async () => (await stored(page))?.state.volume;
  await pressUntilDisabled(page, 'volume-up');
  expect(await volume()).toBe(0.6);
  await expect(page.getByTestId('volume-up')).toBeDisabled();
  await pressUntilDisabled(page, 'volume-down');
  expect(await volume()).toBe(0);
  await expect(page.getByTestId('volume-down')).toBeDisabled();
  await pressUntilDisabled(page, 'beat-volume-up');
  expect((await stored(page))?.state.beatVolume).toBe(1);
  await pressUntilDisabled(page, 'latency-up');
  expect((await stored(page))?.state.latencyMs).toBe(300);
});

test("'들어 보기'는 도(C4)를 한 번 소리 낸다", async ({ page }) => {
  await countAudio(page);
  await openSettings(page, 'tab-sound');
  await page.getByTestId('volume-listen').click();
  await expect.poll(async () => (await audioCounts(page)).oscillators).toBeGreaterThan(0);
  expect((await audioCounts(page)).contexts).toBe(1);
});

test('악기 음역: 모름 ↔ 직접 고르기, 낮은 음이 높은 음을 넘지 못한다', async ({ page }) => {
  await openSettings(page, 'tab-instrument');
  await expect(page.getByTestId('range-low-value')).toHaveCount(0);
  await page.getByTestId('range-custom').click();
  await expect(page.getByTestId('range-low-value')).toHaveText('F3');
  await expect(page.getByTestId('range-high-value')).toHaveText('C6');
  await pressUntilDisabled(page, 'range-low-up');
  const s = (await stored(page))?.state;
  expect(s?.instrumentLow).toBe(s?.instrumentHigh);
  await page.getByTestId('range-unknown').click();
  expect((await stored(page))?.state).toMatchObject({ instrumentLow: null, instrumentHigh: null });
});

test('조작 탭: 단축키 표가 있다', async ({ page }) => {
  await openSettings(page, 'tab-input');
  const rows = page.getByTestId('shortcut-table').locator('tr');
  expect(await rows.count()).toBeGreaterThanOrEqual(8);
  await expect(page.getByTestId('shortcut-table')).toContainText('Shift + 1 ~ 8');
});

test('모든 탭: 잘리거나 겹치지 않고 대화상자 안에서 스크롤 없이 본다', async ({ page }) => {
  await openSettings(page);
  for (const tab of SETTINGS_TABS) {
    await page.getByTestId(tab).click();
    expect(await clipped(page), tab).toEqual([]);
    expect(await overlaps(page), tab).toEqual([]);
    const fits = await page.evaluate(() => {
      const body = document.querySelector('[data-testid="settings-dialog"] .ui-dialog-body') as HTMLElement;
      return body.scrollHeight <= body.clientHeight + 1;
    });
    expect(fits, `${tab} 본문 스크롤`).toBe(true);
  }
});
