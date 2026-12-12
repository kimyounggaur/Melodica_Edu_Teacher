import { expect, test, type Page } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { audioCounts, countAudio, resetOscillators } from '../support/audio';
import { settle } from '../support/drawing';
import { boxesOf, clipped, controlCount, fitsInRegion, intersects, measureContrast, measureText, obscuredControls, overlaps, regionOf, stageInfo, textSizes } from '../support/inspect';
import { itemTest } from '../support/pending';
import { PAIR_IDS } from '../support/screenNames';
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

// ──────────────────────────────────────────────────────────────────────────────────────────────
// 두 음 연결 차시(8차시) 시험 (설계서 5.4·5.5·5.7, 6.1, N5-3). 네 가지 화면 크기 모두에서 돈다.
// 쌍마다 기대하는 값(두 음·손 번호·손자리)은 설계서 5.7의 쌍 목록과 5.5의 손자리 표(도 자리: 도 레 미 파 솔 = 손 1~5,
// 파 자리: 파 솔 라 시 높은 도 = 손 1~5)에서 손으로 옮겨 적었다 — 곡 자료에서 뽑으면 같이 틀리기 때문이다.
// 소리는 스피커로 듣지 않는다: 소리 장치의 발음 횟수를 센다(tests/support/audio.ts).
// ──────────────────────────────────────────────────────────────────────────────────────────────

type Position = 'c-position' | 'f-position';
type Pair = {
  id: string;
  label: string;
  /** 두 음(앞 음, 뒤 음) */
  notes: [number, number];
  names: [string, string];
  pitches: [string, string];
  position: Position;
  /** 이 손자리에서 두 음을 누르는 손가락 */
  fingers: [number, number];
};

/** 앞 4쌍은 도 자리, 뒤 3쌍은 파 자리 (5.7). 시 ↔ 높은 도는 파 자리라서 시는 손 4, 높은 도는 손 5다. */
const PAIRS: Pair[] = [
  { id: 'pair-cd', label: '도 ↔ 레', notes: [60, 62], names: ['도', '레'], pitches: ['C4', 'D4'], position: 'c-position', fingers: [1, 2] },
  { id: 'pair-de', label: '레 ↔ 미', notes: [62, 64], names: ['레', '미'], pitches: ['D4', 'E4'], position: 'c-position', fingers: [2, 3] },
  { id: 'pair-ef', label: '미 ↔ 파', notes: [64, 65], names: ['미', '파'], pitches: ['E4', 'F4'], position: 'c-position', fingers: [3, 4] },
  { id: 'pair-fg', label: '파 ↔ 솔', notes: [65, 67], names: ['파', '솔'], pitches: ['F4', 'G4'], position: 'c-position', fingers: [4, 5] },
  { id: 'pair-ga', label: '솔 ↔ 라', notes: [67, 69], names: ['솔', '라'], pitches: ['G4', 'A4'], position: 'f-position', fingers: [2, 3] },
  { id: 'pair-ab', label: '라 ↔ 시', notes: [69, 71], names: ['라', '시'], pitches: ['A4', 'B4'], position: 'f-position', fingers: [3, 4] },
  { id: 'pair-bc', label: '시 ↔ 높은 도', notes: [71, 72], names: ['시', '높은 도'], pitches: ['B4', 'C5'], position: 'f-position', fingers: [4, 5] },
];
const POSITION_TEXT: Record<Position, string> = { 'c-position': '도 자리', 'f-position': '파 자리' };
/** 손자리마다 손 1이 놓이는 건반: 도 자리는 도(60), 파 자리는 파(65) */
const HAND_ONE_KEY: Record<Position, number> = { 'c-position': 60, 'f-position': 65 };
/** 설계서 7.2: 8차시의 수행 지시. 쌍마다 따로 정한 지시는 없다 */
const INSTRUCTION = '앞 음을 떼며 다음 음을 눌러요. 두 음이 겹치지 않게 들어요.';

