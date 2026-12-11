import { expect, type Page } from '@playwright/test';
import { EXTRA } from '../support/hooks';
import { boxesOf, intersects, type Box } from '../support/inspect';
import { itemTest } from '../support/pending';
import { PAIR_IDS, PRACTICES, KIND_LESSONS, type LessonId } from '../support/screenNames';
import { openCheck, openLesson } from '../support/screens';

// 인수 테스트(설계서 N0-3): B7 · C3. 완성한 PR(N3-3)이 tests/pending.json에서 번호를 지운다.

const PAIR_COUNT = PAIR_IDS.length; // 도↔레 … 시↔높은 도

const STAFF = '[data-testid="staff"]';

/** 높은음자리표·박자표·첫 음표의 상자가 서로 겹치지 않는다. 음 지도(음 익히기 차시)에는 박자표가 없다. */
async function expectSymbolsApart(page: Page, where: string, timeSignature: 'required' | 'absent' | 'any') {
  await expect(page.getByTestId('staff'), `${where}: 악보`).toBeVisible();
  const clef = await boxesOf(page, `${STAFF} ${EXTRA.clef}`);
  const time = await boxesOf(page, `${STAFF} ${EXTRA.timeSignature}`);
  const notes = await boxesOf(page, `${STAFF} [data-testid^="staff-note-"]`);
  expect(clef, `${where}: 높은음자리표`).toHaveLength(1);
  if (timeSignature === 'required') expect(time, `${where}: 박자표`).toHaveLength(1);
  if (timeSignature === 'absent') expect(time, `${where}: 박자표(음 지도에는 없음)`).toHaveLength(0);
  expect(notes.length, `${where}: 음표`).toBeGreaterThan(0);

  const parts: Array<[string, Box]> = [['높은음자리표', clef[0]], ['첫 음표', notes[0]]];
  if (time[0]) parts.splice(1, 0, ['박자표', time[0]]);
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      expect(intersects(parts[i][1], parts[j][1]), `${where}: ${parts[i][0]}과(와) ${parts[j][0]}이(가) 겹침`).toBe(false);
    }
  }
}

itemTest('B7', '모든 연습 악보와 Q05에서 높은음자리표·박자표·첫 음표의 상자가 겹치지 않음', async ({ page }) => {
  // 음 익히기 차시: 고른 음을 온음표로 늘어놓은 음 지도
  for (const lesson of KIND_LESSONS.explore) {
    await openLesson(page, lesson);
    await expectSymbolsApart(page, `${lesson} 음 지도`, 'absent');
  }
  // 연습이 있는 차시: 연습마다
  for (const [lesson, pieces] of Object.entries(PRACTICES) as Array<[LessonId, readonly string[]]>) {
    for (const piece of pieces) {
      await openLesson(page, lesson);
      await page.getByTestId(`practice-${piece}`).click();
      await expectSymbolsApart(page, `${lesson} ${piece}`, 'required');
    }
  }
  // 8차시: 음 쌍 일곱 개. 부록 C의 `pair-{pieceId}` 이름이 'pair-pair-cd'인지 'pair-cd'인지 글로는 가려지지 않아서,
  // 펼침 안의 선택지(pair-picker 말고 pair-로 시작하는 것)를 차례대로 고른다.
  const options = page.locator('[data-testid^="pair-"]:not([data-testid="pair-picker"])');
  for (let i = 0; i < PAIR_COUNT; i++) {
    await openLesson(page, 'L08');
    await page.getByTestId('pair-picker').click();
    await expect(options).toHaveCount(PAIR_COUNT);
    await options.nth(i).click();
    await expectSymbolsApart(page, `L08 ${i + 1}번째 쌍`, 'required');
  }
  // 확인 화면의 Q05 (7차시의 첫 문제: C4·E4·G4·C5)
  await openCheck(page, 'L07');
  await expectSymbolsApart(page, 'Q05', 'any');
});

/** 음악 기호 문자: 악보 글꼴의 기호 영역(U+1D100~1D1FF)과 사용자 지정 영역(U+E000~F8FF) */
const MUSIC_GLYPH = /[\u{1D100}-\u{1D1FF}-]/u;

itemTest('C3', '악보 영역에 음악 기호 문자(U+1D100~1D1FF, U+E000~F8FF) 0개, 기호는 path', async ({ page }) => {
  const targets: Array<[LessonId, string | null]> = [['L05', null], ['L10', 'rhythm-c'], ['L11', 'tie-demo']];
  for (const [lesson, piece] of targets) {
    await openLesson(page, lesson);
    if (piece) await page.getByTestId(`practice-${piece}`).click();
    await expect(page.getByTestId('staff')).toBeVisible();
    const found = await page.evaluate(() => {
      const score = document.querySelector('[data-region="score"]');
      if (!score) throw new Error('악보 카드(data-region="score")가 없습니다');
      const symbols = [...score.querySelectorAll('[data-symbol]')];
      return {
        text: score.textContent ?? '',
        symbols: symbols.length,
        notPath: symbols.filter((s) => s.tagName.toLowerCase() !== 'path' && !s.querySelector('path')).length,
        fontTexts: [...score.querySelectorAll('text')].filter((t) => /bravura|petaluma|leland|musicalsymbols/i.test(getComputedStyle(t).fontFamily)).length,
      };
    });
    const where = piece ? `${lesson} ${piece}` : lesson;
    expect(MUSIC_GLYPH.test(found.text), `${where}: 악보 영역 글자에 음악 기호 문자`).toBe(false);
    expect(found.symbols, `${where}: 기호(data-symbol)`).toBeGreaterThan(0);
    expect(found.notPath, `${where}: path가 아닌 기호`).toBe(0);
    expect(found.fontTexts, `${where}: 악보 글꼴로 쓴 글자`).toBe(0);
  }
});
