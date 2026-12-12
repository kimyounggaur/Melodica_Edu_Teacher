import { expect, test, type Page } from '@playwright/test';
import { stageInfo, type StageInfo } from '../support/inspect';
import { SOLFEGE, startSampling, stopSampling, type Snap } from '../support/playback';
import { openLesson } from '../support/screens';
import type { LessonId } from '../support/screenNames';

// 재생 표시의 동기화 (설계서 6.8, N4-4): 실제 브라우저에서 곡을 끝까지 재생하며 화면이 갱신될 때마다 표본을 한 장씩 모은 뒤,
// 모든 표본에서 "악보 커서의 음 = 눌린 건반 = 누르는 손가락의 음 = 큰 계이름"인지, 쉼에서는 건반 눌림이 0이고 커서가 쉼표에 있는지,
// 예비박 숫자가 4·3·2·1 차례인지, 일시정지·다시 시작이 그 마디 처음인지 본다. 시계는 진짜 시간이라 빠르기 120(한 박 0.5초)으로 돌린다.
// 소리는 확인하지 않는다(스피커) — 소리의 시각은 engine-timing.spec 이 본다.
// 숨 차시(3·4차시)는 건반·손 대신 숨·박 판이 있어서, "눌린 건반 = 손가락 = 큰 계이름" 자리에 "판의 지금 칸 = 악보의 이름 칸 = 큰 숨 상태
// (내쉬기·쉼) = 음 정보의 박"을 본다(N5-2).

const seedSettings = (settings: Record<string, unknown>) => async (page: Page) => {
  await page.addInitScript((state) => {
    localStorage.setItem('melodica.v2.settings', JSON.stringify({ state, version: 2 }));
  }, { bpm: 120, ...settings });
};
const seedSession = async (page: Page, lessonId: LessonId, perLesson: Record<string, unknown>) => {
  await page.addInitScript(
    ({ id, choice }) => localStorage.setItem('melodica.v2.session', JSON.stringify({ state: { lessonId: id, perLesson: { [id]: choice } }, version: 2 })),
    { id: lessonId, choice: perLesson },
  );
};

/** 활동 버튼 하나를 눌러 끝까지 재생하고, 그 동안의 화면 표본을 돌려준다 */
async function playThrough(page: Page, button: 'act-listen' | 'act-hands' | 'act-play' = 'act-listen'): Promise<Snap[]> {
  await startSampling(page);
  const act = page.getByTestId(button);
  await act.click();
  await expect(act).toHaveAttribute('data-state', 'running');
  await expect(act).toHaveAttribute('data-state', 'current', { timeout: 20_000 });
  return stopSampling(page);
}

type Shape = {
  /** 악보가 음 지도(음 익히기 차시)인가, 곡인가 */
  kind: 'map' | 'piece';
  /** 손 그림이 있는 차시인가(손가락 표를 본다) */
  hand: boolean;
  /** 숨·박 판이 있는 차시(3·4차시)인가: 건반·손이 없고 큰 자리가 숨 상태다 */
  breath?: boolean;
  /** 곡에 있는 음의 수(사건 번호가 다른 음) */
  notes: number;
  /** 쉼이 있는 곡인가 */
  rest: boolean;
};

/**
 * 표본 한 장 한 장이 서로 맞는지. `layout` 은 화면 배치다: 좁은 배치의 음 익히기는 가만히 있을 때 정보 띠 셋째 칸을 음 칩이 차지하고
 * 재생이 시작되면 그 자리에 박 표시가 나오므로(5.6, N5-1), 그때는 박 표시(점·글)가 없는 것이 맞다.
 */