const SETTLE = 250; // 소리 장치가 발음을 만들기까지 기다리는 시간(ms)
const trigger = (page: Page) => page.getByTestId('pair-picker');
const popover = (page: Page) => page.getByTestId('pairs-popover');
const option = (page: Page, pair: Pair) => page.getByTestId(`pair-${pair.id}`);

/** 8차시를 열고 악보·건반·손이 자리 잡을 때까지 기다린다 */
async function openPairs(page: Page) {
  await openLesson(page, 'L08');
  await expect(trigger(page)).toBeVisible();
  await expect(page.getByTestId('staff')).toBeVisible();
  await settle(page);
}

/** 펼침을 열고 자리 잡을 때까지 기다린다 */
async function openPopover(page: Page) {
  await trigger(page).click();
  await expect(popover(page)).toBeVisible();
  await settle(page);
}

/** 펼침을 열어 그 쌍을 고른다. 고르면 펼침이 닫힌다 */
async function choose(page: Page, pair: Pair) {
  await trigger(page).click();
  await expect(option(page, pair)).toBeVisible();
  await option(page, pair).click();
  await expect(popover(page)).toHaveCount(0);
}

/** 건반 중 평범하지 않은 상태의 것: [건반 번호, 상태], 번호 순 */
async function markedKeys(page: Page): Promise<Array<[number, string]>> {
  const states = await page.evaluate(() =>
    [...document.querySelectorAll('[data-key]')].map((el) => [Number(el.getAttribute('data-midi')), el.getAttribute('data-state') ?? ''] as [number, string]),
  );
  return states.filter(([, state]) => state !== 'normal').sort((a, b) => a[0] - b[0]);
}

/** 악보의 음표(쉼표 제외)의 MIDI 번호, 왼쪽부터 */
const staffMidis = (page: Page): Promise<number[]> =>
  page.locator('[data-testid^="staff-note-"]').evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-midi'))));

/** 무대 안 요소의 가운데 x (화면 px) */
async function centerX(page: Page, testid: string): Promise<number> {
  const [box] = await boxesOf(page, `[data-testid="${testid}"]`);
  expect(box, `${testid} 상자`).toBeDefined();
  return box.x + box.width / 2;
}

/** 건반 한 칸의 화면 폭 */
async function keyWidth(page: Page): Promise<number> {
  const [box] = await boxesOf(page, '[data-testid="key-60"]');
  return box.width;
}

/** 지금 쌍이 화면 곳곳에 똑같이 반영됐는가: 펼침 버튼·악보 제목·오선·건반·손자리·지금 패널 */
async function expectPair(page: Page, pair: Pair, where: string): Promise<void> {
  const [a, b] = pair.notes;
  await expect(trigger(page), `${where}: 펼침 버튼 글자`).toHaveText(`음 쌍: ${pair.label}`);
  await expect(page.getByTestId('score-title'), `${where}: 악보 제목`).toContainText(`${pair.label} · 4/4`);
  expect(await staffMidis(page), `${where}: 오선의 음(앞 음·뒤 음을 두 번씩)`).toEqual([a, b, a, b]);
  expect(await markedKeys(page), `${where}: 건반 표시(지금 음 now, 이 차시의 다른 음 lesson, 나머지 없음)`).toEqual([[a, 'now'], [b, 'lesson']]);
  await expect(page.getByTestId('hand'), `${where}: 손자리`).toHaveAttribute('data-position', pair.position);
  await expect(page.getByTestId('now-note'), `${where}: 큰 계이름은 앞 음`).toHaveText(pair.names[0]);
  await expect(page.getByTestId('now-info'), `${where}: 음 정보는 이 손자리의 손 번호`).toHaveText(`${pair.pitches[0]} · 손 ${pair.fingers[0]}`);
  await expect(page.getByTestId('now-instruction'), `${where}: 수행 지시`).toHaveText(INSTRUCTION);
  // 가만히 있을 때 손은 준비 모양이다: 누르는 손가락이 없다
  await expect(page.locator('[data-testid^="finger-badge-"][data-active="true"]'), `${where}: 누르는 손가락`).toHaveCount(0);
}

