import { expect } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { KEY_CORRECT } from '../support/hooks';
import { itemTest } from '../support/pending';
import { openCheck, openLesson } from '../support/screens';

// 인수 테스트(설계서 N0-3): A1·A2·C1:check · B4 · B5 · C4. 완성한 PR(N6-1)이 tests/pending.json에서 번호를 지운다.
screenAcceptance('check');

itemTest('B4', 'Q01 정답 보기 → C4·C5·C6 세 건반 모두 정답 표시', async ({ page }) => {
  await openCheck(page, 'L01'); // 1차시의 첫 문제가 Q01
  await expect(page.getByTestId('check-question')).toContainText('도를 모두 찾아보세요');

  // 공개 전에는 정답을 암시하는 표시가 하나도 없다
  await expect(page.locator(`[data-key][data-result="${KEY_CORRECT}"]`)).toHaveCount(0);

  await page.getByTestId('reveal').click();
  for (const midi of [60, 72, 84]) {
    const key = page.getByTestId(`key-${midi}`);
    await expect(key, `key-${midi}`).toHaveAttribute('data-result', KEY_CORRECT);
    await expect(key, `key-${midi}의 글자`).toContainText('정답');
    await expect(key, `key-${midi}의 이름`).toContainText('도');
  }
  // 정답은 도 세 개뿐이다
  await expect(page.locator(`[data-key][data-result="${KEY_CORRECT}"]`)).toHaveCount(3);
});

itemTest('B5', '선택형 정답 보기 → 정답 선택지에 "정답" 글자와 data-result="correct"', async ({ page }) => {
  await openCheck(page, 'L02'); // Q02: 오른손 중지는 손 몇 번일까요? 정답은 손 3
  const choices = page.locator('[data-testid^="choice-"]');
  await expect(choices).toHaveCount(5);
  const hand = (n: number) => choices.filter({ hasText: new RegExp(`^\\s*손 ${n}`) });

  // 공개 전: 정답이 드러나지 않는다
  for (const result of await choices.evaluateAll((els) => els.map((e) => e.getAttribute('data-result')))) {
    expect(['none', 'chosen']).toContain(result);
  }

  // 아무것도 고르지 않고 공개: 정답 선택지에 "정답" 글자와 data-result="correct" (색만으로 알리지 않는다)
  await page.getByTestId('reveal').click();
  await expect(hand(3)).toHaveAttribute('data-result', 'correct');
  await expect(hand(3)).toContainText('정답');
  await expect(hand(2)).toHaveAttribute('data-result', 'none');

  // 다시 가리고, 틀린 답(손 2)을 고른 뒤 공개: 정답은 그대로, 고른 답은 글자로 표시
  await page.getByTestId('reveal').click(); // '정답 다시 가리기'
  await hand(2).click();
  await expect(hand(2)).toHaveAttribute('data-result', 'chosen');
  await page.getByTestId('reveal').click();
  await expect(hand(3)).toHaveAttribute('data-result', 'correct');
  await expect(hand(3)).toContainText('정답');
  await expect(hand(2)).toHaveAttribute('data-result', 'chosen-wrong');
  await expect(hand(2)).toContainText('고른 답');
});

itemTest('C4', '확인 화면에 정지·빠르기·가리기 토글·손자리 버튼이 없음', async ({ page }) => {
  // 수업 화면에는 있는 조작이 확인 화면에서는 사라진다 (7차시는 손자리 버튼이 있는 차시)
  await openLesson(page, 'L07');
  const controls = ['stop', 'tempo', 'toggle-names', 'toggle-fingers', 'toggle-hand', 'position-toggle'];
  for (const id of controls) await expect(page.getByTestId(id), `수업 화면의 ${id}`).toBeVisible();

  await openCheck(page, 'L07');
  for (const id of controls) await expect(page.getByTestId(id), `확인 화면의 ${id}`).toBeHidden();
});
