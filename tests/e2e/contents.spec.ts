import { expect, test } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { clipped, overlaps } from '../support/inspect';
import { openLesson } from '../support/screens';

// 인수 테스트(설계서 N0-3): A1·A2. 완성한 PR(N7-2)이 tests/pending.json에서 번호를 지운다.
screenAcceptance('contents');

const open = async (page: Parameters<typeof openLesson>[0], id: Parameters<typeof openLesson>[1] = 'L05') => {
  await openLesson(page, id);
  await page.getByTestId('contents').click();
  await expect(page.getByTestId('contents-dialog')).toBeVisible();
};

test('목차: 12개 차시 버튼이 모두 있고 지금 차시에 "지금", 확인 문항 수와 관찰 수가 보인다', async ({ page }) => {
  await open(page, 'L05');
  for (let n = 1; n <= 12; n++) await expect(page.getByTestId(`contents-dialog`).getByTestId(`lesson-L${String(n).padStart(2, '0')}`)).toBeVisible();
  const here = page.getByTestId('contents-dialog').getByTestId('lesson-L05');
  await expect(here).toContainText('지금');
  await expect(here).toContainText(/확인 \d+문항/);
  await expect(here).toContainText('관찰 0/5');
  await expect(page.getByTestId('contents-dialog').getByTestId('lesson-L06')).not.toContainText('지금');
  await expect(page.getByTestId('contents-dialog').getByText('지난번')).toHaveCount(0);
});

test('목차: 저장된 관찰이 "관찰 n/5"에 센다 (미확인은 세지 않는다)', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'melodica.v2.observations',
      JSON.stringify({ state: { items: { 'L05:음 위치': '혼자 가능', 'L05:손자리': '힌트로 가능', 'L05:박과 쉼': '미확인', 'L06:음 위치': '다시 연습' } }, version: 2 }),
    );
  });
  await open(page, 'L05');
  const dialog = page.getByTestId('contents-dialog');
  await expect(dialog.getByTestId('lesson-L05')).toContainText('관찰 2/5');
  await expect(dialog.getByTestId('lesson-L06')).toContainText('관찰 1/5');
  await expect(dialog.getByTestId('lesson-L07')).toContainText('관찰 0/5');
});

test('목차를 열면 재생이 일시정지되고, 차시를 누르면 대화상자가 닫히고 그 차시가 \'보기\'로 열린다', async ({ page }) => {
  await openLesson(page, 'L05');
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'running');
  await page.getByTestId('contents').click();
  await expect(page.getByTestId('contents-dialog')).toBeVisible();
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'paused');
  await page.getByTestId('contents-dialog').getByTestId('lesson-L08').click();
  await expect(page.getByTestId('contents-dialog')).toHaveCount(0);
  await expect(page.getByTestId('lesson-title')).toContainText('8차시');
  await expect(page.getByTestId('act-look')).toHaveAttribute('data-state', 'current');
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'idle');
});

test("'첫 화면으로': 재생을 멈추고 시작 화면으로 돌아가며, 하던 차시는 '지난번에 한 차시'로 남아 '수업 시작'으로 이어진다", async ({ page }) => {
  await openLesson(page, 'L05'); // 주소(?lesson=)로 들어와도 돌아갈 수 있다
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'running');
  await page.getByTestId('contents').click();
  await expect(page.getByTestId('contents-dialog')).toContainText('지금 하던 차시는 그대로 저장돼 있어요');
  await page.getByTestId('contents-home').click();
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await expect(page.getByTestId('contents-dialog')).toHaveCount(0);
  await expect(page.getByTestId('lesson-title')).toHaveCount(0);
  await expect(page.getByTestId('start-chip')).toHaveText('지난번에 한 차시 · 5차시');
  await page.getByTestId('start-lesson').click();
  await expect(page.getByTestId('lesson-title')).toContainText('5차시');
  await expect(page.getByTestId('act-look')).toHaveAttribute('data-state', 'current');
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'idle'); // 멈춘 채 처음부터
});

test('12차시를 고르면 확인 화면이 열린다(12차시만 \'확인\'으로 시작)', async ({ page }) => {
  await open(page, 'L05');
  await page.getByTestId('contents-dialog').getByTestId('lesson-L12').click();
  await expect(page.getByTestId('lesson-title')).toContainText('12차시');
  await expect(page.getByTestId('act-check')).toHaveAttribute('data-state', 'current');
});

test('Esc와 닫기로 닫히고, 닫으면 초점이 \'목차\' 버튼으로 돌아온다', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('contents-dialog')).toHaveCount(0);
  await expect(page.getByTestId('contents')).toBeFocused();
  await page.getByTestId('contents').click();
  await page.getByTestId('dialog-close').click();
  await expect(page.getByTestId('contents-dialog')).toHaveCount(0);
  await expect(page.getByTestId('lesson-title')).toContainText('5차시'); // 고르지 않았으니 그대로
});

test('초점이 대화상자 안에서만 돈다', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="contents-dialog"]'))).toBe(true);
  }
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="contents-dialog"]'))).toBe(true);
  }
});

test('목차: 잘리거나 겹치거나 가려진 곳이 없다', async ({ page }) => {
  await open(page);
  expect(await clipped(page)).toEqual([]);
  expect(await overlaps(page)).toEqual([]);
  // 대화상자 안의 조작은 모두 눌릴 수 있다(뒤의 수업 화면 조작은 대화상자가 덮는 것이 정상)
  const covered = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-testid="contents-dialog"] button')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !hit || !(el === hit || el.contains(hit));
      })
      .map((el) => el.getAttribute('data-testid') ?? el.textContent ?? ''),
  );
  expect(covered).toEqual([]);
  // 단원 카드가 대화상자 본문 안에 다 들어온다(스크롤 없이 12개 차시가 보인다)
  const fits = await page.evaluate(() => {
    const body = document.querySelector('[data-testid="contents-dialog"] .ui-dialog-body') as HTMLElement;
    return body.scrollHeight <= body.clientHeight + 1;
  });
  expect(fits).toBe(true);
});

test('목차 배치: 넓은 무대는 3열, 좁은 무대는 2열 (설계서 5.1과 같은 배치)', async ({ page }) => {
  await open(page);
  const layout = await page.locator('[data-stage]').first().getAttribute('data-layout');
  const columns = await page.getByTestId('contents-dialog').getByTestId('lesson-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(columns).toBe(layout === 'wide' ? 3 : 2);
});
