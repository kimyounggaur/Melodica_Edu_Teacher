// 화면마다 같은 내용을 재는 인수 테스트 (설계서 N0-3 표의 A1:화면 · A2:화면 · C1:화면)
import { expect, type Page } from '@playwright/test';
import { iconOnlyButtons, controlCount, measureContrast, measureText } from './inspect';
import { itemTest } from './pending';
import { C1_SCREENS, type ScreenName } from './screenNames';
import { SCREEN_VIEWS } from './screens';

/** 한 화면의 모든 상태(SCREEN_VIEWS)를 돌며 재고, 어긋난 것을 "상태: 내용"으로 모아 돌려준다 */
async function eachState(
  screen: ScreenName,
  page: Page,
  measure: (state: string) => Promise<string[]>,
): Promise<{ states: number; problems: string[] }> {
  let states = 0;
  const problems: string[] = [];
  for (const view of SCREEN_VIEWS[screen]) {
    await view.run(page, async (state) => {
      states++;
      for (const p of await measure(`${view.label} · ${state}`)) problems.push(p);
    });
  }
  return { states, problems };
}

export function screenAcceptance(screen: ScreenName) {
  itemTest(`A1:${screen}`, '학생용 글자는 무대 기준 30 이상, 교사용은 18 이상', async ({ page }) => {
    const { states, problems } = await eachState(screen, page, async (where) => {
      const { samples, violations } = await measureText(page);
      const out = violations.map((v) => `${where}: "${v.text}" ${v.stagePx}px (${v.audience} ${v.min} 이상이어야 함)`);
      if (samples === 0) out.push(`${where}: 잴 글자가 하나도 없습니다`);
      return out;
    });
    expect(states).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  });

  itemTest(`A2:${screen}`, '글자 대비 4.5:1 이상, 학생용 7:1 이상 (보통·높게)', async ({ page }) => {
    for (const mode of ['normal', 'high'] as const) {
      if (mode === 'high') {
        // 설정 저장값(7.4)을 바꿔 두면 이후 새로 여는 화면이 고대비로 시작한다.
        await page.addInitScript(() =>
          localStorage.setItem('melodica.v2.settings', JSON.stringify({ state: { contrast: 'high' }, version: 2 })),
        );
      }
      const { states, problems } = await eachState(screen, page, async (where) => {
        const attr = await page.locator('html').getAttribute('data-contrast');
        const label = `${mode === 'high' ? '높게' : '보통'} · ${where}`;
        const out: string[] = [];
        if (mode === 'high' && attr !== 'high') out.push(`${label}: html[data-contrast="high"]가 아닙니다`);
        const { violations, measured, unmeasured } = await measureContrast(page);
        for (const v of violations) out.push(`${label}: "${v.text}" ${v.ratio}:1 (${v.audience} ${v.min} 이상이어야 함)`);
        if (measured === 0) out.push(`${label}: 대비를 잰 글자가 하나도 없습니다`);
        // 바탕이 이미지·그라데이션이라 못 잰 글자가 많으면 이 검사가 헛도는 것이다.
        if (unmeasured > measured * 0.2) out.push(`${label}: 바탕을 못 잰 글자가 너무 많습니다 (${unmeasured}/${measured + unmeasured})`);
        return out;
      });
      expect(states).toBeGreaterThan(0);
      expect(problems).toEqual([]);
    }
  });

  if (C1_SCREENS.includes(screen)) {
    itemTest(`C1:${screen}`, '건반을 뺀 조작 24개 이하, 아이콘만 있는 버튼 0', async ({ page }) => {
      const { states, problems } = await eachState(screen, page, async (where) => {
        const out: string[] = [];
        const count = await controlCount(page);
        if (count > 24) out.push(`${where}: 조작 ${count}개 (24 이하여야 함)`);
        if (count === 0) out.push(`${where}: 조작을 하나도 못 찾았습니다`);
        for (const b of await iconOnlyButtons(page)) out.push(`${where}: 글자 없는 버튼 ${b}`);
        return out;
      });
      expect(states).toBeGreaterThan(0);
      expect(problems).toEqual([]);
    });
  }
}
