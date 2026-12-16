import { expect, test, type Page } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { boxesOf, clipped, controlCount, fitsInRegion, measureText, overlaps, regionOf, stageInfo } from '../support/inspect';
import { peekSampling, startSampling, stopSampling, type Snap } from '../support/playback';
import { openLesson, waitForStage } from '../support/screens';

// 인수 테스트(설계서 N0-3): A1·A2·C1:piece. 대기 목록(tests/pending.json)에서는 이미 풀려 있다(A1·C1 은 N4-3, A2 는 N5-1).
// 이 화면의 상태는 10·11차시의 처음 모습이고, 연습·구간을 바꾼 모습은 아래 시험들이 따로 잰다.
screenAcceptance('piece');

// ──────────────────────────────────────────────────────────────────────────────────────────────
// 연습곡·복습 차시(10~12차시) 시험 (설계서 5.4·5.7·6.1·7.2, 원 설계서 18.1, N5-5). 네 가지 화면 크기 모두에서 돈다.
// 기대하는 값은 설계서에서 손으로 옮겨 적었다: 10차시 연습곡은 "도 레 미 파 | 솔 파 미 레"(2마디), 11차시 산책은
// "파 솔 라 시 높은 도 시 라 파", 리듬 C의 이름 줄은 "도 · 계속 · 레 · 미", 수행 지시 네 문장(7.2).
// 소리는 스피커로 듣지 않는다. 재생은 진짜 시간으로 돌리므로 빠르기 120(한 박 0.5초)을 쓴다.
// ──────────────────────────────────────────────────────────────────────────────────────────────

const seedSettings = (state: Record<string, unknown>) => (page: Page) =>
  page.addInitScript((value) => localStorage.setItem('melodica.v2.settings', JSON.stringify({ state: value, version: 2 })), state);

/** 표본 한 장이 가리키는 말: 예비박 숫자는 "#4", 음은 큰 계이름, 쉼은 "쉼". 가만히 있을 때(idle)는 없다 */
const tokenOf = (s: Snap): string | null => (s.count !== null ? `#${s.count}` : s.bigKind === 'note' ? s.big : s.bigKind === 'rest' ? '쉼' : null);
/** 재생이 지나간 차례를 한 줄로: "#4 #3 #2 #1 솔 파 미 레 …" (같은 말이 이어지면 하나로) */
const transcriptOf = (samples: readonly Snap[]): string =>
  samples
    .map(tokenOf)
    .filter((t): t is string => t !== null)
    .filter((t, i, all) => t !== all[i - 1])
    .join(' ');

const STEPS = '마지막 레의 한 박이 끝나면 멈춰요.';
const RHYTHM = "한 칸은 한 박. '계속'은 앞 음을 잇고, 쉼에도 박은 흘러요.";
const WALK = '파에 엄지를 준비해요. 마지막 라 다음은 파, 솔은 건너뛰어요.';
const TIE = '같은 높이의 붙임줄은 소리를 다시 시작하지 않고 이어요.';

const pressed = (page: Page, testid: string) => expect(page.getByTestId(testid), testid).toHaveAttribute('aria-pressed', 'true');
const notPressed = (page: Page, testid: string) => expect(page.getByTestId(testid), testid).toHaveAttribute('aria-pressed', 'false');
const instructionOf = (page: Page) => page.getByTestId('now-instruction');

// ---- 구간 칩과 반복 (5.4, 18.1) ----

test('구간 2마디 + 반복: 두 번째 바퀴 앞에도 예비박(4·3·2·1)이 한 마디 들어가고, 2마디의 첫 음(솔)부터 다시 시작한다', async ({ page }) => {
  await seedSettings({ bpm: 120, repeat: true })(page);
  await openLesson(page, 'L10');
  await page.getByTestId('range-bar2').click();
  await pressed(page, 'range-bar2');
  await startSampling(page);
  await page.getByTestId('act-listen').click();
  // 예비박 2초 + 2마디 2초 + 예비박 2초 + 2마디의 첫 음
  const TWO_LAPS = '#4 #3 #2 #1 솔 파 미 레 #4 #3 #2 #1 솔';
  await expect.poll(async () => transcriptOf(await peekSampling(page)).startsWith(TWO_LAPS), { timeout: 20_000, intervals: [250] }).toBe(true);
  await page.getByTestId('stop').click();
  const samples = await stopSampling(page);
  expect(transcriptOf(samples).startsWith(TWO_LAPS), transcriptOf(samples)).toBe(true);
  // 1마디(도 레 미 파)는 한 번도 연주하지 않았다: 연주한 음은 모두 곡의 다섯째 음(번호 4)부터다
  const played = samples.filter((s) => s.bigKind === 'note' && s.cursor);
  expect(played.length).toBeGreaterThan(0);
  expect(played.map((s) => s.cursor?.index ?? -1).every((index) => index >= 4)).toBe(true);
  expect(played.map((s) => s.big)).not.toContain('도');
});