test('시험의 전제: 쌍 일곱 개는 수업 내용의 이름(pair-cd … pair-bc)과 같고 앞 4쌍은 도 자리·뒤 3쌍은 파 자리다', () => {
  expect(PAIRS.map((p) => p.id)).toEqual([...PAIR_IDS]);
  expect(PAIRS.map((p) => p.position)).toEqual(['c-position', 'c-position', 'c-position', 'c-position', 'f-position', 'f-position', 'f-position']);
});

// ── 펼침 버튼 (악보 카드 머리말) ──────────────────────────────────────────────────────────────

test('음 쌍 펼침 버튼: 악보 카드 머리말 안, 이름 오른쪽에 "음 쌍: 도 ↔ 레"로 놓이고 잘리지 않는다 (5.4)', async ({ page }) => {
  await openPairs(page);
  const { scale, layout } = await stageInfo(page);
  await expect(trigger(page)).toHaveText('음 쌍: 도 ↔ 레'); // 처음 열면 첫 쌍
  expect(await regionOf(page, 'pair-picker'), '펼침 버튼이 놓인 영역').toBe('score');

  const geometry = await page.evaluate(() => {
    const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)?.getBoundingClientRect();
    const button = document.querySelector<HTMLElement>('[data-testid="pair-picker"]');
    const title = document.querySelector<HTMLElement>('[data-testid="score-title"]');
    const h = get('score-header');
    const t = get('score-title');
    const p = get('pair-picker');
    if (!button || !title || !h || !t || !p) throw new Error('score-header · score-title · pair-picker 중 없는 것이 있습니다');
    return {
      header: { left: h.left, right: h.right, top: h.top, bottom: h.bottom },
      title: { right: t.right, clippedText: title.scrollWidth > title.clientWidth + 1 },
      button: { left: p.left, right: p.right, top: p.top, bottom: p.bottom, width: p.width, height: p.height, clippedText: button.scrollWidth > button.clientWidth + 1 },
    };
  });
  const { header, title, button } = geometry;
  expect(button.left, '머리말 왼쪽').toBeGreaterThanOrEqual(header.left - 1);
  expect(button.right, '머리말 오른쪽').toBeLessThanOrEqual(header.right + 1);
  expect(button.top, '머리말 위').toBeGreaterThanOrEqual(header.top - 1);
  expect(button.bottom, '머리말 아래').toBeLessThanOrEqual(header.bottom + 1);
  expect(title.right, '이름과 펼침 버튼 사이가 8 이상').toBeLessThanOrEqual(button.left - 8 * scale + 0.5);
  expect(title.clippedText, '이름 글자가 잘림').toBe(false);
  expect(button.clippedText, '펼침 버튼 글자가 넘침').toBe(false);
  expect(button.width / scale, '폭 88 이상').toBeGreaterThanOrEqual(88 - 0.5);
  // 머리말이 44(좁은 배치 40)라서 머리말에서 4를 뺀 36(32)이다 — 4.6의 버튼 56 이상과 어긋나는 것은 5.4의 칩과 같은 사정이다
  expect(button.height / scale, '높이').toBeCloseTo(layout === 'wide' ? 36 : 32, 0);

  const [text] = (await textSizes(page)).filter((t) => t.text === '음 쌍: 도 ↔ 레');
  expect(text, '펼침 버튼 글자').toBeDefined();
  expect(text.audience, '교사용 글자').toBe('teacher');
  expect(text.px / scale, '교사용 글자 크기(무대 기준)').toBeCloseTo(22, 0);

  const fits = await fitsInRegion(page, 'pair-picker');
  expect(fits.ok, fits.why).toBe(true);
  expect(await clipped(page), '잘림').toEqual([]);
  expect(await overlaps(page), '영역 겹침').toEqual([]);
  expect(await obscuredControls(page), '가려진 조작').toEqual([]);
  expect(await controlCount(page), '조작 수(5.7 표: 18)').toBe(18);
});

