import { expect, test, type Page } from '@playwright/test';
import { lessonRegions } from '../../src/stage/regions';
import { near, settle, staffBoxes, staffSize, type StaffBox } from '../support/drawing';
import { EXTRA, MUSIC_GLYPH as MUSIC_GLYPH_CHARS } from '../support/hooks';
import { boxesOf, intersects, stageInfo, type Box } from '../support/inspect';
import { itemTest } from '../support/pending';
import { PAIR_IDS, PRACTICES, KIND_LESSONS, type LessonId } from '../support/screenNames';
import { openCheck, openLesson, waitForStage } from '../support/screens';

// 인수 테스트(설계서 N0-3): B7 · C3. 연습·확인 화면이 생기는 N4~N6에서 tests/pending.json의 번호를 지운다(맨 아래의 '악보 그림' 묶음이 그 전에 같은 검사를 악보 구역에서 돈다).
// C3 는 10·11차시에서 리듬 C·붙임줄을 고를 수 있게 된 N5-5 가 지웠고, B7 은 확인 화면의 Q05(N6-1)가 생겨서 N6-1 이 지웠다.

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
      // 12차시는 열면 확인 화면이 기본이라, 연습을 고르는 복습 화면은 '보기'를 눌러 연다
      if (await page.getByTestId('check-question').isVisible()) await page.getByTestId('act-look').click();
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

// ── 악보 그림 (설계서 N3-3, 5.4) ──────────────────────────────────────────────────────────────────────
// 부품 모음의 '악보' 구역에서, 네 가지 화면 크기 모두에서 돈다. 아래 '정답'은 설계서 5.4의 규칙(온음계 단계, 박 칸마다 이름,
// 계속·쉼, 기둥 방향)에서 손으로 적은 값이다. layout.ts의 계산을 베껴 오지 않는다.
// 길이는 악보 그림 단위(= 무대 px: 오선 한 칸 20, 좁은 배치 16)로 잰다.

type ScoreCase = {
  id: string;
  /** 음표(소리를 새로 내는 음과 붙임줄로 이은 음)의 MIDI, 왼쪽부터 */
  notes: number[];
  /** 온음계 단계: C4 = 0, E4 = 2(맨 아랫줄), B4 = 6(셋째 줄), C5 = 7 */
  steps: number[];
  /** 박 칸마다 하나 */
  names: string[];
  /** 박자표의 분자. 음 지도(음 익히기 차시)에는 박자표가 없다 */
  meter: 3 | 4 | null;
  /** 마디선 개수(맨 끝 겹세로줄은 따로). 음 지도에는 마디선이 없다 */
  bars: number;
  /** 음표마다 기둥이 있는가: 4분·2분·점2분은 있고 온음표는 없다 */
  stems: boolean[];
  /** 점이 붙은 음표의 번호(점 2분음표). 점은 3박 음에만 붙는다 */
  dotted: number[];
  /**
   * 쉼표마다 모양, 왼쪽부터: 온쉼표(넷째 줄에 매달림) · 2분쉼표(셋째 줄 위에 얹힘) · 4분쉼표(셋째 줄이 가운데) · 점 2분쉼표(2분쉼표 + 점).
   * 3/4의 한 마디 쉼(3박)은 온쉼표이고, 4/4의 3박 쉼이 점 2분쉼표다
   */
  rests: Array<'whole' | 'half' | 'quarter' | 'dotted-half'>;
  /** 소리를 새로 내는 음표인가(붙임줄로 이은 뒤쪽 음은 아니다) */
  attacks: boolean[];
};
const yes = (n: number) => new Array<boolean>(n).fill(true);
const no = (n: number) => new Array<boolean>(n).fill(false);

const CASES: ScoreCase[] = [
  { id: 'steps', notes: [60, 62, 64, 65, 67, 65, 64, 62], steps: [0, 1, 2, 3, 4, 3, 2, 1], names: ['도', '레', '미', '파', '솔', '파', '미', '레'], meter: 4, bars: 1, stems: yes(8), dotted: [], rests: [], attacks: yes(8) },
  { id: 'rhythm-c', notes: [60, 62, 64], steps: [0, 1, 2], names: ['도', '계속', '레', '미'], meter: 4, bars: 0, stems: yes(3), dotted: [], rests: [], attacks: yes(3) },
  { id: 'tie', notes: [67, 67], steps: [4, 4], names: ['솔', '계속', '쉼', '쉼'], meter: 4, bars: 0, stems: yes(2), dotted: [], rests: ['half'], attacks: [true, false] },
  { id: 'long2', notes: [60], steps: [0], names: ['도', '계속', '쉼', '쉼'], meter: 4, bars: 0, stems: yes(1), dotted: [], rests: ['half'], attacks: yes(1) },
  { id: 'long4', notes: [60], steps: [0], names: ['도', '계속', '계속', '계속', '쉼', '쉼', '쉼', '쉼'], meter: 4, bars: 1, stems: no(1), dotted: [], rests: ['whole'], attacks: yes(1) },
  { id: 'high', notes: [65, 67, 69, 71, 72, 71, 69, 65], steps: [3, 4, 5, 6, 7, 6, 5, 3], names: ['파', '솔', '라', '시', '높은 도', '시', '라', '파'], meter: 4, bars: 1, stems: yes(8), dotted: [], rests: [], attacks: yes(8) },
  { id: 'rest3', notes: [60], steps: [0], names: ['도', '쉼', '쉼', '쉼'], meter: 4, bars: 0, stems: yes(1), dotted: [], rests: ['dotted-half'], attacks: yes(1) },
  { id: 'meter3', notes: [62, 64, 65], steps: [1, 2, 3], names: ['레', '계속', '계속', '미', '파', '쉼', '쉼', '쉼', '쉼'], meter: 3, bars: 2, stems: yes(3), dotted: [0], rests: ['quarter', 'whole'], attacks: yes(3) },
  { id: 'map-c', notes: [60, 62, 64, 65, 67], steps: [0, 1, 2, 3, 4], names: ['도', '레', '미', '파', '솔'], meter: null, bars: 0, stems: no(5), dotted: [], rests: [], attacks: yes(5) },
  { id: 'map-f', notes: [65, 67, 69, 71, 72], steps: [3, 4, 5, 6, 7], names: ['파', '솔', '라', '시', '높은 도'], meter: null, bars: 0, stems: no(5), dotted: [], rests: [], attacks: yes(5) },
  { id: 'q05', notes: [60, 64, 67, 72], steps: [0, 2, 4, 7], names: ['도', '미', '솔', '높은 도'], meter: null, bars: 0, stems: no(4), dotted: [], rests: [], attacks: yes(4) },
  { id: 'range', notes: [60, 64, 66, 67, 72, 81], steps: [0, 2, 3, 4, 7, 12], names: ['도', '미', '파♯', '솔', '높은 도', '라'], meter: null, bars: 0, stems: no(6), dotted: [], rests: [], attacks: yes(6) },
];