test('구간 1마디 + 반복: 바퀴마다 예비박 뒤에 도 레 미 파만 되풀이한다', async ({ page }) => {
  await seedSettings({ bpm: 120, repeat: true })(page);
  await openLesson(page, 'L10');
  await page.getByTestId('range-bar1').click();
  await startSampling(page);
  await page.getByTestId('act-listen').click();
  const TWO_LAPS = '#4 #3 #2 #1 도 레 미 파 #4 #3 #2 #1 도';
  await expect.poll(async () => transcriptOf(await peekSampling(page)).startsWith(TWO_LAPS), { timeout: 20_000, intervals: [250] }).toBe(true);
  await page.getByTestId('stop').click();
  const samples = await stopSampling(page);
  expect(samples.filter((s) => s.bigKind === 'note').map((s) => s.big)).not.toContain('솔');
});

for (const [chip, label, notes] of [
  ['range-bar1', '1마디', '도 레 미 파'],
  ['range-bar2', '2마디', '솔 파 미 레'],
  ['range-all', '전체', '도 레 미 파 솔 파 미 레'],
] as const) {
  test(`반복을 끄면 구간 "${label}"을 한 번만 연주하고 끝난다: 건반이 모두 떼어지고 시범 듣기 단추는 "한 번 더"`, async ({ page }) => {
    await seedSettings({ bpm: 120, countIn: false, repeat: false })(page);
    await openLesson(page, 'L10');
    await page.getByTestId(chip).click();
    await startSampling(page);
    await page.getByTestId('act-listen').click();
    await expect(page.getByTestId('act-listen')).toContainText('한 번 더', { timeout: 10_000 });
    await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'current');
    const samples = await stopSampling(page);
    expect(transcriptOf(samples)).toBe(notes);
    expect(samples.at(-1)?.pressed, '끝난 뒤 눌려 있는 건반').toEqual([]);
    await expect(page.locator('[data-testid^="key-"][data-state="pressed"]')).toHaveCount(0);
    // 같은 단추를 다시 누르면 그 구간을 처음부터 다시 한다
    await page.getByTestId('act-listen').click();
    await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'running');
  });
}

test('재생 중에 구간을 바꾸면 멈추고, 다음 재생은 새 구간부터 한다', async ({ page }) => {
  await seedSettings({ bpm: 120, countIn: false, repeat: false })(page);
  await openLesson(page, 'L10');
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'running');
  // 이미 골라 둔 구간(전체)을 다시 눌러도 재생은 멈추지 않는다
  await page.getByTestId('range-all').click();
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'running');
  await page.getByTestId('range-bar2').click();
  // 멈춘 것이지 끝난 것이 아니라서 상태 줄은 "한 번 더"가 아니라 "누르면 시작"이다
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'current');
  await expect(page.getByTestId('act-listen')).toContainText('누르면 시작');
  await expect(page.locator('[data-testid^="key-"][data-state="pressed"]')).toHaveCount(0);
  await startSampling(page);
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('act-listen')).toContainText('한 번 더', { timeout: 10_000 });
  expect(transcriptOf(await stopSampling(page))).toBe('솔 파 미 레');
});

test('구간 칩은 소리를 내지 않고 재생도 시작하지 않는다', async ({ page }) => {
  await openLesson(page, 'L10');
  await page.getByTestId('range-bar1').click();
  await page.getByTestId('range-bar2').click();
  await page.getByTestId('range-all').click();
  await expect(page.getByTestId('act-listen')).toContainText('누르면 시작');
  await expect(page.getByTestId('count-in')).toHaveCount(0);
  await expect(page.locator('[data-testid^="key-"][data-state="pressed"]')).toHaveCount(0);
});

// ---- 연습과 구간의 저장 (7.4) ----

