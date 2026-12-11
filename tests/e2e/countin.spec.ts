import { expect } from '@playwright/test';
import { boxesOf, intersects, overlaps, regionOf, stageInfo } from '../support/inspect';
import { itemTest } from '../support/pending';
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
