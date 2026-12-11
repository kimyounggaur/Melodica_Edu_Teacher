import { expect, type Page } from '@playwright/test';
import { itemTest } from '../support/pending';
import { openStart } from '../support/screens';

// 인수 테스트(설계서 N0-3): B12. 완성한 PR(N4-3)이 tests/pending.json에서 번호를 지운다.

const OPTIONS = ['opt-count-in', 'opt-repeat', 'opt-metronome', 'opt-follow-guide'] as const;
const TOGGLES = ['toggle-names', 'toggle-fingers', 'toggle-hand'] as const;
/** 설계서 7.4의 기본값: 예비박 켬 · 반복 끔 · 박자 소리 켬 · 시범음 켬 */
const DEFAULT_OPTIONS = ['true', 'false', 'true', 'true'];

async function openTempo(page: Page) {
  await page.getByTestId('tempo').click();
  await expect(page.getByTestId('opt-count-in')).toBeVisible();
}

async function closeTempo(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('opt-count-in')).toBeHidden();
}

itemTest('B12', '빠르기 펼침의 예비박·반복·박자 소리·시범음, 가리기 토글, 마지막 차시가 새로고침 뒤 그대로', async ({ page }) => {
  // 시작 화면에서 7차시 버튼으로 들어간다(마지막 차시 저장은 이렇게 열 때 생긴다)
  await openStart(page);
  await page.getByTestId('lesson-L07').click();
  await expect(page.getByTestId('lesson-title')).toContainText('7차시');

  // 빠르기 펼침: 기본값을 확인하고 모두 뒤집고, 빠르기를 70으로
  await openTempo(page);
  expect(await Promise.all(OPTIONS.map((id) => page.getByTestId(id).getAttribute('aria-checked')))).toEqual(DEFAULT_OPTIONS);
  for (const id of OPTIONS) await page.getByTestId(id).click();
  await page.getByTestId('tempo-70').click();
  await closeTempo(page);
  await expect(page.getByTestId('tempo')).toContainText('70');

  // 가리기 토글 셋은 "켰을 때 가려지는" 글자라서(4.6), 기본(보임)은 꺼짐이고 누르면 켜짐
  for (const id of TOGGLES) {
    await expect(page.getByTestId(id), `${id} 기본`).toHaveAttribute('aria-checked', 'false');
    await page.getByTestId(id).click();
    await expect(page.getByTestId(id), `${id} 바꾼 뒤`).toHaveAttribute('aria-checked', 'true');
  }

  // 새로고침 → 시작 화면에 마지막 차시가 보이고, 거기로 들어가면 바꾼 값이 그대로다
  await page.reload();
  await expect(page.getByTestId('start-lesson')).toContainText('7차시');
  await page.getByTestId('start-lesson').click();
  await expect(page.getByTestId('lesson-title')).toContainText('7차시');

  await expect(page.getByTestId('tempo')).toContainText('70');
  await openTempo(page);
  expect(await Promise.all(OPTIONS.map((id) => page.getByTestId(id).getAttribute('aria-checked')))).toEqual(DEFAULT_OPTIONS.map((v) => String(v !== 'true')));
  await closeTempo(page);
  for (const id of TOGGLES) await expect(page.getByTestId(id), `${id} 새로고침 뒤`).toHaveAttribute('aria-checked', 'true');
});
