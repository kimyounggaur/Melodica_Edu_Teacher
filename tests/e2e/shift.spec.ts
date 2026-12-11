import { expect } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { clipped, fitsInRegion } from '../support/inspect';
import { itemTest } from '../support/pending';
import { openLesson } from '../support/screens';

// 인수 테스트(설계서 N0-3): A1·A2·C1:shift · B8 · B13. 완성한 PR(N5-4)이 tests/pending.json에서 번호를 지운다.
screenAcceptance('shift');

itemTest('B8', '9차시 단계 목록과 두 버튼이 모두 보임(잘림 0)', async ({ page }) => {
  await openLesson(page, 'L09');
  const parts = ['shift-steps', ...[0, 1, 2, 3, 4].map((n) => `shift-step-${n}`), 'shift-next', 'shift-reset'];
  for (const id of parts) {
    await expect(page.getByTestId(id), id).toBeVisible();
    const { ok, why } = await fitsInRegion(page, id);
    expect(ok, why).toBe(true);
  }
  expect(await clipped(page)).toEqual([]);
});

itemTest('B13', '9차시는 손자리 이동 화면(숨 판이 아님)', async ({ page }) => {
  await openLesson(page, 'L09');
  await expect(page.getByTestId('shift-steps')).toBeVisible();
  await expect(page.getByTestId('board')).toHaveCount(0);

  // 3·4차시는 반대로 숨·박 판이고 손자리 이동 단계 목록은 없다
  await openLesson(page, 'L04');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('shift-steps')).toHaveCount(0);
});