test('처음 열면 첫 쌍(도 ↔ 레): 도 자리에서 도는 손 1, 오선에는 도 레 도 레, 건반에는 도(지금 음)와 레', async ({ page }) => {
  await openPairs(page);
  await expectPair(page, PAIRS[0], '처음 연 8차시');
  // 처음에는 손이 도 위에 있다
  const width = await keyWidth(page);
  expect(Math.abs((await centerX(page, 'finger-badge-1')) - (await centerX(page, 'key-60'))), '손 1은 도 위').toBeLessThan(width * 0.3);
});

// ── 펼침 ───────────────────────────────────────────────────────────────────────────────────────

test('펼치면 7쌍이 손자리별로 묶여 나온다: 도 자리 4쌍(도↔레 … 파↔솔), 파 자리 3쌍(솔↔라 … 시↔높은 도), 지금 쌍만 골라져 있다 (5.7)', async ({ page }) => {
  await openPairs(page);
  await expect(popover(page)).toHaveCount(0); // 열기 전에는 펼침이 없다
  await openPopover(page);

  // 묶음과 그 이름
  const groups = await page.getByTestId('pairs-list').locator('[data-testid^="pairs-group-"]').evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')));
  expect(groups, '묶음 차례').toEqual(['pairs-group-c-position', 'pairs-group-f-position']);
  await expect(page.getByTestId('pairs-caption-c-position')).toHaveText('도 자리');
  await expect(page.getByTestId('pairs-caption-f-position')).toHaveText('파 자리');
  for (const position of ['c-position', 'f-position'] as const) {
    const inGroup = page.getByTestId(`pairs-group-${position}`).locator('[data-testid^="pair-"]');
    await expect(inGroup, `${POSITION_TEXT[position]} 쌍`).toHaveText(PAIRS.filter((p) => p.position === position).map((p) => p.label));
  }

  // 선택지 7개: 펼침 버튼(pair-picker)을 뺀 pair-로 시작하는 것. 차례와 글자는 7쌍 그대로
  const options = page.locator('[data-testid^="pair-"]:not([data-testid="pair-picker"])');
  await expect(options).toHaveCount(7);
  await expect(options).toHaveText(PAIRS.map((p) => p.label));
  expect(await options.evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')))).toEqual(PAIRS.map((p) => `pair-${p.id}`));
  // 골라진 것은 지금 쌍 하나뿐이고(눌림 표시), 색만으로 알리지 않도록 체크 모양이 붙는다
  for (const pair of PAIRS) {
    await expect(option(page, pair), pair.label).toHaveAttribute('aria-pressed', pair.id === 'pair-cd' ? 'true' : 'false');
    await expect(option(page, pair).locator('svg'), `${pair.label}의 체크`).toHaveCount(pair.id === 'pair-cd' ? 1 : 0);
  }
  // 펼쳐도 쌍은 바뀌지 않는다
  await expect(trigger(page)).toHaveText('음 쌍: 도 ↔ 레');
});

test('펼침 모양: 펼침 버튼 바로 아래에 같은 왼쪽 끝으로 열리고, 선택지는 높이 56·폭 88 이상, 글자는 교사용 22이며 무대 안에 들어간다 (4.6·4.8)', async ({ page }) => {
  await openPairs(page);
  await openPopover(page);
  const { scale, rect } = await stageInfo(page);
  const [pop] = await boxesOf(page, '[data-testid="pairs-popover"]');
  const [button] = await boxesOf(page, '[data-testid="pair-picker"]');
  expect(pop, '펼침 상자').toBeDefined();
  const slack = 2; // 화면 px
  expect(pop.y, '펼침이 펼침 버튼 아래에서 시작').toBeGreaterThanOrEqual(button.y + button.height - slack);
  expect(pop.y - (button.y + button.height), '펼침 버튼과 펼침 사이(8 안팎)').toBeLessThanOrEqual(16 * scale);
  expect(Math.abs(pop.x - button.x), '왼쪽 끝이 같다').toBeLessThanOrEqual(slack * 2);
  expect(pop.x, '무대 왼쪽').toBeGreaterThanOrEqual(rect.x - 1);
  expect(pop.x + pop.width, '무대 오른쪽').toBeLessThanOrEqual(rect.x + rect.width + 1);
  expect(pop.y + pop.height, '무대 아래').toBeLessThanOrEqual(rect.y + rect.height + 1);

  const options = await boxesOf(page, '[data-testid^="pair-pair-"]');
  expect(options, '선택지 상자 수').toHaveLength(7);
  for (const [i, box] of options.entries()) {
    const where = PAIRS[i].label;
    expect(box.height / scale, `${where} 높이`).toBeGreaterThanOrEqual(56 - 0.6);
    expect(box.width / scale, `${where} 폭`).toBeGreaterThanOrEqual(88 - 0.6);
    expect(box.x, `${where}이 펼침 안(왼쪽)`).toBeGreaterThanOrEqual(pop.x - 1);
    expect(box.x + box.width, `${where}이 펼침 안(오른쪽)`).toBeLessThanOrEqual(pop.x + pop.width + 1);
    expect(box.y, `${where}이 펼침 안(위)`).toBeGreaterThanOrEqual(pop.y - 1);
    expect(box.y + box.height, `${where}이 펼침 안(아래)`).toBeLessThanOrEqual(pop.y + pop.height + 1);
    for (const other of options.slice(i + 1)) expect(intersects(box, other), `${where}이 다른 선택지와 겹침`).toBe(false);
  }
  // 앞 4쌍은 같은 줄(묶음)에 세로로, 뒤 3쌍은 옆 묶음에 세로로 놓인다
  expect(options[0].x, '도 자리 묶음 안에서 왼쪽 끝이 같다').toBeCloseTo(options[3].x, 0);
  expect(options[4].x, '파 자리 묶음은 도 자리 묶음 오른쪽').toBeGreaterThan(options[0].x + options[0].width);
  expect(options[4].x, '파 자리 묶음 안에서 왼쪽 끝이 같다').toBeCloseTo(options[6].x, 0);

  // 글자: 선택지와 묶음 이름은 모두 교사용 22 (HTML 글자의 계산된 크기는 무대 기준이다)
  const sizes = await popover(page).evaluate((root) =>
    [...root.querySelectorAll('.pp-caption, .hc-chip > span')].map((el) => ({ text: el.textContent?.trim() ?? '', px: parseFloat(getComputedStyle(el).fontSize) })),
  );
  expect(sizes.map((s) => s.text), '펼침 글자: 묶음 이름과 쌍 이름').toEqual(['도 자리', ...PAIRS.slice(0, 4).map((p) => p.label), '파 자리', ...PAIRS.slice(4).map((p) => p.label)]);
  for (const s of sizes) expect(s.px, `"${s.text}" 글자 크기(무대 기준)`).toBe(22);
  expect((await measureText(page)).violations, '글자 크기').toEqual([]);
  expect(await clipped(page), '잘림').toEqual([]);
  // 펼침이 다른 조작을 덮지 않는다(건반은 덮을 수 있다: 4.8은 펼침이 다른 영역 위에 뜨는 것을 허용한다)
  expect(await obscuredControls(page), '펼침에 가려진 조작').toEqual([]);
});

test('펼친 상태도 글자 대비 4.5:1 이상 (보통·높게)', async ({ page }) => {
  await openPairs(page);
  await openPopover(page);
  const normal = await measureContrast(page);
  expect(normal.violations, '보통 대비').toEqual([]);
  expect(normal.measured, '잰 글자가 있다').toBeGreaterThan(10);

  await page.addInitScript(() => localStorage.setItem('melodica.v2.settings', JSON.stringify({ state: { contrast: 'high' }, version: 2 })));
  await openPairs(page);
  await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
  await openPopover(page);
  const high = await measureContrast(page);
  expect(high.violations, '높은 대비').toEqual([]);
  expect(high.measured, '잰 글자가 있다').toBeGreaterThan(10);
});

// ── 고르기 ─────────────────────────────────────────────────────────────────────────────────────

test('쌍을 고르면 펼침 버튼·악보 제목·오선·건반·손자리·지금 패널이 모두 그 쌍을 따른다 — 7쌍 모두', async ({ page }) => {
  await openPairs(page);
  for (const pair of PAIRS) {
    await choose(page, pair);
    await expectPair(page, pair, pair.label);
  }
  // 거꾸로도: 마지막 쌍(시 ↔ 높은 도)에서 첫 쌍으로 돌아오면 처음 모습과 같다
  await choose(page, PAIRS[0]);
  await expectPair(page, PAIRS[0], '첫 쌍으로 되돌림');
});

test('고른 쌍은 펼침에서 골라진 것으로 보인다', async ({ page }) => {
  await openPairs(page);
  await choose(page, PAIRS[5]); // 라 ↔ 시
  await openPopover(page);
  for (const pair of PAIRS) await expect(option(page, pair), pair.label).toHaveAttribute('aria-pressed', pair.id === 'pair-ab' ? 'true' : 'false');
});

test('손이 쌍의 손자리로 옮겨 간다: 솔 ↔ 라에서 손 1이 파 위, 같은 자리의 쌍에서는 그대로, 도 ↔ 레로 돌아오면 도 위', async ({ page }) => {
  await openPairs(page);
  const width = await keyWidth(page);
  const handOnto = async (midi: number, message: string) => {
    await expect
      .poll(async () => Math.abs((await centerX(page, 'finger-badge-1')) - (await centerX(page, `key-${midi}`))), { message, timeout: 5_000 })
      .toBeLessThan(width * 0.3);
  };
  await handOnto(HAND_ONE_KEY['c-position'], '처음 손 1은 도 위');

  await choose(page, PAIRS[4]); // 솔 ↔ 라 (파 자리)
  await expect(page.getByTestId('hand')).toHaveAttribute('data-position', 'f-position');
  await handOnto(HAND_ONE_KEY['f-position'], '솔 ↔ 라에서 손 1은 파 위');
  // 파 자리에서 솔은 손 2, 라는 손 3: 지금 음(솔)의 번호가 정보에 나온다
  await expect(page.getByTestId('now-info')).toHaveText('G4 · 손 2');

  await choose(page, PAIRS[5]); // 라 ↔ 시 (같은 파 자리)
  await expect(page.getByTestId('hand')).toHaveAttribute('data-position', 'f-position');
  await page.waitForTimeout(300);
  await handOnto(HAND_ONE_KEY['f-position'], '같은 파 자리의 쌍에서는 손이 그대로');

  await choose(page, PAIRS[0]); // 도 ↔ 레 (도 자리)
  await expect(page.getByTestId('hand')).toHaveAttribute('data-position', 'c-position');
  await handOnto(HAND_ONE_KEY['c-position'], '도 ↔ 레로 돌아오면 손 1은 도 위');
});

test('고르기는 소리를 내지 않는다 — 쌍을 일곱 번 골라도 발음 0', async ({ page }) => {
  await countAudio(page);
  await openPairs(page);
  await page.waitForTimeout(SETTLE);
  await resetOscillators(page);
  for (const pair of PAIRS) await choose(page, pair);
  await page.waitForTimeout(SETTLE);
  expect((await audioCounts(page)).oscillators, '쌍을 일곱 번 고른 뒤 발음 수').toBe(0);
});

test('재생 중에 다른 쌍을 고르면 멈추고 그 쌍으로 바뀐다, 같은 쌍을 다시 누르면 아무 일도 없다 (6.1: 연습을 바꾸면 정지 후 적용)', async ({ page }) => {
  await openPairs(page);
  const listen = page.getByTestId('act-listen');
  await listen.click();
  await expect(listen).toHaveAttribute('data-state', 'running');

  // 지금 쌍을 다시 누르면 재생이 이어진다
  await trigger(page).click();
  await option(page, PAIRS[0]).click();
  await expect(popover(page)).toHaveCount(0);
  await expect(listen).toHaveAttribute('data-state', 'running');
  await expect(trigger(page)).toHaveText('음 쌍: 도 ↔ 레');

  // 다른 쌍을 고르면 멈추고 새 쌍이 된다
  await choose(page, PAIRS[4]);
  await expect(listen).toHaveAttribute('data-state', 'current');
  await expect(page.getByTestId('now-note')).toHaveAttribute('data-kind', 'idle');
  await expectPair(page, PAIRS[4], '재생 중에 솔 ↔ 라를 고른 뒤');
  await expect(page.getByTestId('board'), '8차시에는 숨·박 판이 없다').toHaveCount(0);
});

test('고른 쌍은 차시마다 저장돼서 새로 열어도 남고, 다른 차시에는 영향이 없다', async ({ page }) => {
  await openPairs(page);
  await choose(page, PAIRS[4]);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('melodica.v2.session') ?? '{}') as { state?: { perLesson?: Record<string, unknown> } });
  expect(saved.state?.perLesson?.L08, '저장된 8차시 선택').toEqual({ pairId: 'pair-ga' });
  expect(Object.keys(saved.state?.perLesson ?? {}), '다른 차시는 저장되지 않는다').toEqual(['L08']);

  await page.reload();
  await expect(trigger(page)).toBeVisible();
  await expectPair(page, PAIRS[4], '새로 연 뒤 솔 ↔ 라');

  // 다른 차시를 열었다 돌아와도 남는다
  await openLesson(page, 'L05');
  await openLesson(page, 'L08');
  await expect(trigger(page)).toHaveText('음 쌍: 솔 ↔ 라');
  await expect(page.getByTestId('hand')).toHaveAttribute('data-position', 'f-position');
});