function expectInSync(samples: Snap[], shape: Shape, layout: StageInfo['layout']): void {
  const chipsWhenIdle = layout === 'narrow' && shape.kind === 'map';
  // 박마다 화면이 바뀌므로 가장 짧은 곡(4박)도 처음 1 + 예비박 4 + 곡 4 + 끝 1 = 10장은 모인다
  expect(samples.length, '표본이 모였다').toBeGreaterThanOrEqual(10);
  const noteIndexes = new Set<number>();
  let restSamples = 0;

  samples.forEach((s, i) => {
    const where = `표본 ${i}/${samples.length}: ${JSON.stringify(s)}`;
    if (s.count !== null) {
      // 예비박: 큰 자리는 숫자가 쓰고, 건반·손에는 눌림이 없다
      expect(s.big, where).toBeNull();
      expect(s.pressed, where).toEqual([]);
      expect(s.finger, where).toBeNull();
      expect(s.dots, where).toHaveLength(1);
      expect(s.beatText, where).toMatch(/^예비박 · [1-4]박째$/);
      expect(Number(s.beatText?.match(/(\d)박째/)?.[1]) - 1, where).toBe(s.dots[0]);
      expect(Number(s.count), where).toBe(5 - (s.dots[0] + 1));
      // 숨·박 판은 예비박 칸("준비")의 같은 박이 지금 칸이고, 판이 없는 차시에는 지금 칸이 없다
      if (shape.breath) {
        expect(s.board, `${where} · 판의 지금 칸은 예비박 칸`).toEqual({ part: 'ready', index: s.dots[0] });
        expect(s.info, where).toBe('예비박');
      } else {
        expect(s.board, where).toBeNull();
      }
      return;
    }
    if (s.bigKind === 'idle') {
      // 시작 전·끝난 뒤: 박 점이 없고 건반은 눌리지 않는다(직접 누르지 않았다)
      expect(s.pressed, where).toEqual([]);
      expect(s.dots, where).toEqual([]);
      expect(s.board, `${where} · 가만히 있을 때는 지금 칸이 없다`).toBeNull();
      if (shape.breath) expect(s.big, `${where} · 큰 자리는 "준비"`).toBe('준비');
      if (chipsWhenIdle) expect(s.beatText, `${where} · 칩이 박 표시 자리에 있다`).toBeNull();
      else expect(s.beatText, where).toMatch(/^4\/4 · 빠르기 \d+$/);
      return;
    }
    // 재생 중: 박 표시는 "N마디 · M박째"와 켜진 점 하나가 같은 박이다
    expect(s.dots, where).toHaveLength(1);
    const beat = Number(s.beatText?.match(/(\d)박째/)?.[1]);
    expect(s.beatText, where).toMatch(/^\d+마디 · [1-4]박째$/);
    expect(beat - 1, where).toBe(s.dots[0]);

    // 숨·박 판: 지금 칸 = 곡의 처음부터 센 박(마디·박에서 셈), 악보의 이름 칸도 같은 박, 음 정보는 마디 안의 박
    const breathIndex = (Number(s.beatText?.match(/^(\d+)마디/)?.[1]) - 1) * 4 + beat - 1;
    if (shape.breath) {
      expect(s.board, `${where} · 판의 지금 칸`).toEqual({ part: 'piece', index: breathIndex });
      expect(s.nameCells, `${where} · 악보의 지금 이름 칸 = 판의 지금 칸`).toEqual([breathIndex]);
      expect(s.info, `${where} · 음 정보`).toBe(`4박 중 ${beat}박째`);
      expect(s.pressed, `${where} · 건반이 없다`).toEqual([]);
      expect(s.finger, `${where} · 손 그림이 없다`).toBeNull();
    } else {
      expect(s.board, where).toBeNull();
    }

    if (s.bigKind === 'rest') {
      restSamples += 1;
      expect(s.big, where).toBe('쉼');
      expect(s.pressed, `${where} · 쉼에서는 건반 눌림 0`).toEqual([]);
      expect(s.finger, where).toBeNull();
      if (shape.kind === 'piece') expect(s.cursor?.kind, `${where} · 커서는 쉼표에`).toBe('rest');
      else expect(s.cursor, `${where} · 음 지도는 쉬는 박에 꺼진다`).toBeNull();
      return;
    }

    expect(s.bigKind, where).toBe('note');
    if (shape.breath) {
      expect(s.big, `${where} · 큰 숨 상태`).toBe('내쉬기');
      expect(s.cursor?.kind, `${where} · 커서는 음표에`).toBe('note');
      if (s.cursor) noteIndexes.add(s.cursor.index);
      return;
    }
    expect(s.pressed, where).toHaveLength(1);
    const midi = s.pressed[0];
    expect(s.big, `${where} · 큰 계이름`).toBe(SOLFEGE[midi]);
    expect(s.cursor, `${where} · 커서`).not.toBeNull();
    expect(s.cursor?.kind, where).toBe('note');
    expect(s.cursor?.midi, `${where} · 커서의 음 = 눌린 건반`).toBe(midi);
    expect(s.nameCells, `${where} · 지금인 이름 칸은 하나`).toHaveLength(1);
    const pitch = s.info?.split(' · ')[0] ?? '';
    expect(pitch, where).toMatch(/^[A-G]\d$/);
    const told = s.info?.match(/손 (\d)/);
    // 누르는 손가락 = 음 정보가 말한 손 번호. 손이 없는 차시와 손 번호가 없는 음은 손가락이 움직이지 않는다
    expect(s.finger, `${where} · 누르는 손가락`).toBe(shape.hand && told ? Number(told[1]) : null);
    if (s.cursor) noteIndexes.add(s.cursor.index);
  });

  // 처음은 가만히 있는 모습, 예비박 4·3·2·1, 마지막은 다시 가만히 있는 모습
  expect(samples[0].bigKind).toBe('idle');
  expect(samples[samples.length - 1].bigKind).toBe('idle');
  const digits = samples.filter((s) => s.count !== null).map((s) => s.count).filter((d, i, all) => d !== all[i - 1]);
  expect(digits, '예비박 숫자는 4·3·2·1 한 번씩').toEqual(['4', '3', '2', '1']);
  // 곡의 모든 음에 커서가 한 번씩 섰고, 쉼이 있는 곡은 쉼의 순간도 보았다
  expect(noteIndexes.size, '커서가 선 음의 수').toBe(shape.notes);
  expect(restSamples > 0, '쉼 표본').toBe(shape.rest);
}

