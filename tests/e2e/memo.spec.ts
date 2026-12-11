import { expect } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { obscuredControls, overlaps, regionOf, stageInfo } from '../support/inspect';
import { itemTest } from '../support/pending';
import { openLesson } from '../support/screens';

// 인수 테스트(설계서 N0-3): A1·A2:memo · B9. 완성한 PR(N7-4)이 tests/pending.json에서 번호를 지운다.
screenAcceptance('memo');

itemTest('B9', '메모를 열어도 영역 겹침 0, 메모가 다른 조작을 가리지 않음', async ({ page }) => {
  await openLesson(page, 'L07');
  const { layout } = await stageInfo(page);
  await page.getByTestId('memo').click();
  await expect(page.getByTestId('memo-panel')).toBeVisible();
  await expect(page.getByTestId('memo-panel')).toContainText('학생 화면에도 보입니다');

  // 메모는 다른 영역 위에 뜨지 않고 자리를 바꿔 쓴다: 넓은 배치는 지금 패널, 좁은 배치는 건반 카드
  expect(await regionOf(page, 'memo-panel')).toBe(layout === 'wide' ? 'now' : 'keyboard');
  expect(await overlaps(page)).toEqual([]);

  // 메모 밖의 조작(위 줄·아래 줄·카드 머리말)은 하나도 덮이지 않는다. 메모 안은 스크롤하므로 보지 않는다.
  expect(await obscuredControls(page, '[data-testid="memo-panel"]')).toEqual([]);
});