// ── 닫기 ───────────────────────────────────────────────────────────────────────────────────────

test('펼침은 Esc·바깥 누름으로 닫히고, 닫아도 쌍은 그대로며, Esc 뒤 초점은 펼침 버튼으로 돌아온다', async ({ page }) => {
  await openPairs(page);
  await choose(page, PAIRS[3]); // 파 ↔ 솔

  await openPopover(page);
  await page.keyboard.press('Escape');
  await expect(popover(page)).toHaveCount(0);
  await expect(trigger(page)).toBeFocused();
  await expectPair(page, PAIRS[3], 'Esc로 닫은 뒤');

  await openPopover(page);
  await page.getByTestId('lesson-title').click(); // 펼침 밖(머리말의 이름)을 누른다
  await expect(popover(page)).toHaveCount(0);
  await expectPair(page, PAIRS[3], '바깥을 눌러 닫은 뒤');

  // 펼침 버튼을 다시 누르면 닫힌다(열고 닫는 버튼)
  await trigger(page).click();
  await expect(popover(page)).toBeVisible();
  await trigger(page).click();
  await expect(popover(page)).toHaveCount(0);
});

// ── 모든 쌍에서의 화면 ────────────────────────────────────────────────────────────────────────

test('모든 쌍에서 악보 카드·건반 카드·지금 패널이 잘리거나 겹치지 않고 글자가 기준 이상이다 (4.4·4.8)', async ({ page }) => {
  await openPairs(page);
  for (const pair of PAIRS) {
    await choose(page, pair);
    await settle(page);
    const where = pair.label;
    expect(await clipped(page), `${where}: 잘림`).toEqual([]);
    expect((await measureText(page)).violations, `${where}: 글자 크기`).toEqual([]);
    expect(await obscuredControls(page), `${where}: 가려진 조작`).toEqual([]);
    expect(await overlaps(page), `${where}: 영역 겹침`).toEqual([]);
    expect(await controlCount(page), `${where}: 조작 수`).toBe(18);
    for (const id of ['pair-picker', 'staff', 'keyboard']) {
      const fit = await fitsInRegion(page, id);
      expect(fit.ok, `${where}: ${fit.why}`).toBe(true);
    }
    // 손 번호 표지: 손이 보이는 차시라서 다섯 개가 있고 이 쌍의 손자리에 있다
    await expect(page.locator('[data-testid^="finger-badge-"]'), `${where}: 손끝 번호표`).toHaveCount(5);
  }
});