type Scenario = { name: string; lesson: LessonId; choice?: Record<string, unknown>; shape: Shape };
const SCENARIOS: Scenario[] = [
  { name: '5차시 음 지도: 도 2박 불고 2박 쉼', lesson: 'L05', shape: { kind: 'map', hand: true, notes: 1, rest: true } },
  { name: '10차시 작은 계단 연습곡(두 마디, 쉼 없음)', lesson: 'L10', shape: { kind: 'piece', hand: true, notes: 8, rest: false } },
  { name: '10차시 리듬 A(도·도·미·쉼)', lesson: 'L10', choice: { pieceId: 'rhythm-a' }, shape: { kind: 'piece', hand: true, notes: 3, rest: true } },
  { name: '8차시 도 ↔ 레(도 자리: 한 박씩 번갈아 네 번 + 온쉼표)', lesson: 'L08', shape: { kind: 'piece', hand: true, notes: 4, rest: true } },
  { name: '8차시 시 ↔ 높은 도(파 자리: 시는 손 4, 높은 도는 손 5)', lesson: 'L08', choice: { pairId: 'pair-bc' }, shape: { kind: 'piece', hand: true, notes: 4, rest: true } },
  { name: '9차시 쉬는 동안 손자리 이동(파 자리의 높은 도는 손 5)', lesson: 'L09', shape: { kind: 'piece', hand: true, notes: 2, rest: true } },
  { name: '3차시 두 박(건반·손 대신 숨·박 판)', lesson: 'L03', shape: { kind: 'piece', hand: false, breath: true, notes: 1, rest: true } },
  { name: '4차시 네 번 텅잉(같은 도를 건반을 누른 채 네 번 시작)', lesson: 'L04', shape: { kind: 'piece', hand: false, breath: true, notes: 4, rest: false } },
];

for (const scenario of SCENARIOS) {
  const claim = scenario.shape.breath
    ? '커서 = 판의 지금 칸 = 악보의 이름 칸 = 큰 숨 상태, 쉼에서는 막대 없음'
    : '커서 = 눌린 건반 = 손가락 = 큰 계이름, 쉼에서는 눌림 0';
  test(`${scenario.name}: ${claim}`, async ({ page }) => {
    await seedSettings({})(page);
    if (scenario.choice) await seedSession(page, scenario.lesson, scenario.choice);
    await openLesson(page, scenario.lesson);
    const samples = await playThrough(page);
    expectInSync(samples, scenario.shape, (await stageInfo(page)).layout);
  });
}

test('소리를 꺼도 화면의 움직임(건반 눌림·커서·예비박 숫자)은 그대로다 (6.3)', async ({ page }) => {
  await seedSettings({ soundOn: false })(page);
  await openLesson(page, 'L10');
  expectInSync(await playThrough(page), { kind: 'piece', hand: true, notes: 8, rest: false }, (await stageInfo(page)).layout);
});

