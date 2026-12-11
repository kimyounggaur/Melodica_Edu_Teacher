import { expect } from '@playwright/test';
import { itemTest } from '../support/pending';
import { openStart } from '../support/screens';

// 인수 테스트(설계서 N0-3): C2. 완성한 PR(N1-1)이 tests/pending.json에서 번호를 지운다.

itemTest('C2', '내장 글꼴 Noto Sans KR App이 불러와져 쓰임', async ({ page }) => {
  await openStart(page);
  const result = await page.evaluate(async () => {
    await document.fonts.ready;
    const name = (family: string) => family.replace(/["']/g, '').trim();
    const faces = [...document.fonts].filter((f) => name(f.family) === 'Noto Sans KR App');
    const stage = document.querySelector('[data-stage]');
    return {
      declared: faces.length,
      loaded: faces.filter((f) => f.status === 'loaded').length,
      stageFamily: stage ? getComputedStyle(stage).fontFamily : '',
    };
  });
  expect(result.declared, '@font-face로 선언된 Noto Sans KR App').toBeGreaterThan(0);
  expect(result.loaded, '실제로 불러와진 글꼴 파일').toBeGreaterThan(0);
  expect(result.stageFamily, '무대가 쓰는 글꼴').toContain('Noto Sans KR App');
});
