import { expect, test, type Page } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { obscuredControls, overlaps, regionOf, stageInfo } from '../support/inspect';
import { itemTest } from '../support/pending';
import { openLesson, waitForStage } from '../support/screens';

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

const ITEMS = ['음 위치', '손자리', '박과 쉼', '소리 시작', '편안한 자세'] as const;
const LEVELS = ['미확인', '혼자 가능', '힌트로 가능', '다시 연습'] as const;
const stored = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem('melodica.v2.observations') ?? 'null') as { state: { items: Record<string, string> } } | null)?.state.items ?? {});
const openMemo = async (page: Page, id: Parameters<typeof openLesson>[1] = 'L07') => {
  await openLesson(page, id);
  await page.getByTestId('memo').click();
  await expect(page.getByTestId('memo-panel')).toBeVisible();
};

test('메모 내용: 학생에게 보인다는 띠 · 목표 · 쉽게 시작하기 · 한 걸음 더 · 교재 쪽수', async ({ page }) => {
  await openMemo(page, 'L07');
  const panel = page.getByTestId('memo-panel');
  await expect(panel).toContainText('학생 화면에도 보입니다');
  await expect(panel).toContainText('오늘의 목표');
  await expect(panel).toContainText('파에 엄지를 놓고 라·시·높은 도를 연결해요.');
  await expect(panel).toContainText('쉽게 시작하기');
  await expect(panel).toContainText('라와 높은 도 두 음을 먼저 확인해요.');
  await expect(panel).toContainText('한 걸음 더');
  await expect(panel).toContainText('파를 도 자리와 파 자리에서 각각 손 몇 번으로 누르는지 말해요.');
  await expect(panel).toContainText('그림 교재 14, 15, 16쪽 기반 · 실제 자세와 소리는 교사가 확인합니다.');
  await expect(page.getByTestId('memo')).toHaveText('메모 닫기');
});

test('관찰: 5항목 × 4단계 버튼, 처음에는 모두 미확인, 누르면 바로 저장되고 새로고침 뒤에도 그대로, 차시마다 따로', async ({ page }) => {
  await openMemo(page, 'L07');
  for (const item of ITEMS) {
    for (const level of LEVELS) await expect(page.getByTestId(`observe-${item}-${level}`)).toBeVisible();
    await expect(page.getByTestId(`observe-${item}-미확인`)).toHaveAttribute('aria-checked', 'true');
  }
  await page.getByTestId('observe-음 위치-혼자 가능').click();
  await page.getByTestId('observe-손자리-힌트로 가능').click();
  await page.getByTestId('observe-손자리-다시 연습').click(); // 바꾸면 이전 칸은 풀린다
  await expect(page.getByTestId('observe-음 위치-혼자 가능')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('observe-음 위치-미확인')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('observe-손자리-힌트로 가능')).toHaveAttribute('aria-checked', 'false');
  expect(await stored(page)).toEqual({ 'L07:음 위치': '혼자 가능', 'L07:손자리': '다시 연습' });

  await page.reload();
  await waitForStage(page);
  await page.getByTestId('memo').click();
  await expect(page.getByTestId('observe-음 위치-혼자 가능')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('observe-손자리-다시 연습')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('observe-박과 쉼-미확인')).toHaveAttribute('aria-checked', 'true');

  // 다른 차시의 기록은 따로다
  await openMemo(page, 'L08');
  await expect(page.getByTestId('observe-음 위치-미확인')).toHaveAttribute('aria-checked', 'true');
});

test('메모를 열면 재생이 일시정지되고, 활동 버튼을 누르면 메모가 저절로 닫히고 지금 패널(좁은 배치는 건반 카드)로 돌아온다', async ({ page }) => {
  await openLesson(page, 'L07');
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'running');
  await page.getByTestId('memo').click();
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'paused');
  await expect(page.getByTestId('memo-panel')).toBeVisible();
  await page.getByTestId('act-play').click();
  await expect(page.getByTestId('memo-panel')).toHaveCount(0);
  await expect(page.getByTestId('memo')).toHaveText('메모');
  await expect(page.getByTestId('key-60')).toBeVisible();
});

test("'메모 닫기'(패널 안 · 위 줄 버튼)와 Esc로 닫힌다", async ({ page }) => {
  await openMemo(page);
  await page.getByTestId('memo-close').click();
  await expect(page.getByTestId('memo-panel')).toHaveCount(0);
  await page.getByTestId('memo').click();
  await expect(page.getByTestId('memo-panel')).toBeVisible();
  await page.getByTestId('memo').click();
  await expect(page.getByTestId('memo-panel')).toHaveCount(0);
  await page.getByTestId('memo').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('memo-panel')).toHaveCount(0);
});

test('메모를 열어도 건반은 그대로 누를 수 있다(넓은 배치) · 메모 안 숫자 버튼이 가려지지 않는다', async ({ page }) => {
  await openMemo(page);
  const { layout } = await stageInfo(page);
  if (layout === 'wide') await expect(page.getByTestId('key-60')).toBeVisible();
  await page.getByTestId('memo-close').scrollIntoViewIfNeeded();
  await expect(page.getByTestId('memo-close')).toBeVisible();
});

test('확인 화면에서도 메모가 열리고 확인 영역 안에 머문다', async ({ page }) => {
  await openLesson(page, 'L05');
  await page.getByTestId('act-check').click();
  await expect(page.getByTestId('check-question')).toBeVisible();
  await page.getByTestId('memo').click();
  await expect(page.getByTestId('memo-panel')).toBeVisible();
  expect(await regionOf(page, 'memo-panel')).toBe('check-answers');
  expect(await overlaps(page)).toEqual([]);
});