test('연습과 구간은 새로고침 뒤에도 그대로이고, 차시마다 따로 저장된다', async ({ page }) => {
  await openLesson(page, 'L11');
  await pressed(page, 'range-all');
  await page.getByTestId('range-bar2').click();
  await pressed(page, 'range-bar2');
  await page.reload();
  await waitForStage(page);
  await pressed(page, 'range-bar2');
  await notPressed(page, 'range-all');

  // 한 마디짜리 연습으로 바꾸면 구간 칩은 사라지고, 연습은 새로고침 뒤에도 붙임줄이다
  await page.getByTestId('practice-tie-demo').click();
  await pressed(page, 'practice-tie-demo');
  await expect(page.getByTestId('range-chips')).toHaveCount(0);
  await page.reload();
  await waitForStage(page);
  await pressed(page, 'practice-tie-demo');
  await expect(page.getByTestId('range-chips')).toHaveCount(0);

  // 두 마디 연습으로 돌아오면 먼저 골라 둔 구간(2마디)이 그대로 살아난다
  await page.getByTestId('practice-wb-exercise-high-02').click();
  await pressed(page, 'range-bar2');
  await page.reload();
  await waitForStage(page);
  await pressed(page, 'practice-wb-exercise-high-02');
  await pressed(page, 'range-bar2');

  // 10차시는 11차시의 선택을 모른다
  await openLesson(page, 'L10');
  await pressed(page, 'practice-wb-exercise-steps-01');
  await pressed(page, 'range-all');
  await page.getByTestId('practice-rhythm-c').click();
  await page.reload();
  await waitForStage(page);
  await pressed(page, 'practice-rhythm-c');
  await openLesson(page, 'L11');
  await pressed(page, 'practice-wb-exercise-high-02');
});

// ---- 연습 고르기와 연습별 수행 지시 (6.1의 둘째 표, 7.2) ----

test('10차시: 연습곡 · 리듬 A · 리듬 B · 리듬 C 를 고르면 악보와 수행 지시가 그 연습으로 바뀐다', async ({ page }) => {
  await openLesson(page, 'L10');
  const group = page.getByRole('group', { name: '연습 고르기' });
  await expect(group.getByRole('button')).toHaveText(['연습곡', '리듬 A', '리듬 B', '리듬 C']);
  // 구간 칩: 글자와 차례(전체 · 1마디 · 2마디), 처음에는 전체
  await expect(page.getByRole('group', { name: '연습 구간' }).getByRole('button')).toHaveText(['전체', '1마디', '2마디']);
  await pressed(page, 'range-all');
  await pressed(page, 'practice-wb-exercise-steps-01');
  await expect(page.getByTestId('score-title')).toContainText('작은 계단 연습곡');
  await expect(instructionOf(page)).toHaveText(STEPS);
  for (const [id, title] of [
    ['rhythm-a', '도 · 도 · 미 · 쉼'],
    ['rhythm-b', '솔 · 미 · 도 · 쉼'],
    ['rhythm-c', '도— · 레 · 미'],
  ] as const) {
    await page.getByTestId(`practice-${id}`).click();
    await pressed(page, `practice-${id}`);
    await expect(page.getByTestId('score-title')).toContainText(title);
    await expect(instructionOf(page)).toHaveText(RHYTHM);
  }
  await page.getByTestId('practice-wb-exercise-steps-01').click();
  await expect(instructionOf(page)).toHaveText(STEPS);
});

test('11차시: 높은 자리 산책 · 붙임줄, 수행 지시는 연습마다 다르다', async ({ page }) => {
  await openLesson(page, 'L11');
  const group = page.getByRole('group', { name: '연습 고르기' });
  await expect(group.getByRole('button')).toHaveText(['높은 자리 산책', '붙임줄']);
  await expect(instructionOf(page)).toHaveText(WALK);
  await page.getByTestId('practice-tie-demo').click();
  await expect(instructionOf(page)).toHaveText(TIE);
  await expect(page.getByTestId('score-title')).toContainText('같은 솔을 이어서');
  await page.getByTestId('practice-wb-exercise-high-02').click();
  await expect(instructionOf(page)).toHaveText(WALK);
});

