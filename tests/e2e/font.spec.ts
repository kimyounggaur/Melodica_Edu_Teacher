import { expect } from '@playwright/test';
import { itemTest } from '../support/pending';

// 인수 테스트(설계서 N0-3): C2. 완성한 PR(N1-1)이 tests/pending.json에서 번호를 지운다.
// 무대가 없는 첫 화면에서도 돌도록 [data-stage] 를 기다리지 않는다(무대는 N1-2에서 생긴다).

itemTest('C2', '내장 글꼴 Noto Sans KR App이 불러와져 쓰임', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#root > *').first()).toBeVisible(); // 앱은 글꼴을 부른 뒤에 그려진다
  const result = await page.evaluate(async () => {
    await document.fonts.ready;
    const name = (family: string) => family.replace(/["']/g, '').trim();
    const faces = [...document.fonts].filter((f) => name(f.family) === 'Noto Sans KR App');
    return {
      declared: faces.length,
      loaded: faces.filter((f) => f.status === 'loaded').length,
      bodyFamily: getComputedStyle(document.body).fontFamily,
      covers: document.fonts.check('30px "Noto Sans KR App"', '멜로디카 클래스 2.0'),
      fetched: performance.getEntriesByType('resource').map((e) => e.name).filter((url) => /noto-sans-kr-app[^/]*\.woff2$/.test(url)),
    };
  });
  expect(result.declared, '@font-face로 선언된 Noto Sans KR App').toBeGreaterThan(0);
  expect(result.loaded, '실제로 불러와진 글꼴 파일').toBeGreaterThan(0);
  expect(result.fetched, '앱과 함께 내려받은 woff2(기기 글꼴이 아님)').toHaveLength(1);
  expect(result.bodyFamily, '화면이 쓰는 글꼴').toContain('Noto Sans KR App');
  expect(result.covers, '화면 글자가 내장 글꼴에 모두 있음').toBe(true);
});
