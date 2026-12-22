import { expect, test, type Page } from '@playwright/test';
import { openLesson } from '../support/screens';

// 6차시 3D 건반. 불러오는 동안은 2D 건반이 보이므로, 여기서는 반드시 3D 가 다 뜬 뒤(data-status=ready)를 시험한다.

async function open3D(page: Page) {
  await openLesson(page, 'L06');
  await expect(page.getByTestId('hand3d')).toHaveAttribute('data-status', 'ready', { timeout: 20000 });
}

test('3D 가 뜬 뒤에도 건반은 2D 와 같은 이름·역할을 가진다', async ({ page }) => {
  await open3D(page);
  await expect(page.getByTestId('keyboard')).toHaveCount(1);
  await expect(page.getByTestId('keyboard').getByRole('button')).toHaveCount(13);
  await expect(page.getByTestId('key-60')).toHaveAttribute('aria-label', '도 C4 건반');
  await expect(page.getByTestId('key-60')).toHaveAttribute('data-state', 'now');
});

test('건반을 누르고 있는 동안 pressed 가 된다 (옆모습 칸 아래의 건반 포함)', async ({ page }) => {
  await open3D(page);
  for (const midi of [60, 61, 64, 71, 72]) {
    const key = page.getByTestId(`key-${midi}`);
    await key.hover();
    await page.mouse.down();
    await expect(key).toHaveAttribute('data-state', 'pressed');
    await page.mouse.up();
    await expect(key).not.toHaveAttribute('data-state', 'pressed');
  }
});

test('손가락 번호표 다섯 개가 보인다', async ({ page }) => {
  await open3D(page);
  for (const finger of [1, 2, 3, 4, 5]) await expect(page.getByTestId(`finger-badge-${finger}`)).toBeVisible();
});

test('계이름 여덟 개가 3D 칸 안에 보인다 (옆모습 칸에 가려지지 않는다)', async ({ page }) => {
  await open3D(page);
  const stage = (await page.getByTestId('hand3d').boundingBox())!;
  for (const midi of [60, 62, 64, 65, 67, 69, 71, 72]) {
    const box = (await page.getByTestId(`hand3d-name-${midi}`).boundingBox())!;
    expect(box.y, `${midi} 위`).toBeGreaterThanOrEqual(stage.y);
    expect(box.y + box.height, `${midi} 아래`).toBeLessThanOrEqual(stage.y + stage.height);
  }
});

test('지금 음의 손가락 번호표만 강조한다', async ({ page }) => {
  await open3D(page);
  await expect(page.getByTestId('finger-badge-1')).toHaveAttribute('data-active', 'true');
  await expect(page.locator('[data-testid^="finger-badge-"][data-active="true"]')).toHaveCount(1);
});

test('무대가 줄어도 건반 버튼이 그림 자리에 놓인다', async ({ page }) => {
  await open3D(page);
  const stage = (await page.getByTestId('hand3d').boundingBox())!;
  const first = (await page.getByTestId('key-60').boundingBox())!;
  const last = (await page.getByTestId('key-72').boundingBox())!;
  // 건반 여덟 개는 칸 폭의 대부분(약 78%)을 고르게 차지한다
  expect((last.x + last.width - first.x) / stage.width).toBeGreaterThan(0.72);
  expect((first.x - stage.x) / stage.width).toBeLessThan(0.12);
});