test('12차시: "발표할 연습" 네 가지(작은 계단 · 높은 자리 · 리듬 A · 붙임줄), 구간 칩은 두 마디 연습에서만 보인다', async ({ page }) => {
  await openLesson(page, 'L12');
  await page.getByTestId('act-look').click();
  await expect(page.getByTestId('check-question')).toBeHidden();
  const group = page.getByRole('group', { name: '발표할 연습' });
  await expect(group.getByRole('button')).toHaveText(['작은 계단', '높은 자리', '리듬 A', '붙임줄']);
  await expect(page.getByRole('group', { name: '연습 고르기' })).toHaveCount(0);
  for (const [id, title, instruction, ranges] of [
    ['wb-exercise-steps-01', '작은 계단 연습곡', STEPS, true],
    ['wb-exercise-high-02', '높은 자리 산책', WALK, true],
    ['rhythm-a', '도 · 도 · 미 · 쉼', RHYTHM, false],
    ['tie-demo', '같은 솔을 이어서', TIE, false],
  ] as const) {
    await page.getByTestId(`practice-${id}`).click();
    await pressed(page, `practice-${id}`);
    await expect(page.getByTestId('score-title'), id).toContainText(title);
    await expect(instructionOf(page), id).toHaveText(instruction);
    await expect(page.getByTestId('range-chips'), id).toHaveCount(ranges ? 1 : 0);
  }
});

test('한 마디짜리 연습(리듬 A·B·C, 붙임줄)에서는 구간 칩이 흐리게 남지 않고 사라진다 (4.6)', async ({ page }) => {
  await openLesson(page, 'L10');
  await expect(page.getByTestId('range-chips')).toBeVisible();
  for (const id of ['rhythm-a', 'rhythm-b', 'rhythm-c']) {
    await page.getByTestId(`practice-${id}`).click();
    await pressed(page, `practice-${id}`);
    await expect(page.getByTestId('range-chips'), id).toHaveCount(0);
    for (const chip of ['range-all', 'range-bar1', 'range-bar2']) await expect(page.getByTestId(chip), `${id} ${chip}`).toHaveCount(0);
  }
  await page.getByTestId('practice-wb-exercise-steps-01').click();
  for (const chip of ['range-all', 'range-bar1', 'range-bar2']) await expect(page.getByTestId(chip), chip).toBeVisible();
  await openLesson(page, 'L11');
  await expect(page.getByTestId('range-chips')).toBeVisible();
  await page.getByTestId('practice-tie-demo').click();
  await expect(page.getByTestId('range-chips')).toHaveCount(0);
});

test('한 마디짜리 연습은 구간이 남아 있어도 처음부터 끝까지 연주한다(리듬 A: 도 도 미 쉼)', async ({ page }) => {
  await seedSettings({ bpm: 120, countIn: false, repeat: false })(page);
  await openLesson(page, 'L10');
  await page.getByTestId('range-bar2').click();
  await page.getByTestId('practice-rhythm-a').click();
  await startSampling(page);
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('act-listen')).toContainText('한 번 더', { timeout: 10_000 });
  expect(transcriptOf(await stopSampling(page))).toBe('도 미 쉼');
});

// ---- 곡의 내용 (7.2, 5.4) ----

test('리듬 C(도 두 박 · 레 · 미)의 이름 줄은 "도 · 계속 · 레 · 미" 네 칸이고, 박이 지나가면 칸이 차례로 지금이 된다', async ({ page }) => {
  await seedSettings({ bpm: 120, countIn: false, repeat: false })(page);
  await openLesson(page, 'L10');
  await page.getByTestId('practice-rhythm-c').click();
  const cells = await page.locator('[data-testid^="name-cell-"]').evaluateAll((els) => els.map((el) => el.textContent?.trim() ?? ''));
  expect(cells.join(' · ')).toBe('도 · 계속 · 레 · 미');
  await expect(page.getByTestId('name-cell-1')).toHaveAttribute('data-kind', 'continue');

  await startSampling(page);
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('act-listen')).toContainText('한 번 더', { timeout: 10_000 });
  const samples = await stopSampling(page);
  const order = samples.flatMap((s) => s.nameCells).filter((n, i, all) => n !== all[i - 1]);
  expect(order).toEqual([0, 1, 2, 3]);
  // 소리는 도(두 박)·레·미 셋이고, "계속" 칸에서는 새 음이 시작하지 않는다
  expect(transcriptOf(samples)).toBe('도 레 미');
});

test('높은 자리 산책: 마지막 라 다음은 파이고, 그 사이의 솔 건반은 한 번도 눌리지 않는다', async ({ page }) => {
  await seedSettings({ bpm: 120, countIn: false, repeat: false })(page);
  await openLesson(page, 'L11');
  await startSampling(page);
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('act-listen')).toContainText('한 번 더', { timeout: 10_000 });
  const samples = await stopSampling(page);
  expect(transcriptOf(samples)).toBe('파 솔 라 시 높은 도 시 라 파');
  // 높은 도 뒤로는 솔(67)이 눌리지도, 지금 음이 되지도 않는다
  const topAt = samples.findIndex((s) => s.bigKind === 'note' && s.big === '높은 도');
  expect(topAt).toBeGreaterThan(0);
  for (const s of samples.slice(topAt)) {
    expect(s.pressed, '눌린 건반').not.toContain(67);
    expect(s.now, '지금 음 건반').not.toContain(67);
  }
  expect(samples.at(-1)?.pressed).toEqual([]);
});

