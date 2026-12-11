import { expect, type Page } from '@playwright/test';
import { EXTRA } from '../support/hooks';
import { boxesOf, intersects, type Box } from '../support/inspect';
import { itemTest } from '../support/pending';
import { openLesson } from '../support/screens';
import type { LessonId } from '../support/screenNames';

// 인수 테스트(설계서 N0-3): B10 · B11. 완성한 PR(N3-2)이 tests/pending.json에서 번호를 지운다.

const first = async (page: Page, selector: string): Promise<Box | undefined> => (await boxesOf(page, selector))[0];

itemTest('B10', '건반 그림의 이름 띠·손·묶음 글자·머리말이 겹치지 않음', async ({ page }) => {
  // 1차시는 손 없이 묶음 글자, 나머지는 손과 이름 띠. `hand`는 손 그림 자신의 상자여야 한다(건반 전체를 덮는 판이 아님).
  const cases: Array<{ lesson: LessonId; parts: string[] }> = [
    { lesson: 'L01', parts: ['group-bracket-2', 'group-bracket-3'] },
    { lesson: 'L02', parts: ['hand'] },
    { lesson: 'L05', parts: ['hand'] },
    { lesson: 'L07', parts: ['hand'] },
    { lesson: 'L09', parts: ['hand'] },
  ];
  for (const { lesson, parts } of cases) {
    await openLesson(page, lesson);
    const boxes: Array<[string, Box]> = [];
    const named: Array<[string, string]> = [
      ['이름 띠', EXTRA.nameBand],
      ['머리말', EXTRA.keyboardHeader],
      ...parts.map((p): [string, string] => [p, `[data-testid="${p}"]`]),
    ];
    for (const [name, selector] of named) {
      const box = await first(page, selector);
      expect(box, `${lesson}: ${name}이(가) 보여야 합니다`).toBeDefined();
      boxes.push([name, box as Box]);
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        expect(intersects(boxes[i][1], boxes[j][1]), `${lesson}: ${boxes[i][0]}과(와) ${boxes[j][0]}이(가) 겹침`).toBe(false);
      }
    }
  }
});

itemTest('B11', '손 번호는 손끝 배지 한 벌뿐 (건반 쪽 번호 0개)', async ({ page }) => {
  await openLesson(page, 'L02'); // 도 자리 · 손이 보이는 차시
  for (const n of [1, 2, 3, 4, 5]) {
    await expect(page.getByTestId(`finger-badge-${n}`), `손끝 배지 ${n}`).toHaveCount(1);
  }
  // 건반 카드 안에서 1~5만 적힌 글자는 배지 안의 것뿐이다
  const digits = await page.evaluate(() => {
    const card = document.querySelector('[data-region="keyboard"]');
    if (!card) throw new Error('건반 카드(data-region="keyboard")가 없습니다');
    const inBadge: string[] = [];
    const elsewhere: string[] = [];
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent?.trim() ?? '';
      if (!/^[1-5]$/.test(text)) continue;
      (n.parentElement?.closest('[data-testid^="finger-badge-"]') ? inBadge : elsewhere).push(text);
    }
    return { inBadge, elsewhere };
  });
  expect(digits.inBadge.sort()).toEqual(['1', '2', '3', '4', '5']);
  expect(digits.elsewhere, '건반 쪽(손끝 배지 밖)의 손 번호').toEqual([]);

  // 손이 없는 1차시에는 배지도 없다
  await openLesson(page, 'L01');
  await expect(page.locator('[data-testid^="finger-badge-"]')).toHaveCount(0);
});