const caseOf = (id: string): ScoreCase => {
  const found = CASES.find((c) => c.id === id);
  if (!found) throw new Error(`악보 ${id}가 없습니다`);
  return found;
};

const cx = (b: Box) => b.x + b.width / 2;
const cy = (b: Box) => b.y + b.height / 2;
const right = (b: Box) => b.x + b.width;
const bottom = (b: Box) => b.y + b.height;
/** inner가 outer 안에 (허용 오차 안에서) 들어 있는가 */
const inside = (outer: Box, inner: Box, tol = 1) => inner.x >= outer.x - tol && inner.y >= outer.y - tol && right(inner) <= right(outer) + tol && bottom(inner) <= bottom(outer) + tol;
const spaceOf = (layout: 'wide' | 'narrow') => (layout === 'wide' ? 20 : 16);

/** 높은음자리표(부록 F의 advance 671) → 0.6칸 → 박자표(4/4는 470) → 1.5칸: 왼쪽 여백 24부터 첫 박 칸이 시작하는 곳 */
const notesStart = (space: number, timeSignature: boolean) => 24 + (671 / 250 + 0.6 + (timeSignature ? 470 / 250 : 0) + 1.5) * space;

async function chooseScore(page: Page, id: string) {
  const option = page.getByTestId(`staff-score-${id}`);
  await option.click();
  await expect(option).toHaveAttribute('data-state', 'checked');
}

async function openStaff(page: Page, options: { score?: string; contrast?: 'high' } = {}) {
  await page.goto(`/?gallery=1&section=staff${options.contrast ? '&contrast=high' : ''}`);
  await waitForStage(page);
  await expect(page.getByTestId('staff')).toBeVisible();
  if (options.score) await chooseScore(page, options.score);
  await settle(page);
}

/** 지금 박을 고른다(슬라이더). −1은 '없음' */
async function chooseBeat(page: Page, beat: number) {
  await page.getByTestId('staff-beat').fill(String(beat));
  await expect(page.getByTestId('staff-beat-value')).toHaveText(beat < 0 ? '없음' : String(beat + 1));
}

/** 오선 다섯 줄의 가운데 y, 위에서 아래로 */
const lineYs = async (page: Page) => (await staffBoxes(page, '[data-testid="staff-lines"] path')).map(cy).sort((a, b) => a - b);

/**
 * 이름 글자가 실제로 칠하는 곳(악보 그림 단위). 글꼴의 em 상자는 글자 크기의 1.47배 높이(30 → 44)라서 아래 가장자리를 넘어가 보여도
 * 글자는 넘지 않는다. 그래서 글꼴 상자가 아니라 canvas의 실제 먹물 범위로 잰다.
 */
const nameInk = (page: Page): Promise<Box[]> =>
  page.evaluate(() => {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) throw new Error('canvas를 쓸 수 없습니다');
    return [...document.querySelectorAll<SVGTextElement>('[data-testid="staff"] .staff-name')].map((el) => {
      const style = getComputedStyle(el);
      ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const m = ctx.measureText(el.textContent ?? '');
      const start = Number(el.getAttribute('x')) - m.width / 2; // text-anchor: middle
      const baseline = Number(el.getAttribute('y')) + 0.35 * parseFloat(style.fontSize); // dy=".35em"
      const x = start - m.actualBoundingBoxLeft;
      const y = baseline - m.actualBoundingBoxAscent;
      return { x, y, width: start + m.actualBoundingBoxRight - x, height: baseline + m.actualBoundingBoxDescent - y };
    });
  });

const headOf = async (page: Page, index: number): Promise<StaffBox> => {
  const [head] = await staffBoxes(page, `[data-testid="staff-note-${index}"] [data-symbol="notehead"]`);
  if (!head) throw new Error(`${index}번째 음표의 머리가 없습니다`);
  return head;
};

