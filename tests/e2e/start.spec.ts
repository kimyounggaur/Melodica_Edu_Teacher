import { expect } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { audioCounts, countAudio } from '../support/audio';
import { itemTest } from '../support/pending';
import { openStart, pressKey } from '../support/screens';

// 인수 테스트(설계서 N0-3): A1:start · A2:start · B1:first. 완성한 PR(N7-1)이 tests/pending.json에서 번호를 지운다.
screenAcceptance('start');

itemTest('B1:first', "시작 화면 '수업 시작' 한 번 → 소리 장치 1개, 이어 건반 클릭 → 발음", async ({ page }) => {
  await countAudio(page);
  await openStart(page);
  await page.getByTestId('start-lesson').click();
  await expect(page.getByTestId('lesson-title')).toBeVisible();
  expect((await audioCounts(page)).contexts).toBe(1);
  await pressKey(page, 60); // 처음 방문이면 1차시(도·높은 도), 건반 C4는 있다
  await expect.poll(async () => (await audioCounts(page)).oscillators).toBe(1);
  expect((await audioCounts(page)).contexts).toBe(1); // 건반을 눌러도 소리 장치는 늘지 않는다
});