test('손연습(완전 무음)도 예비박 숫자와 건반 눌림·손·커서가 똑같이 움직인다 (6.3)', async ({ page }) => {
  await seedSettings({})(page);
  await openLesson(page, 'L05');
  expectInSync(await playThrough(page, 'act-hands'), { kind: 'map', hand: true, notes: 1, rest: true }, (await stageInfo(page)).layout);
});

test('예비박을 끄면 숫자 없이 바로 음이 나온다', async ({ page }) => {
  await seedSettings({ countIn: false })(page);
  await openLesson(page, 'L10');
  const samples = await playThrough(page);
  expect(samples.filter((s) => s.count !== null)).toEqual([]);
  expect(samples.some((s) => s.bigKind === 'note' && s.pressed[0] === 60), '첫 음이 바로 눌린다').toBe(true);
});

test('일시정지하면 멈춘 자리 그대로 두고(눌림 없음), 다시 시작하면 그 마디 처음에서 예비박 4·3·2·1 뒤 이어진다 (6.6)', async ({ page }) => {
  await seedSettings({})(page);
  await openLesson(page, 'L10');
  const act = page.getByTestId('act-listen');
  await startSampling(page);
  await act.click();
  // 2마디 2박째(여섯째 음)에 닿으면 멈춘다
  await page.waitForFunction(() => document.querySelector('[data-testid="beat-text"]')?.textContent?.startsWith('2마디 · 2박째'));
  await act.click();
  await expect(act).toHaveAttribute('data-state', 'paused');
  await expect(act).toContainText('이 마디 다시 시작');
  const paused = await page.evaluate(() => ({
    big: document.querySelector('[data-testid="now-note"]')?.textContent?.trim() ?? null,
    kind: document.querySelector('[data-testid="now-note"]')?.getAttribute('data-kind') ?? null,
    pressed: document.querySelectorAll('[data-testid^="key-"][data-state="pressed"]').length,
    cursor: document.querySelector('[data-testid="staff-cursor"]')?.getAttribute('data-index') ?? null,
    beat: document.querySelector('[data-testid="beat-text"]')?.textContent?.trim() ?? null,
  }));
  expect(paused.kind).toBe('note');
  expect(paused.pressed, '멈추면 눌림이 없다').toBe(0);
  expect(paused.cursor, '멈춘 자리의 음(여섯째 음)에 커서가 머문다').toBe('5');
  expect(paused.beat).toBe('2마디 · 2박째');

  // 멈춰 있는 동안에는 화면이 바뀌지 않는다
  const before = (await page.evaluate(() => (window as unknown as { __snaps: unknown[] }).__snaps.length));
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => (window as unknown as { __snaps: unknown[] }).__snaps.length), '멈춘 동안 새 표본 없음').toBe(before);

  // 다시 시작: 그 마디(2마디) 처음으로 돌아가 예비박 한 마디를 센 뒤 2마디 1박째부터 간다
  await act.click();
  await expect(act).toHaveAttribute('data-state', 'running');
  await page.waitForFunction(() => document.querySelector('[data-testid="beat-text"]')?.textContent?.startsWith('2마디 · 2박째'), undefined, { timeout: 15_000 });
  await act.click(); // 다시 멈춰서 표본을 마무리
  const samples = await stopSampling(page);
  const from = samples.findIndex((s) => s.bigKind === 'note' && s.pressed.length === 0 && s.cursor?.index === 5); // 멈춘 표본
  expect(from).toBeGreaterThan(0);
  const after = samples.slice(from + 1);
  const restartCount = after.filter((s) => s.count !== null);
  expect(restartCount.map((s) => s.count).filter((d, i, all) => d !== all[i - 1]), '다시 시작의 예비박').toEqual(['4', '3', '2', '1']);
  // 예비박 동안 커서는 시작할 마디의 첫 음(다섯째 음, 사건 4)에 서 있다
  expect(restartCount.every((s) => s.cursor?.index === 4)).toBe(true);
  const firstPlaying = after.find((s) => s.count === null && s.bigKind === 'note' && s.pressed.length === 1);
  expect(firstPlaying).toMatchObject({ big: '솔', pressed: [67], beatText: '2마디 · 1박째' });
});
