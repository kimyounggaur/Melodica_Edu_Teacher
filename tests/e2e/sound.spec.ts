import { expect } from '@playwright/test';
import { audioCounts, countAudio, resetOscillators } from '../support/audio';
import { itemTest } from '../support/pending';
import { openLesson, pressKey } from '../support/screens';

// 인수 테스트(설계서 N0-3): B1:keys. 완성한 PR(N4-3)이 tests/pending.json에서 번호를 지운다.
// 소리를 켜 두면 건반은 언제나 소리가 나고(결정 3), 손연습은 완전 무음이다(6.3).

const SETTLE = 250; // 소리 장치가 발음을 만들기까지 기다리는 시간(ms)

itemTest('B1:keys', '소리 켬: 보기·시범 듣기·함께 연주에서 건반 클릭 → 발음 1회, 손연습 → 0회, 소리 끔 → 0회', async ({ page }) => {
  await countAudio(page);
  await openLesson(page, 'L05');
  await expect(page.getByTestId('sound')).toHaveAttribute('data-sound-state', /on|pending/); // 기본은 켬

  /** 건반 C4를 한 번 누르고, 그 사이에 난 발음 수를 돌려준다 */
  const pressAndCount = async () => {
    await page.waitForTimeout(SETTLE);
    await resetOscillators(page);
    await pressKey(page, 60);
    await page.waitForTimeout(SETTLE);
    return (await audioCounts(page)).oscillators;
  };

  // 보기 (차시를 열면 활동은 보기)
  expect(await pressAndCount(), '보기').toBe(1);

  // 시범 듣기·함께 연주: 시작하면 앱이 내는 소리와 섞이므로, 바로 일시정지한 뒤에 건반 소리만 센다
  for (const name of ['listen', 'play'] as const) {
    const activity = page.getByTestId(`act-${name}`);
    await activity.click();
    await expect(activity).toHaveAttribute('data-state', 'running');
    await activity.click();
    await expect(activity).toHaveAttribute('data-state', 'paused');
    expect(await pressAndCount(), name === 'listen' ? '시범 듣기' : '함께 연주').toBe(1);
  }

  // 손연습: 완전 무음
  await page.getByTestId('act-hands').click();
  await expect(page.getByTestId('act-hands')).toHaveAttribute('data-state', 'running');
  expect(await pressAndCount(), '손연습').toBe(0);

  // 소리 끔: 어디서도 소리가 나지 않는다
  await page.getByTestId('act-look').click();
  await page.getByTestId('sound').click();
  await expect(page.getByTestId('sound')).toHaveAttribute('data-sound-state', 'off');
  expect(await pressAndCount(), '소리 끔').toBe(0);
});