// ---- 머리말 배치 (5.4, 4.2, 4.6) ----

test('머리말: 이름 → 연습 고르기 → 구간 칩 차례로 왼쪽에서 오른쪽에 놓이고, 구간 칩은 카드 오른쪽 끝에 붙으며 잘리지도 겹치지도 않는다', async ({ page }) => {
  for (const [id, practices] of [
    ['L10', 4],
    ['L11', 2],
  ] as const) {
    await openLesson(page, id);
    const where = id;
    for (const testid of ['practice-picker', 'range-chips']) {
      expect(await regionOf(page, testid), `${where} ${testid}의 영역`).toBe('score');
      const fit = await fitsInRegion(page, testid);
      expect(fit.ok, `${where} ${testid}: ${fit.why}`).toBe(true);
    }
    const [title] = await boxesOf(page, '[data-testid="score-title"]');
    const [picker] = await boxesOf(page, '[data-testid="practice-picker"]');
    const [ranges] = await boxesOf(page, '[data-testid="range-chips"]');
    const [card] = await boxesOf(page, '[data-region="score"]');
    expect(title.x + title.width, `${where} 이름이 연습 고르기보다 왼쪽`).toBeLessThanOrEqual(picker.x + 1);
    expect(picker.x + picker.width, `${where} 연습 고르기가 구간 칩보다 왼쪽`).toBeLessThanOrEqual(ranges.x + 1);
    // 구간 칩의 오른쪽 끝은 카드 오른쪽 끝에서 머리말 안쪽 여백(24 무대 px)만큼 떨어져 있다
    const { scale } = await stageInfo(page);
    expect(Math.abs(card.x + card.width - (ranges.x + ranges.width) - 24 * scale), `${where} 구간 칩의 오른쪽 여백`).toBeLessThanOrEqual(2);
    expect(await page.getByTestId('practice-picker').getByRole('button').count()).toBe(practices);
    expect(await page.getByTestId('range-chips').getByRole('button').count()).toBe(3);
    expect(await clipped(page), `${where} 잘림`).toEqual([]);
    expect(await overlaps(page), `${where} 영역 겹침`).toEqual([]);
    expect((await measureText(page)).violations, `${where} 글자 크기`).toEqual([]);
  }
});

test('칩은 머리말 높이에 맞춘 교사용 조작이다: 글자는 18 이상이고 높이는 머리말에서 4를 뺀 36(좁은 배치 32)', async ({ page }) => {
  await openLesson(page, 'L10');
  const { layout } = await stageInfo(page);
  const chips = page.getByTestId('range-chips').getByRole('button');
  expect(await chips.count()).toBe(3);
  for (let i = 0; i < 3; i++) {
    const { height, fontSize } = await chips.nth(i).evaluate((el) => {
      const style = getComputedStyle(el);
      return { height: Number.parseFloat(style.height), fontSize: Number.parseFloat(style.fontSize) };
    });
    expect(height, `칩 ${i} 높이`).toBe(layout === 'wide' ? 36 : 32);
    expect(fontSize, `칩 ${i} 글자`).toBeGreaterThanOrEqual(18);
  }
});

test('조작 수(건반 제외): 10차시 24 · 11차시 22 · 12차시 24 이하, 연습을 바꿔도 24를 넘지 않는다 (5.7)', async ({ page }) => {
  await openLesson(page, 'L10');
  expect(await controlCount(page), '10차시').toBe(24);
  await page.getByTestId('practice-rhythm-b').click();
  expect(await controlCount(page), '10차시 리듬 B(구간 칩 없음)').toBe(21);
  await openLesson(page, 'L11');
  expect(await controlCount(page), '11차시').toBe(22);
  await page.getByTestId('practice-tie-demo').click();
  expect(await controlCount(page), '11차시 붙임줄(구간 칩 없음)').toBe(19);
  await openLesson(page, 'L12');
  await page.getByTestId('act-look').click();
  await expect(page.getByTestId('check-question')).toBeHidden();
  expect(await controlCount(page), '12차시').toBeLessThanOrEqual(24);
});
