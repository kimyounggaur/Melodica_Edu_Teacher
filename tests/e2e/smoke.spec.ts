import { expect, test } from '@playwright/test';

test('첫 화면이 열리고 한국어 문서이다', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  await expect(page.getByText('멜로디카 클래스 2.0 준비 중')).toBeVisible();
});
