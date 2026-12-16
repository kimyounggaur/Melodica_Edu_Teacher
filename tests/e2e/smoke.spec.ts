import { expect, test } from '@playwright/test';

test('첫 화면(시작 화면)이 열리고 한국어 문서이다', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  await expect(page.getByRole('heading', { name: '멜로디카 클래스' })).toBeVisible();
  await expect(page.getByTestId('start-lesson')).toBeVisible();
});