test.describe('악보 그림 (N3-3)', () => {
  let errors: string[] = [];
  test.beforeEach(({ page }) => {
    errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      // 앱 아이콘(favicon)은 N8-1(PWA)에서 넣는다
      if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errors.push(`console.error: ${m.text()} (${m.location().url})`);
    });
  });
  test.afterEach(() => {
    expect(errors, '악보를 그리는 동안 오류가 없다').toEqual([]);
  });

  test('악보 그림은 카드 안쪽 상자 크기 그대로이고, 오선은 다섯 줄 · 줄 사이 한 칸 · 그림 폭 전체', async ({ page }) => {
    await openStaff(page);
    const stage = await stageInfo(page);
    const space = spaceOf(stage.layout);
    const header = stage.layout === 'wide' ? 44 : 40;
    const region = lessonRegions(stage.width, stage.layout).score;
    if (!region) throw new Error('악보 카드의 자리(4.2·4.3)가 없습니다');
    const k = stage.rect.width / stage.width;
    const card = await page.getByTestId('staff-card').boundingBox();
    if (!card) throw new Error('악보 카드가 없습니다');
    near(card.width / k, region.width, 0.6, '카드 폭(무대 px)');
    near(card.height / k, region.height, 0.6, '카드 높이(무대 px)');
    const size = await staffSize(page);
    near(size.width, region.width - 48, 0.01, '그림 폭 = 카드 폭 − 안쪽 여백 24 × 2');
    near(size.height, region.height - header, 0.01, '그림 높이 = 카드 높이 − 머리말');

    const lines = await staffBoxes(page, '[data-testid="staff-lines"] path');
    expect(lines, '오선은 다섯 줄').toHaveLength(5);
    const ys = lines.map(cy).sort((a, b) => a - b);
    ys.slice(1).forEach((y, i) => near(y - ys[i], space, 0.3, `${i + 1}번째와 ${i + 2}번째 줄 사이(한 칸)`));
    for (const line of lines) {
      near(line.x, 0, 0.6, '오선의 왼쪽 끝');
      near(right(line), size.width, 0.6, '오선의 오른쪽 끝');
    }
  });

  test('모든 악보에서 높은음자리표 1 · 박자표 1(음 지도는 0) · 음표가 있고, 기호 상자가 겹치지 않으며, 기호는 모두 path다 (B7·C3의 악보 구역판)', async ({ page }) => {
    await openStaff(page);
    const size = await staffSize(page);
    const area: Box = { x: 0, y: 0, width: size.width, height: size.height };
    for (const c of CASES) {
      await chooseScore(page, c.id);
      const where = `악보 ${c.id}`;
      const clef = await staffBoxes(page, EXTRA.clef);
      const time = await staffBoxes(page, EXTRA.timeSignature);
      const notes = await staffBoxes(page, '[data-testid^="staff-note-"]');
      const rests = await staffBoxes(page, '[data-testid^="staff-rest-"]');
      expect(clef, `${where}: 높은음자리표`).toHaveLength(1);
      expect(time, `${where}: 박자표`).toHaveLength(c.meter === null ? 0 : 1);
      expect(notes, `${where}: 음표`).toHaveLength(c.notes.length);
      if (c.meter !== null) expect(await page.locator(`${STAFF} ${EXTRA.timeSignature}`).getAttribute('data-glyph'), `${where}: 박자표`).toBe(`${c.meter}/4`);

      // 기호 상자(높은음자리표 · 박자표 · 음표 · 쉼표)끼리 겹치지 않는다
      const parts: Array<[string, StaffBox]> = [
        ['높은음자리표', clef[0]],
        ...time.map((box): [string, StaffBox] => ['박자표', box]),
        ...notes.map((box, i): [string, StaffBox] => [`${i + 1}번째 음표`, box]),
        ...rests.map((box, i): [string, StaffBox] => [`${i + 1}번째 쉼표`, box]),
      ];
      for (let i = 0; i < parts.length; i++) {
        for (let j = i + 1; j < parts.length; j++) {
          expect(intersects(parts[i][1], parts[j][1]), `${where}: ${parts[i][0]}과(와) ${parts[j][0]}이(가) 겹침`).toBe(false);
        }
      }

      // 그리는 것은 모두 그림 상자 안에 들어 있다(카드 밖으로 나가거나 잘리지 않는다)
      const everything = await staffBoxes(page, '[data-symbol], .staff-line, .staff-ledger, .staff-stem, .staff-bar, .staff-bar-thick, .staff-tie');
      for (const part of everything) expect(inside(area, part), `${where}: 그림 상자 밖으로 나가는 요소 ${part.testid ?? part.text}`).toBe(true);
      for (const [i, ink] of (await nameInk(page)).entries()) expect(inside(area, ink), `${where}: ${i + 1}번째 이름 글자가 그림 상자 밖으로 나감`).toBe(true);

      // C3: 음악 기호 문자 0, 기호는 path, 악보 글꼴로 쓴 글자 0
      const found = await page.evaluate(() => {
        const card = document.querySelector('[data-testid="staff-card"]');
        if (!card) throw new Error('악보 카드가 없습니다');
        const symbols = [...card.querySelectorAll('[data-symbol]')];
        return {
          text: card.textContent ?? '',
          symbols: symbols.length,
          notPath: symbols.filter((s) => s.tagName.toLowerCase() !== 'path' && !s.querySelector('path')).length,
          fontTexts: [...card.querySelectorAll('text')].filter((t) => /bravura|petaluma|leland|musicalsymbols/i.test(getComputedStyle(t).fontFamily)).length,
        };
      });
      expect(MUSIC_GLYPH_CHARS.test(found.text), `${where}: 악보 카드 글자에 음악 기호 문자`).toBe(false);
      expect(found.symbols, `${where}: 기호(data-symbol)`).toBeGreaterThan(0);
      expect(found.notPath, `${where}: path가 아닌 기호`).toBe(0);
      expect(found.fontTexts, `${where}: 악보 글꼴로 쓴 글자`).toBe(0);
    }
  });

  test('음표의 세로 위치는 온음계 단계: y = 맨 아랫줄 − (단계 − 2) × 한 칸 ÷ 2 (E4 맨 아랫줄 · C4 아래 덧줄 · C5 셋째 칸)', async ({ page }) => {
    await openStaff(page);
    const space = spaceOf((await stageInfo(page)).layout);
    for (const c of CASES) {
      await chooseScore(page, c.id);
      const bottomLine = (await lineYs(page))[4];
      const heads = await staffBoxes(page, '[data-testid^="staff-note-"] [data-symbol="notehead"]');
      expect(heads, `악보 ${c.id}: 음표 머리`).toHaveLength(c.steps.length);
      heads.forEach((head, i) => near(cy(head), bottomLine - ((c.steps[i] - 2) * space) / 2, 1, `악보 ${c.id} ${i + 1}번째 음(MIDI ${c.notes[i]})의 머리 높이`));
      // 음 높이는 data-midi에 그대로 실린다(음 쌍 시험이 이 값으로 음을 모은다)
      const midis = await page.locator('[data-testid^="staff-note-"]').evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-midi'))));
      expect(midis, `악보 ${c.id}: data-midi`).toEqual(c.notes);
    }
    // 반음 차가 아니라 단계로 놓는다: F♯4는 F4와 같은 높이에 ♯만 붙는다
    await chooseScore(page, 'range');
    const sharps = await staffBoxes(page, '[data-testid^="staff-note-"] [data-symbol="accidental"]');
    expect(sharps, 'F♯4에만 ♯').toHaveLength(1);
    const f4 = await headOf(page, 2);
    near(cy(f4), (await lineYs(page))[4] - space / 2, 1, 'F♯4의 머리는 F4 자리(첫째 칸)');
    expect(right(sharps[0]) <= f4.x + 1, '♯은 머리 왼쪽').toBe(true);
  });

  test('덧줄: C4(아래)와 A5(위)에만 있고, 머리를 가로지르며 머리보다 양쪽으로 조금 길다', async ({ page }) => {
    await openStaff(page, { score: 'range' });
    const space = spaceOf((await stageInfo(page)).layout);
    const ys = await lineYs(page);
    const top = ys[0];
    const bottomLine = ys[4];
    const expected: Array<[number, number[]]> = [
      [0, [bottomLine + space]], // C4
      [1, []], // E4
      [2, []], // F♯4
      [3, []], // G4
      [4, []], // C5
      [5, [top - space]], // A5
    ];
    for (const [index, wanted] of expected) {
      const found = await staffBoxes(page, `[data-testid="staff-note-${index}"] .staff-ledger`);
      const where = `음 지도 range ${index + 1}번째 음`;
      expect(found, `${where}: 덧줄 개수`).toHaveLength(wanted.length);
      const head = await headOf(page, index);
      found.forEach((ledger, i) => {
        near(cy(ledger), wanted[i], 0.6, `${where}: 덧줄 높이`);
        near(cy(ledger), cy(head), 0.6, `${where}: 덧줄이 머리를 가로지름`);
        near(cx(ledger), cx(head), 0.8, `${where}: 덧줄이 머리 가운데에`);
        near(ledger.width, head.width + 0.8 * space, 1.5, `${where}: 덧줄은 머리보다 양쪽으로 0.4칸씩 길다`);
      });
    }
    // 곡에서도: 작은 계단의 첫 음 C4에만 덧줄
    await chooseScore(page, 'steps');
    expect(await staffBoxes(page, '[data-testid="staff-note-0"] .staff-ledger'), '작은 계단 C4의 덧줄').toHaveLength(1);
    expect(await staffBoxes(page, '[data-testid="staff-note-1"] .staff-ledger, [data-testid="staff-note-2"] .staff-ledger'), 'D4·E4에는 덧줄 없음').toHaveLength(0);
  });

  test('기둥: 4분·2분·점2분에만 있고(온음표는 없음), B4 아래 음은 위로 · B4부터 위 음은 아래로, 길이 3.5칸, 머리 가장자리에', async ({ page }) => {
    await openStaff(page);
    const space = spaceOf((await stageInfo(page)).layout);
    for (const c of CASES) {
      await chooseScore(page, c.id);
      for (let i = 0; i < c.notes.length; i++) {
        const where = `악보 ${c.id} ${i + 1}번째 음`;
        const stems = await staffBoxes(page, `[data-testid="staff-note-${i}"] .staff-stem`);
        expect(stems, `${where}: 기둥 개수`).toHaveLength(c.stems[i] ? 1 : 0);
        if (!c.stems[i]) continue;
        const [stem] = stems;
        const head = await headOf(page, i);
        const up = c.steps[i] < 6;
        expect(cy(stem) < cy(head), `${where}: 기둥은 ${up ? '위' : '아래'}로`).toBe(up);
        near(stem.height, 3.5 * space, 1.5, `${where}: 기둥 길이(3.5칸)`);
        near(cx(stem), up ? right(head) : head.x, 1.5, `${where}: 기둥은 머리의 ${up ? '오른쪽' : '왼쪽'} 가장자리에`);
      }
    }
  });

  test('쉼표와 점: 온쉼표는 넷째 줄에 매달리고 · 2분쉼표는 셋째 줄 위에 얹히고 · 4분쉼표는 셋째 줄이 가운데 · 3/4의 한 마디 쉼은 온쉼표 · 점은 점 2분음표에만, 머리 오른쪽 0.4칸', async ({ page }) => {
    await openStaff(page);
    const space = spaceOf((await stageInfo(page)).layout);
    const unit = (value: number) => (value / 250) * space; // 부록 F의 상자 값(1칸 = 250)을 그림 단위로
    // 부록 F: 온쉼표 (−9 … 135)는 넷째 줄(위에서 둘째), 2분쉼표 (−142 … 2)와 4분쉼표 (−373 … 375)는 셋째 줄(가운데)이 원점
    const BOX = {
      whole: { line: 1, top: -9, bottom: 135 },
      half: { line: 2, top: -142, bottom: 2 },
      'dotted-half': { line: 2, top: -142, bottom: 2 },
      quarter: { line: 2, top: -373, bottom: 375 },
    } as const;
    for (const c of CASES) {
      await chooseScore(page, c.id);
      const where = `악보 ${c.id}`;
      const ys = await lineYs(page);
      const rests = await staffBoxes(page, '[data-testid^="staff-rest-"] [data-symbol="rest"]');
      expect(rests, `${where}: 쉼표 개수`).toHaveLength(c.rests.length);
      rests.forEach((box, i) => {
        const form = BOX[c.rests[i]];
        near(box.y, ys[form.line] + unit(form.top), 1, `${where} ${i + 1}번째 쉼표(${c.rests[i]}): 위쪽`);
        near(bottom(box), ys[form.line] + unit(form.bottom), 1, `${where} ${i + 1}번째 쉼표(${c.rests[i]}): 아래쪽`);
      });

      // 점 2분쉼표의 점: 쉼표 오른쪽 0.4칸, 셋째 줄 바로 위 칸
      const dottedRests = rests.filter((_, i) => c.rests[i] === 'dotted-half');
      const restDots = await staffBoxes(page, '[data-testid^="staff-rest-"] [data-symbol="dot"]');
      expect(restDots, `${where}: 쉼표의 점`).toHaveLength(dottedRests.length);
      restDots.forEach((dot, i) => {
        near(dot.x, right(dottedRests[i]) + 0.4 * space, 1, `${where}: 쉼표의 점은 쉼표 오른쪽에서 0.4칸`);
        near(cy(dot), ys[2] - space / 2, 1, `${where}: 쉼표의 점은 셋째 줄 바로 위 칸`);
      });

      const dots = await staffBoxes(page, '[data-symbol="dot"]');
      expect(dots, `${where}: 점 개수(점 2분음표와 점 2분쉼표에만)`).toHaveLength(c.dotted.length + dottedRests.length);
      for (const index of c.dotted) {
        const head = await headOf(page, index);
        const [dot] = await staffBoxes(page, `[data-testid="staff-note-${index}"] [data-symbol="dot"]`);
        expect(dot, `${where}: ${index + 1}번째 음표의 점`).toBeTruthy();
        near(dot.x, right(head) + 0.4 * space, 1, `${where}: 점은 머리 오른쪽에서 0.4칸 띄운다`);
        near(dot.width, unit(100), 1, `${where}: 점의 크기(0.4칸)`);
        // 칸 안의 음은 머리와 같은 높이, 줄 위의 음은 한 칸 위 빈 칸에 찍는다
        near(cy(dot), c.steps[index] % 2 === 0 ? cy(head) - space / 2 : cy(head), 1, `${where}: 점의 높이`);
      }
    }
  });

  test('음표와 쉼표 그룹의 표시: data-attack(소리를 새로 내는 음) · data-tied(붙임줄 뒤쪽 음) · data-current(지금 박이 없으면 모두 false)', async ({ page }) => {
    await openStaff(page);
    for (const c of CASES) {
      await chooseScore(page, c.id);
      const where = `악보 ${c.id}`;
      const marks = await page.locator('[data-testid^="staff-note-"]').evaluateAll((els) =>
        els.map((el) => ({ attack: el.getAttribute('data-attack'), tied: el.getAttribute('data-tied'), current: el.getAttribute('data-current') })),
      );
      expect(marks.map((m) => m.attack), `${where}: data-attack`).toEqual(c.attacks.map(String));
      expect(marks.map((m) => m.tied), `${where}: data-tied`).toEqual(c.attacks.map((attack) => (attack ? null : 'true')));
      expect(marks.map((m) => m.current), `${where}: 음표의 data-current`).toEqual(c.attacks.map(() => 'false'));
      const restMarks = await page.locator('[data-testid^="staff-rest-"]').evaluateAll((els) => els.map((el) => el.getAttribute('data-current')));
      expect(restMarks, `${where}: 쉼표의 data-current`).toEqual(c.rests.map(() => 'false'));
    }
  });

  test('이름 줄: 박 칸마다 하나 · 첫 칸에 계이름 · 더 긴 음은 "계속" · 쉼은 칸마다 "쉼" · 학생용 글자 30', async ({ page }) => {
    await openStaff(page);
    for (const c of CASES) {
      await chooseScore(page, c.id);
      const where = `악보 ${c.id}`;
      const cells = await page.locator('[data-testid^="name-cell-"]').evaluateAll((els) =>
        els.map((el) => ({ kind: el.getAttribute('data-kind'), text: el.textContent ?? '' })),
      );
      expect(
        cells.map((cell) => cell.text),
        `${where}: 이름 줄`,
      ).toEqual(c.names);
      cells.forEach((cell, i) => {
        const kind = c.names[i] === '계속' ? 'continue' : c.names[i] === '쉼' ? 'rest' : 'name';
        expect(cell.kind, `${where} ${i + 1}번째 칸의 종류`).toBe(kind);
      });
      const texts = await page.locator('.staff-name').evaluateAll((els) =>
        els.map((el) => ({ audience: el.getAttribute('data-audience'), fontSize: getComputedStyle(el).fontSize })),
      );
      expect(texts, `${where}: 이름 글자 개수`).toHaveLength(c.names.length);
      for (const text of texts) {
        expect(text.audience, `${where}: 학생용 글자`).toBe('student');
        expect(text.fontSize, `${where}: 이름 글자 크기(지금 칸이 없으면 모두 30)`).toBe('30px');
      }
      // 이름 줄은 한 줄에 놓인다
      const boxes = await staffBoxes(page, '.staff-name');
      for (const box of boxes) near(cy(box), cy(boxes[0]), 0.6, `${where}: 이름 줄의 높이`);
      // 이름 글자는 오선·음표·덧줄·기둥·붙임줄 아래에 있고, 서로 겹치지 않는다
      const ink = await nameInk(page);
      const symbols = await staffBoxes(page, '[data-symbol], .staff-stem, .staff-ledger, .staff-tie');
      const lowest = Math.max(...symbols.map(bottom));
      ink.forEach((box, i) => expect(box.y, `${where}: ${i + 1}번째 이름 글자가 기호보다 아래(기호 맨 아래 ${lowest.toFixed(1)})`).toBeGreaterThanOrEqual(lowest));
      for (let i = 1; i < ink.length; i++) expect(intersects(ink[i - 1], ink[i]), `${where}: ${i}번째와 ${i + 1}번째 이름이 겹침`).toBe(false);
    }
  });

  test('가로 배치: 박 칸 폭 = (남은 폭) ÷ (전체 박 수), 8박이면 넓은 배치 약 149 · 좁은 배치 약 148. 음표는 칸 가운데, 마디선은 칸 경계', async ({ page }) => {
    await openStaff(page, { score: 'steps' });
    const stage = await stageInfo(page);
    const space = spaceOf(stage.layout);
    const size = await staffSize(page);
    const start = notesStart(space, true);
    const cell = (size.width - start) / 8;
    // 설계서 5.4의 숫자: 무대 폭 1920(넓은 배치)이면 약 149, 좁은 배치(1440)이면 약 148
    if (stage.width === 1920) near(cell, 149, 0.5, '박 칸 폭(넓은 배치, 설계서 "약 149")');
    if (stage.layout === 'narrow') near(cell, 148, 0.5, '박 칸 폭(좁은 배치, 설계서 "약 148")');

    const names = await staffBoxes(page, '.staff-name');
    const heads = await staffBoxes(page, '[data-testid^="staff-note-"] [data-symbol="notehead"]');
    expect(names).toHaveLength(8);
    expect(heads).toHaveLength(8);
    names.forEach((name, i) => near(cx(name), start + (i + 0.5) * cell, 0.8, `${i + 1}번째 이름 칸의 가운데`));
    heads.forEach((head, i) => near(cx(head), start + (i + 0.5) * cell, 1, `${i + 1}번째 음표 머리의 가운데(박 칸 가운데)`));

    // 마디선: 4박째와 5박째 사이(칸 경계). 맨 끝은 얇은 줄 + 굵은 줄의 겹세로줄이고, 굵은 줄의 오른쪽 끝이 그림의 오른쪽 끝
    const bars = await staffBoxes(page, '[data-testid="staff-bars"] > path');
    expect(bars, '마디선').toHaveLength(1);
    near(cx(bars[0]), start + 4 * cell, 0.8, '마디선은 4박째 칸의 끝');
    const ys = await lineYs(page);
    near(bars[0].y, ys[0], 1.2, '마디선의 위쪽 끝은 맨 윗줄');
    near(bottom(bars[0]), ys[4], 1.2, '마디선의 아래쪽 끝은 맨 아랫줄');
    const final = await staffBoxes(page, '[data-testid="staff-final-bar"] path');
    expect(final, '겹세로줄(얇은 줄 + 굵은 줄)').toHaveLength(2);
    const [thin, thick] = final;
    near(cx(thick), size.width - 0.25 * space, 1, '굵은 줄(0.5칸 굵기)의 오른쪽 끝은 그림의 오른쪽 끝');
    expect(cx(thin) < cx(thick) - 0.25 * space, '얇은 줄은 굵은 줄 왼쪽').toBe(true);
    const strokes = await page.evaluate(() => [...document.querySelectorAll('[data-testid="staff-final-bar"] path')].map((el) => parseFloat(getComputedStyle(el).strokeWidth)));
    expect(strokes[1], '굵은 줄이 얇은 줄보다 굵다').toBeGreaterThan(strokes[0] * 2);

    // 음 지도: 박자표가 없어도 첫 칸은 높은음자리표 뒤 0.6 + 1.5칸에서 시작하고, 마디선은 없다
    await chooseScore(page, 'q05');
    const mapStart = notesStart(space, false);
    const mapCell = (size.width - mapStart) / 4;
    const mapHeads = await staffBoxes(page, '[data-testid^="staff-note-"] [data-symbol="notehead"]');
    mapHeads.forEach((head, i) => near(cx(head), mapStart + (i + 0.5) * mapCell, 1, `음 지도 ${i + 1}번째 음표 머리의 가운데`));
    expect(await staffBoxes(page, '[data-testid="staff-bars"] path'), '음 지도에는 마디선도 겹세로줄도 없다').toHaveLength(0);

    // 3/4: 3박마다 마디선
    await chooseScore(page, 'meter3');
    const start3 = notesStart(space, true); // 3/4의 폭도 4/4와 같다: 3(421)보다 4(470)가 넓은 쪽이 폭
    const cell3 = (size.width - start3) / 9;
    const bars3 = await staffBoxes(page, '[data-testid="staff-bars"] > path');
    expect(bars3, '3/4의 마디선').toHaveLength(2);
    bars3.forEach((bar, i) => near(cx(bar), start3 + 3 * (i + 1) * cell3, 1, `3/4의 ${i + 1}번째 마디선`));
  });

  test('붙임줄: 이은 두 머리 사이에 곡선 하나, 기둥 반대쪽. 이음이 없는 악보에는 없다', async ({ page }) => {
    await openStaff(page, { score: 'tie' });
    const ties = await staffBoxes(page, '[data-testid^="staff-tie-"]');
    expect(ties, '붙임줄').toHaveLength(1);
    expect(ties[0].testid).toBe('staff-tie-0-1');
    const h0 = await headOf(page, 0);
    const h1 = await headOf(page, 1);
    expect(ties[0].x, '곡선은 첫 머리 가운데부터').toBeGreaterThanOrEqual(cx(h0) - 1);
    expect(right(ties[0]), '곡선은 둘째 머리 가운데까지').toBeLessThanOrEqual(cx(h1) + 1);
    // 솔(G4)은 B4 아래라 기둥이 위로 서고, 곡선은 머리 아래쪽
    expect(ties[0].y, '곡선은 머리 아래쪽(기둥 반대쪽)').toBeGreaterThanOrEqual(cy(h0) - 1);
    expect(ties[0].height, '곡선은 얇다(한 칸 이하)').toBeLessThanOrEqual(spaceOf((await stageInfo(page)).layout));
    for (const c of CASES.filter((item) => item.id !== 'tie')) {
      await chooseScore(page, c.id);
      expect(await staffBoxes(page, '[data-testid^="staff-tie-"]'), `악보 ${c.id}에는 붙임줄이 없다`).toHaveLength(0);
    }
  });

  test('커서: 지금 음의 머리 뒤에 key-now 색 원, 소리를 새로 내는 음에만 시작 고리, 붙임줄의 뒤 음에는 고리 없음, 쉼에서는 쉼표 테두리', async ({ page }) => {
    await openStaff(page, { score: 'steps' });
    const cursor = page.getByTestId('staff-cursor');
    await expect(cursor, '지금 박이 없으면 커서가 없다').toHaveCount(0);

    // 작은 계단의 3번째 음(미)
    await chooseBeat(page, 2);
    await expect(cursor).toHaveCount(1);
    await expect(cursor).toHaveAttribute('data-kind', 'note');
    await expect(cursor).toHaveAttribute('data-index', '2');
    await expect(cursor).toHaveAttribute('data-attack', 'true');
    const head = await headOf(page, 2);
    const disc = (await staffBoxes(page, '[data-testid="staff-cursor"] .staff-cursor-disc'))[0];
    const ring = (await staffBoxes(page, '[data-testid="staff-start-mark"]'))[0];
    near(cx(disc), cx(head), 1, '원의 가운데는 머리 가운데(가로)');
    near(cy(disc), cy(head), 1, '원의 가운데는 머리 가운데(세로)');
    expect(inside(disc, head), '원이 머리를 감싼다').toBe(true);
    expect(ring, '소리를 새로 내는 음에는 시작 고리').toBeTruthy();
    expect(inside(ring, disc), '고리가 원을 감싼다').toBe(true);
    const space = spaceOf((await stageInfo(page)).layout);
    near(disc.width, 1.9 * space, 1.2, '원의 지름은 1.9칸(반지름 0.95칸)');
    near(ring.width, 2.4 * space, 1.2, '고리의 지름은 2.4칸(반지름 1.2칸)');
    expect(ring.width - disc.width, '고리는 원보다 뚜렷이(0.3칸 넘게) 크다').toBeGreaterThan(0.3 * space);
    const currentNotes = await page.locator('[data-testid^="staff-note-"]').evaluateAll((els) => els.map((el) => el.getAttribute('data-current')));
    expect(currentNotes, '지금 음의 그룹만 data-current').toEqual(currentNotes.map((_, i) => String(i === 2)));
    const painted = await page.evaluate(() => {
      const note = document.querySelector('[data-testid="staff-note-2"] [data-symbol="notehead"]');
      const probe = document.createElement('span');
      probe.style.color = 'var(--key-now)';
      document.body.append(probe);
      const keyNow = getComputedStyle(probe).color;
      probe.remove();
      const circle = document.querySelector('.staff-cursor-disc');
      if (!note || !circle) throw new Error('머리나 커서 원이 없습니다');
      const r = note.getBoundingClientRect();
      return { onTop: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === note, fill: getComputedStyle(circle).fill, keyNow };
    });
    expect(painted.fill, '원의 색은 key-now').toBe(painted.keyNow);
    expect(painted.onTop, '원은 음표 뒤에 그려진다(머리를 가리지 않는다)').toBe(true);
    // 지금 칸의 이름만 굵게 34
    const cells = await page.locator('[data-testid^="name-cell-"]').evaluateAll((els) =>
      els.map((el) => ({ current: el.getAttribute('data-current'), size: getComputedStyle(el.querySelector('text') as Element).fontSize })),
    );
    expect(cells.map((cell) => cell.current)).toEqual(cells.map((_, i) => String(i === 2)));
    expect(cells.map((cell) => cell.size)).toEqual(cells.map((_, i) => (i === 2 ? '34px' : '30px')));

    // 붙임줄: 앞 음은 고리 있음, 뒤 음은 고리 없음
    await chooseScore(page, 'tie');
    await chooseBeat(page, 0);
    await expect(cursor).toHaveAttribute('data-index', '0');
    await expect(cursor).toHaveAttribute('data-attack', 'true');
    await expect(page.getByTestId('staff-start-mark')).toHaveCount(1);
    await chooseBeat(page, 1);
    await expect(cursor).toHaveAttribute('data-index', '1');
    await expect(cursor).toHaveAttribute('data-attack', 'false');
    await expect(page.getByTestId('staff-start-mark'), '붙임줄의 뒤 음에는 새 시작 표시가 없다').toHaveCount(0);
    await expect(page.getByTestId('name-cell-1')).toHaveAttribute('data-current', 'true');

    // 쉼: 쉼표 주위에 테두리, 앞 음에 머물지 않는다. 쉼이 두 박이면 박마다 이름 칸이 차례로 지금이 된다
    await chooseBeat(page, 2);
    await expect(cursor).toHaveAttribute('data-kind', 'rest');
    await expect(cursor).toHaveAttribute('data-index', '2');
    await expect(page.getByTestId('staff-rest-2'), '지금 쉼표의 그룹').toHaveAttribute('data-current', 'true');
    await expect(page.getByTestId('staff-note-1'), '앞 음의 그룹은 지금이 아니다').toHaveAttribute('data-current', 'false');
    const outline = (await staffBoxes(page, '[data-testid="staff-cursor"] .staff-cursor-rest'))[0];
    const rest = (await staffBoxes(page, '[data-testid="staff-rest-2"]'))[0];
    expect(inside(outline, rest), '테두리가 쉼표를 감싼다').toBe(true);
    await expect(page.getByTestId('staff-start-mark')).toHaveCount(0);
    await expect(page.getByTestId('name-cell-2')).toHaveAttribute('data-current', 'true');
    await expect(page.getByTestId('name-cell-3')).toHaveAttribute('data-current', 'false');
    await chooseBeat(page, 3);
    await expect(cursor).toHaveAttribute('data-index', '2');
    await expect(page.getByTestId('name-cell-2')).toHaveAttribute('data-current', 'false');
    await expect(page.getByTestId('name-cell-3')).toHaveAttribute('data-current', 'true');

    // 긴 음: 음은 그대로, "계속" 칸이 박마다 지금이 된다
    await chooseScore(page, 'long4');
    await chooseBeat(page, 2);
    await expect(cursor).toHaveAttribute('data-kind', 'note');
    await expect(cursor).toHaveAttribute('data-index', '0');
    for (let n = 0; n < 8; n++) await expect(page.getByTestId(`name-cell-${n}`)).toHaveAttribute('data-current', String(n === 2));
    const whole = await headOf(page, 0);
    const wholeDisc = (await staffBoxes(page, '[data-testid="staff-cursor"] .staff-cursor-disc'))[0];
    near(cx(wholeDisc), cx(whole), 1, '온음표에서도 원은 머리 가운데');
    near(cy(wholeDisc), cy(whole), 1, '온음표에서도 원은 머리 가운데(세로)');

    // 음 지도: 고른 음이 지금이다
    await chooseScore(page, 'q05');
    await chooseBeat(page, 3);
    await expect(cursor).toHaveAttribute('data-index', '3');
    const high = await headOf(page, 3);
    const highDisc = (await staffBoxes(page, '[data-testid="staff-cursor"] .staff-cursor-disc'))[0];
    near(cx(highDisc), cx(high), 1, '음 지도의 지금 음');
    near(cy(highDisc), cy(high), 1, '음 지도의 지금 음(세로)');
    await chooseBeat(page, -1);
    await expect(cursor, '쉬는 박에는 강조가 꺼진다').toHaveCount(0);
  });

  test('계이름 가리기: 이름 글자가 사라지고 같은 자리에 빈 둥근 상자가 놓이며, 음표는 그대로다', async ({ page }) => {
    await openStaff(page);
    for (const id of ['steps', 'long4', 'range']) {
      const c = caseOf(id);
      await chooseScore(page, id);
      const where = `악보 ${id}`;
      const namesBefore = await staffBoxes(page, '.staff-name');
      const headsBefore = await staffBoxes(page, '[data-testid^="staff-note-"] [data-symbol="notehead"]');
      const toggle = page.getByTestId('staff-hide-names');
      await toggle.click();
      await expect(toggle).toBeChecked();
      expect(await staffBoxes(page, '.staff-name'), `${where}: 이름 글자`).toHaveLength(0);
      expect((await page.locator('[data-testid="name-row"]').textContent()) ?? '', `${where}: 이름 줄에 글자가 없다`).toBe('');
      const boxes = await staffBoxes(page, '.staff-name-box');
      expect(boxes, `${where}: 빈 상자는 박 칸마다`).toHaveLength(c.names.length);
      const cell = boxes.length > 1 ? cx(namesBefore[1]) - cx(namesBefore[0]) : 0;
      boxes.forEach((box, i) => {
        near(cx(box), cx(namesBefore[i]), 0.8, `${where}: ${i + 1}번째 상자는 이름이 있던 칸 가운데`);
        near(cy(box), cy(boxes[0]), 0.01, `${where}: 상자는 한 줄에`);
        near(box.height, 35, 1.5, `${where}: 상자 높이(34, 테두리를 더해 재면 36)`);
        if (cell) near(box.width, 0.7 * cell + 1, 2.5, `${where}: 상자 폭(칸의 0.7배, 테두리를 더해 재면 +2)`);
      });
      // 음표는 그대로, 상자는 어떤 기호와도 겹치지 않는다
      const headsAfter = await staffBoxes(page, '[data-testid^="staff-note-"] [data-symbol="notehead"]');
      headsAfter.forEach((head, i) => {
        near(head.x, headsBefore[i].x, 0.01, `${where}: 음표 위치(가로)`);
        near(head.y, headsBefore[i].y, 0.01, `${where}: 음표 위치(세로)`);
      });
      const symbols = await staffBoxes(page, '[data-symbol], .staff-stem, .staff-ledger, .staff-tie');
      for (const box of boxes) for (const symbol of symbols) expect(intersects(box, symbol), `${where}: 빈 상자와 기호가 겹침`).toBe(false);
      await toggle.click();
      await expect(toggle).not.toBeChecked();
      expect(await staffBoxes(page, '.staff-name'), `${where}: 다시 켜면 이름이 돌아온다`).toHaveLength(c.names.length);
      expect(await staffBoxes(page, '.staff-name-box')).toHaveLength(0);
    }
  });

  test('높은 대비: 오선 · 덧줄 · 기둥 · 마디선이 3px, 보통은 2px (토큰 --staff-line)', async ({ page }) => {
    for (const [contrast, width] of [['보통', '2px'], ['높게', '3px']] as const) {
      await openStaff(page, contrast === '높게' ? { score: 'steps', contrast: 'high' } : { score: 'steps' });
      const widths = await page.evaluate(() => {
        const px = (css: string) => [...document.querySelectorAll(`[data-testid="staff"] ${css}`)].map((el) => getComputedStyle(el).strokeWidth);
        return { line: px('.staff-line'), ledger: px('.staff-ledger'), stem: px('.staff-stem'), bar: px('.staff-bar') };
      });
      for (const [name, list] of Object.entries(widths)) {
        expect(list.length, `${contrast} 대비: ${name}`).toBeGreaterThan(0);
        for (const value of list) expect(value, `${contrast} 대비: ${name} 굵기`).toBe(width);
      }
    }
  });
});
