import { expect } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { regionOf, stageInfo } from '../support/inspect';
import { itemTest } from '../support/pending';
import { openLesson } from '../support/screens';

// 인수 테스트(설계서 N0-3): A1·A2·C1:pairs · B14. 완성한 PR(N5-3)이 tests/pending.json에서 번호를 지운다.
screenAcceptance('pairs');

itemTest('B14', '7차시 지금 패널에 라·시·높은 도 칩, 8차시 악보 카드에 지금 쌍과 두 음', async ({ page }) => {
  // 7차시: 라(A4)·시(B4)·높은 도(C5) 칩이 지금 패널(좁은 배치는 정보 띠)에 있다
  await openLesson(page, 'L07');
  const { layout } = await stageInfo(page);
  const panel = layout === 'wide' ? 'now' : 'info';
  for (const [midi, name] of [[69, '라'], [71, '시'], [72, '높은 도']] as const) {
    const chip = page.getByTestId(`note-chip-${midi}`);
    await expect(chip, `${name} 칩`).toBeVisible();
    await expect(chip).toContainText(name);
    expect(await regionOf(page, `note-chip-${midi}`), `${name} 칩이 있는 영역`).toBe(panel);
  }

  // 8차시: 악보 카드 머리말에 지금 쌍(처음 열면 도 ↔ 레), 오선에는 그 두 음
  await openLesson(page, 'L08');
  const picker = page.getByTestId('pair-picker');
  await expect(picker).toBeVisible();
  await expect(picker).toContainText('도');
  await expect(picker).toContainText('레');
  expect(await regionOf(page, 'pair-picker'), '음 쌍 고르기가 있는 영역').toBe('score');
  const midis = await page.locator('[data-testid^="staff-note-"]').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('data-midi')))]);
  expect(midis.sort()).toEqual(['60', '62']);
});
