import { expect, test, type Page } from '@playwright/test';
import { itemTest } from '../support/pending';
import { openLesson, openStart, pickLesson, waitForStage } from '../support/screens';

// 인수 테스트(설계서 N0-3): B12. 시작 화면(N7-1)이 생기면 itemTest 쪽이 통과하고, 그 PR이 tests/pending.json에서 B12를 지운다.
// 아래 두 시험은 같은 흐름을 쓰되 차시에 들어가는 길만 다르다: B12는 시작 화면의 버튼, 대체 시험은 ?lesson=L07 주소(N4-2).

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

/** 바꾼 설정이 새로고침 뒤에도 그대로인지 보는 흐름. 차시에 들어가는 길(enter)과 다시 들어가는 길(reenter)만 시험마다 다르다 */
async function flipThenReload(page: Page, enter: () => Promise<void>, beforeReload: () => Promise<void>, reenter: () => Promise<void>) {
  await enter();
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

  await beforeReload();
  await page.reload();
  await reenter();
  await expect(page.getByTestId('lesson-title')).toContainText('7차시');

  await expect(page.getByTestId('tempo')).toContainText('70');
  await openTempo(page);
  expect(await Promise.all(OPTIONS.map((id) => page.getByTestId(id).getAttribute('aria-checked')))).toEqual(DEFAULT_OPTIONS.map((v) => String(v !== 'true')));
  await closeTempo(page);
  for (const id of TOGGLES) await expect(page.getByTestId(id), `${id} 새로고침 뒤`).toHaveAttribute('aria-checked', 'true');
}

itemTest('B12', '빠르기 펼침의 예비박·반복·박자 소리·시범음, 가리기 토글, 마지막 차시가 새로고침 뒤 그대로', async ({ page }) => {
  await flipThenReload(
    page,
    async () => {
      // 시작 화면에서 7차시 버튼으로 들어간다(마지막 차시 저장은 이렇게 열 때 생긴다)
      await openStart(page);
      await pickLesson(page, 'L07');
    },
    async () => {},
    async () => {
      // 새로고침 → 시작 화면에 마지막 차시가 보이고, 거기로 들어간다
      await expect(page.getByTestId('start-chip')).toContainText('7차시');
      await expect(page.getByTestId('start-sub')).toContainText('7차시');
      await page.getByTestId('start-lesson').click();
    },
  );
});

// B12 중 시작 화면이 필요한 부분을 뺀 대체 시험: 시작 화면(N7-1) 전에도 설정 저장이 사라지지 않았는지 지키려고 N4-3이 더했다.
// 마지막 차시는 시작 화면의 "이어서" 버튼 대신 저장소(7.4의 세션 키)에서 직접 읽는다.
test('B12 대체(시작 화면 없이): 빠르기 펼침 값·가리기 토글이 새로고침 뒤 그대로이고, 마지막 차시는 7차시로 저장된다', async ({ page }) => {
  await flipThenReload(
    page,
    () => openLesson(page, 'L07'),
    async () => {
      const raw = await page.evaluate(() => window.localStorage.getItem('melodica.v2.session'));
      expect(raw, '세션 저장소').not.toBeNull();
      expect(JSON.parse(raw ?? '{}').state.lessonId).toBe('L07');
    },
    async () => {
      await waitForStage(page);
    },
  );
});
