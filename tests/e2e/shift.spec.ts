import { expect, test, type Page } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { settle } from '../support/drawing';
import { clipped, controlCount, fitsInRegion, iconOnlyButtons, measureContrast, measureText, overlaps, regionOf, stageInfo } from '../support/inspect';
import { itemTest } from '../support/pending';
import { openLesson } from '../support/screens';

// 인수 테스트(설계서 N0-3): A1·A2·C1:shift · B8 · B13. 완성한 PR(N5-4)이 tests/pending.json에서 번호를 지웠다.
screenAcceptance('shift');

itemTest('B8', '9차시 단계 목록과 두 버튼이 모두 보임(잘림 0)', async ({ page }) => {
  await openLesson(page, 'L09');
  const parts = ['shift-steps', ...[0, 1, 2, 3, 4].map((n) => `shift-step-${n}`), 'shift-next', 'shift-reset'];
  for (const id of parts) {
    await expect(page.getByTestId(id), id).toBeVisible();
    const { ok, why } = await fitsInRegion(page, id);
    expect(ok, why).toBe(true);
  }
  expect(await clipped(page)).toEqual([]);
});

itemTest('B13', '9차시는 손자리 이동 화면(숨 판이 아님)', async ({ page }) => {
  await openLesson(page, 'L09');
  await expect(page.getByTestId('shift-steps')).toBeVisible();
  await expect(page.getByTestId('board')).toHaveCount(0);

  // 3·4차시는 반대로 숨·박 판이고 손자리 이동 단계 목록은 없다
  await openLesson(page, 'L04');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('shift-steps')).toHaveCount(0);
});

// ──────────────────────────────────────────────────────────────────────────────────────────────
// 손자리 이동 차시(9차시) 시험 (설계서 5.7·4.7·6.1, 원 설계서 15.2·18.6-6, N5-4). 네 가지 화면 크기 모두에서 돈다.
// 기대하는 값은 설계서에서 손으로 옮겨 적었다: 단계 이름(떼기·들기·이동·준비·완료), 도 자리의 손 1 = 도(60), 파 자리의 손 1 = 파(65),
// 곡의 높은 도(72)는 파 자리의 손 5, 재생에서 이동하는 시간 비율 10·20·50·20%, 단계별 보기의 한 단계 250ms.
// 소리는 스피커로 듣지 않는다. 재생은 진짜 시간으로 돌리므로 빠르기 120(한 박 0.5초)을 쓴다.
// ──────────────────────────────────────────────────────────────────────────────────────────────

const STEP_NAMES = ['떼기', '들기', '이동', '준비', '완료'];
/** 손 그림이 단계마다 보이는 모양(data-motion-phase): 완료는 이동이 끝나 가만히 놓인 모양(ready) */
const PHASES = ['release', 'lift', 'translate', 'settle', 'ready'];
const C_POSITION = 'c-position';
const F_POSITION = 'f-position';
/** 도 자리에서 손 1이 놓이는 건반(도)과 파 자리에서 손 1이 놓이는 건반(파) */
const C_KEY = 60;
const F_KEY = 65;
const AT_START = /^C4 . 손 1$/;
const AT_ARRIVAL = /^C5 . 손 5$/;
/** 화면 px 에서 손 위치를 비교하는 허용 오차: 손 그림의 반올림과 한 칸의 미끄러짐 끝 */
const NEAR = 5;

const seedSettings = (settings: Record<string, unknown>) => async (page: Page) => {
  await page.addInitScript((state) => {
    localStorage.setItem('melodica.v2.settings', JSON.stringify({ state, version: 2 }));
  }, { bpm: 120, ...settings });
};

/** 단계 목록의 지금 단계(없으면 null) */
const currentStep = (page: Page): Promise<number | null> =>
  page.evaluate(() => {
    const index = [...document.querySelectorAll('[data-testid^="shift-step-"]')].findIndex((el) => el.getAttribute('data-current') === 'true');
    return index < 0 ? null : index;
  });
const handPosition = (page: Page) => page.getByTestId('hand').getAttribute('data-position');
const phaseOf = (page: Page) => page.locator('[data-testid="hand"] .right-hand-rig-v2').getAttribute('data-motion-phase');
/** 손 1(엄지) 번호표의 가운데 x (화면 px) */
const handX = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const r = document.querySelector('[data-testid="finger-badge-1"]')?.getBoundingClientRect();
    return r ? r.x + r.width / 2 : Number.NaN;
  });
/** 건반 하나의 가운데 x (화면 px) */
const keyX = (page: Page, midi: number): Promise<number> =>
  page.evaluate((m) => {
    const r = document.querySelector(`[data-testid="key-${m}"]`)?.getBoundingClientRect();
    return r ? r.x + r.width / 2 : Number.NaN;
  }, midi);
/**
 * 출발·도착 윤곽에서 손 1(엄지)이 놓이는 가로 자리 (화면 px). 윤곽은 손 그림 좌표로 x −60 ~ 840(너비 900) 상자에 그려지고,
 * 손 1의 가운데는 그 안의 x 77(한 칸 154 의 절반)이다.
 */
const outlineX = (page: Page, role: 'from' | 'to'): Promise<number> =>
  page.evaluate((r) => {
    const box = document.querySelector(`[data-testid="hand-outline-${r}"] .hand-outline-ring`)?.getBoundingClientRect();
    return box ? box.x + (box.width * (77 + 60)) / 900 : Number.NaN;
  }, role);
/**
 * 단계 n 이 지금 단계가 될 때까지 화면 프레임마다 본다. 쉬는 박의 한 단계는 100~500ms 라서, expect 의 점점 느려지는 확인 간격(마지막은 1초)으로는
 * 그 사이를 건너뛸 수 있다. 완료처럼 계속 남는 단계는 expect 로 기다려도 된다.
 */
const untilStep = (page: Page, step: number, timeout = 15_000) =>
  page.waitForFunction((n) => document.querySelector(`[data-testid="shift-step-${n}"]`)?.getAttribute('data-current') === 'true', step, { polling: 'raf', timeout });
const next = (page: Page) => page.getByTestId('shift-next');
const reset = (page: Page) => page.getByTestId('shift-reset');

/** 한 단계 앞으로를 n 번 누른다 */
async function forward(page: Page, times: number) {
  for (let i = 0; i < times; i += 1) await next(page).click();
}
/** 손이 목표 x 에 닿을 때까지 기다린다(한 단계 250ms 미끄러짐 또는 손 그림의 제자리 이동) */
const expectHandAt = (page: Page, target: number, what: string, timeout = 3_000) =>
  expect.poll(() => handX(page), { message: what, timeout }).toBeGreaterThan(target - NEAR).then(() =>
    expect.poll(() => handX(page), { message: what, timeout }).toBeLessThan(target + NEAR));

// ── 가만히 있을 때의 화면 ──

test('처음 화면: 큰 자리에 이동 길, 단계 목록은 다섯 칸에 지금 단계 없음, 손은 도 자리에 있고 출발·도착 윤곽이 있다 (5.7)', async ({ page }) => {
  await openLesson(page, 'L09');
  const { layout } = await stageInfo(page);

  const route = page.getByTestId('now-note');
  await expect(route).toHaveAttribute('data-kind', 'idle');
  await expect(route).toHaveText('도 자리 → 파 자리');
  const routePx = await route.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  // 글자 크기는 무대 좌표의 값이다(getComputedStyle 은 무대를 줄이거나 늘리기 전의 CSS 값을 준다)
  if (layout === 'wide') expect(routePx, '지금 패널의 이동 길 글자는 48').toBeCloseTo(48, 0);
  else expect(routePx, '정보 띠의 이동 길 글자는 학생용 30 이상').toBeGreaterThanOrEqual(30);
  await expect(page.getByTestId('now-info')).toHaveText(AT_START);

  for (const [index, name] of STEP_NAMES.entries()) {
    const step = page.getByTestId(`shift-step-${index}`);
    await expect(step).toHaveText(name);
    await expect(step).toHaveAttribute('data-current', 'false');
    const px = await step.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(px, `${name} 글자 크기`).toBeCloseTo(layout === 'wide' ? 32 : 30, 0);
  }
  expect(await currentStep(page)).toBeNull();
  expect(await handPosition(page)).toBe(C_POSITION);
  await expectHandAt(page, await keyX(page, C_KEY), '손 1은 도 건반');

  // 윤곽: 출발은 도 자리, 도착은 파 자리. 두 윤곽의 간격은 두 손자리의 손 1 간격(도 → 파)과 같다
  await expect(page.getByTestId('hand-outline-from')).toHaveAttribute('data-position', C_POSITION);
  await expect(page.getByTestId('hand-outline-to')).toHaveAttribute('data-position', F_POSITION);
  const gap = (await outlineX(page, 'to')) - (await outlineX(page, 'from'));
  expect(gap, '두 윤곽의 간격').toBeCloseTo((await keyX(page, F_KEY)) - (await keyX(page, C_KEY)), 0);
  expect(await outlineX(page, 'from'), '출발 윤곽은 손이 놓인 자리').toBeCloseTo(await handX(page), -1);
});

test('윤곽은 건반을 가리지도 눌리게 보이게도 하지 않는다: 눌림을 가로채지 않고, 눌린 건반이 없다', async ({ page }) => {
  await openLesson(page, 'L09');
  for (const role of ['from', 'to'] as const) {
    const outline = page.getByTestId(`hand-outline-${role}`);
    await expect(outline).toHaveCount(1);
    expect(await outline.evaluate((el) => getComputedStyle(el).pointerEvents), `${role} 윤곽`).toBe('none');
  }
  await expect(page.locator('[data-testid^="key-"][data-state="pressed"]')).toHaveCount(0);
  // 도 자리 손과 파 자리 윤곽이 모두 덮는 솔(67) 건반을 눌러도 클릭이 건반에 닿는다(가로채면 클릭이 실패한다)
  await page.getByTestId('key-67').click();
  // 손 그림을 숨기면 윤곽도 함께 사라진다
  await page.getByTestId('toggle-hand').click();
  await expect(page.getByTestId('hand')).toHaveCount(0);
  await expect(page.locator('[data-testid^="hand-outline-"]')).toHaveCount(0);
});

test('조작 수: 처음에는 19개(두 버튼 포함), 완료에서는 "한 단계 앞으로"가 숨어 18개, 아이콘만 있는 버튼은 없다', async ({ page }) => {
  await openLesson(page, 'L09');
  expect(await controlCount(page), '처음').toBe(19);
  await forward(page, 5);
  await expect(next(page)).toBeHidden();
  await expect(reset(page)).toBeVisible();
  expect(await controlCount(page), '완료').toBe(18);
  expect(await iconOnlyButtons(page)).toEqual([]);
});

test('키보드로 "한 단계 앞으로"를 다섯 번 누르면, 그 단추가 숨는 순간 초점이 "처음으로"로 넘어간다', async ({ page }) => {
  await openLesson(page, 'L09');
  await next(page).focus();
  await expect(next(page)).toBeFocused();
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('Enter');
  await expect(page.getByTestId('shift-step-4')).toHaveAttribute('data-current', 'true');
  await expect(next(page)).toBeHidden();
  await expect(reset(page), '초점이 화면 밖으로 사라지지 않는다').toBeFocused();
  // 키보드로 처음으로 → 한 단계 앞으로가 다시 나타나고 단계가 비어 있다
  await page.keyboard.press('Enter');
  expect(await currentStep(page)).toBeNull();
  await expect(next(page)).toBeVisible();
});

test('두 버튼의 자리: 넓은 배치는 지금 패널, 좁은 배치는 건반 카드 머리말(단계 목록은 정보 띠)', async ({ page }) => {
  await openLesson(page, 'L09');
  const { layout } = await stageInfo(page);
  const panel = layout === 'wide' ? 'now' : 'info';
  expect(await regionOf(page, 'shift-steps'), '단계 목록').toBe(panel);
  for (const id of ['shift-next', 'shift-reset']) {
    expect(await regionOf(page, id), id).toBe(layout === 'wide' ? 'now' : 'keyboard');
    const { ok, why } = await fitsInRegion(page, id);
    expect(ok, why).toBe(true);
  }
  expect(await overlaps(page)).toEqual([]);
});

// ── 한 단계씩 보기 ──

test('한 단계 앞으로 다섯 번: 떼기 → 들기 → 이동 → 준비 → 완료가 차례로 강조되고, 손 번호·손자리는 완료에서만 바뀐다 (5.7, 15.2)', async ({ page }) => {
  await openLesson(page, 'L09');
  const cX = await keyX(page, C_KEY);
  const fX = await keyX(page, F_KEY);
  /** 단계마다 손 1이 있어야 할 x: 도 자리 → (이동 0.6) → 파 자리 */
  const handAt = [cX, cX, cX + (fX - cX) * 0.6, fX, fX];

  for (let step = 0; step < 5; step += 1) {
    await next(page).click();
    await expect(page.getByTestId(`shift-step-${step}`), `${STEP_NAMES[step]} 단계`).toHaveAttribute('data-current', 'true');
    await expect(page.getByTestId(`shift-step-${step}`)).toHaveAttribute('aria-current', 'step');
    expect(await currentStep(page), '지금 단계는 하나').toBe(step);
    expect(await phaseOf(page), `${STEP_NAMES[step]}의 손 모양`).toBe(PHASES[step]);
    // 새 손자리와 손 번호는 '준비'가 끝난 뒤(완료)에 켜진다: 이동 중에 번호만 먼저 바뀌지 않는다
    expect(await handPosition(page), `${STEP_NAMES[step]}의 손자리`).toBe(step < 4 ? C_POSITION : F_POSITION);
    await expect(page.getByTestId('now-info'), `${STEP_NAMES[step]}의 음 정보`).toHaveText(step < 4 ? AT_START : AT_ARRIVAL);
    await expectHandAt(page, handAt[step], `${STEP_NAMES[step]}에서 손의 가로 자리`);
  }
  // 완료: 파 자리의 손 5가 높은 도(72)에 놓이고, 그 건반이 지금 음이다
  await expect(page.getByTestId('key-72')).toHaveAttribute('data-state', 'now');
  await expect(next(page)).toBeHidden();
  await expect(reset(page)).toBeVisible();
});

test('완료 뒤 건반을 누르면 파 자리의 손 번호로 눌린다: 높은 도 = 손 5', async ({ page }) => {
  await openLesson(page, 'L09');
  await forward(page, 5);
  const box = await page.getByTestId('key-72').boundingBox();
  if (!box) throw new Error('높은 도 건반이 없습니다');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.85);
  await page.mouse.down();
  await expect(page.getByTestId('finger-badge-5')).toHaveAttribute('data-active', 'true');
  await expect(page.getByTestId('key-72')).toHaveAttribute('data-state', 'pressed');
  await page.mouse.up();
  await expect(page.locator('.finger-badge[data-active="true"]')).toHaveCount(0);
});

test('처음으로: 단계 없음, 손은 도 자리로 돌아가고 "한 단계 앞으로"가 다시 보인다', async ({ page }) => {
  await openLesson(page, 'L09');
  const cX = await keyX(page, C_KEY);
  // 이동 도중에서
  await forward(page, 3);
  await reset(page).click();
  expect(await currentStep(page)).toBeNull();
  expect(await handPosition(page)).toBe(C_POSITION);
  await expectHandAt(page, cX, '이동 도중에서 처음으로');
  // 완료에서
  await forward(page, 5);
  await expect(next(page)).toBeHidden();
  await reset(page).click();
  expect(await currentStep(page)).toBeNull();
  expect(await handPosition(page)).toBe(C_POSITION);
  await expect(page.getByTestId('now-info')).toHaveText(AT_START);
  await expect(next(page)).toBeVisible();
  await expectHandAt(page, cX, '완료에서 처음으로');
  // 처음부터 다시 떼기
  await forward(page, 1);
  expect(await currentStep(page)).toBe(0);
});

test('한 단계씩 볼 때 손은 한 단계에 250ms 로 미끄러진다', async ({ page }) => {
  await openLesson(page, 'L09');
  await forward(page, 1);
  const duration = () => page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="hand"] .rh2-hand-root') as Element).transitionDuration);
  expect(await duration()).toBe('0.25s');
  await settle(page);
});

// ── 재생 ──

type Snap = {
  t: number;
  step: number | null;
  position: string | null;
  phase: string | null;
  x: number | null;
  count: string | null;
  bigKind: string | null;
};
type Sampler = Window & { __shift?: Snap[]; __shiftOn?: boolean };

/** 화면이 갱신될 때마다 단계 목록·손의 한 장면을 적어 둔다(바뀐 것만) */
async function startSampling(page: Page) {
  await page.evaluate(() => {
    const w = window as Sampler;
    w.__shift = [];
    w.__shiftOn = true;
    const read = (): Snap => {
      const index = [...document.querySelectorAll('[data-testid^="shift-step-"]')].findIndex((el) => el.getAttribute('data-current') === 'true');
      const badge = document.querySelector('[data-testid="finger-badge-1"]')?.getBoundingClientRect();
      return {
        t: performance.now(),
        step: index < 0 ? null : index,
        position: document.querySelector('[data-testid="hand"]')?.getAttribute('data-position') ?? null,
        phase: document.querySelector('[data-testid="hand"] .right-hand-rig-v2')?.getAttribute('data-motion-phase') ?? null,
        x: badge ? Math.round(badge.x + badge.width / 2) : null,
        count: document.querySelector('[data-testid="count-in"]')?.textContent?.trim() ?? null,
        bigKind: document.querySelector('[data-testid="now-note"]')?.getAttribute('data-kind') ?? null,
      };
    };
    let last = '';
    const tick = () => {
      if (!w.__shiftOn) return;
      const snap = read();
      const key = JSON.stringify({ ...snap, t: 0 });
      if (key !== last) {
        last = key;
        w.__shift?.push(snap);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
async function stopSampling(page: Page): Promise<Snap[]> {
  return page.evaluate(() => {
    const w = window as Sampler;
    w.__shiftOn = false;
    return w.__shift ?? [];
  });
}
/** 같은 값이 이어지는 것을 한 번으로 줄인 순서 */
const sequenceOf = <T,>(values: T[]): T[] => values.filter((v, i, all) => i === 0 || v !== all[i - 1]);

/** 시범 듣기를 끝까지 돌리고 그 동안의 표본을 돌려준다 */
async function listenThrough(page: Page): Promise<Snap[]> {
  const act = page.getByTestId('act-listen');
  await startSampling(page);
  await act.click();
  await expect(act).toHaveAttribute('data-state', 'running');
  await expect(act).toHaveAttribute('data-state', 'current', { timeout: 20_000 });
  return stopSampling(page);
}

test('재생: 쉬는 박에 떼기·들기·이동·준비가 10·20·50·20% 로 지나가고, 손은 도 자리에서 파 자리로 가며, 끝나면 완료로 남는다 (4.7, 15.2)', async ({ page }) => {
  await seedSettings({})(page);
  await openLesson(page, 'L09');
  const cX = await keyX(page, C_KEY);
  const fX = await keyX(page, F_KEY);
  const samples = await listenThrough(page);
  expect(samples.length, '표본이 모였다').toBeGreaterThanOrEqual(20);

  // 단계 목록과 손은 같은 값을 읽는다: 단계 0~3 에서는 손자리가 도 자리, 파 자리이면 완료, 손 모양은 그 단계의 모양
  samples.forEach((s, i) => {
    if (s.step !== null && s.step < 4) {
      expect(s.position, `표본 ${i}: ${STEP_NAMES[s.step]} 중에는 손자리가 그대로`).toBe(C_POSITION);
      expect(s.phase, `표본 ${i}: ${STEP_NAMES[s.step]}의 손 모양`).toBe(PHASES[s.step]);
    }
    if (s.position === F_POSITION) expect(s.step, `표본 ${i}: 파 자리이면 완료`).toBe(4);
  });
  expect(sequenceOf(samples.map((s) => s.step).filter((s) => s !== null))).toEqual([0, 1, 2, 3, 4]);
  expect(sequenceOf(samples.map((s) => s.phase).filter((p) => p !== null && p !== 'ready'))).toEqual(['release', 'lift', 'translate', 'settle']);

  // 시작과 끝
  expect(samples[0]).toMatchObject({ step: null, position: C_POSITION, bigKind: 'idle' });
  expect(samples[samples.length - 1]).toMatchObject({ step: 4, position: F_POSITION, phase: 'ready', bigKind: 'idle' });
  expect(samples.some((s) => s.count === '4'), '예비박 4 가 보인다').toBe(true);

  // 시간: 쉼 2박 = 1000ms 의 10·20·50·20% = 100·200·500·200ms (화면 갱신과 장치 지연 몫으로 90ms 까지 본다)
  const startOf = (step: number) => samples.find((s) => s.step === step)?.t ?? Number.NaN;
  const spans = [startOf(1) - startOf(0), startOf(2) - startOf(1), startOf(3) - startOf(2), startOf(4) - startOf(3)];
  [100, 200, 500, 200].forEach((expected, i) => expect(Math.abs(spans[i] - expected), `${STEP_NAMES[i]}에 걸린 시간 ${Math.round(spans[i])}ms`).toBeLessThan(90));

  // 손의 가로 움직임: 떼기·들기에서는 제자리, 이동에서 파 자리로 가고(앞으로만), 준비 이후는 파 자리
  const xsOf = (step: number) => samples.filter((s) => s.step === step).flatMap((s) => (s.x === null ? [] : [s.x]));
  for (const x of [...xsOf(0), ...xsOf(1)]) expect(Math.abs(x - cX), '떼기·들기에서 손은 도 자리').toBeLessThanOrEqual(NEAR);
  const moving = xsOf(2);
  moving.forEach((x, i) => { if (i > 0) expect(x, '이동에서 손은 뒤로 가지 않는다').toBeGreaterThanOrEqual(moving[i - 1] - 1); });
  // 이동의 첫 표본은 시작 뒤 한두 프레임일 수 있어서(한 프레임에 두 자리 사이의 약 3%) 앞쪽 30% 안이면 도 자리에서 출발한 것으로 본다
  expect(moving[0], '이동은 도 자리 쪽에서 시작').toBeLessThan(cX + (fX - cX) * 0.3);
  expect(moving[moving.length - 1], '이동은 파 자리 쪽에서 끝').toBeGreaterThan(cX + (fX - cX) * 0.7);
  for (const x of [...xsOf(3), ...xsOf(4)]) expect(Math.abs(x - fX), '준비·완료에서 손은 파 자리').toBeLessThanOrEqual(NEAR);
  expect(await handPosition(page)).toBe(F_POSITION);
  expect(await currentStep(page)).toBe(4);
  await expect(page.getByTestId('now-info')).toHaveText(AT_ARRIVAL);
});

test('이동 도중에 정지하면 이동 시작 직전의 도 자리로 바로 돌아가고 단계는 비어 있다 (18.6-6)', async ({ page }) => {
  await seedSettings({})(page);
  await openLesson(page, 'L09');
  const cX = await keyX(page, C_KEY);
  await page.getByTestId('act-listen').click();
  await untilStep(page, 2);
  await page.getByTestId('stop').click();
  await expect(page.getByTestId('hand')).toHaveAttribute('data-position', C_POSITION);
  expect(await currentStep(page), '단계 없음').toBeNull();
  await expect(page.getByTestId('now-info')).toHaveText(AT_START);
  await expect(page.getByTestId('now-note')).toHaveText('도 자리 → 파 자리');
  await expect(next(page)).toBeVisible();
  // 미끄러짐 없이 바로 맞춘다(손 그림 스스로의 0.8초 이동으로 돌아가면 400ms 안에 닿지 못한다)
  await expectHandAt(page, cX, '정지 뒤 손의 자리(바로)', 400);
  expect(await phaseOf(page), '이동 중이던 손 모양이 남지 않는다').toBe('ready');
  // 이어서 한 단계 앞으로: 처음부터 떼기
  await forward(page, 1);
  expect(await currentStep(page)).toBe(0);
});

test('준비가 끝난 뒤(파 자리가 켜진 뒤)에 정지하면 도착 손자리에 남는다: 완료 (18.6-6)', async ({ page }) => {
  await seedSettings({})(page);
  await openLesson(page, 'L09');
  const fX = await keyX(page, F_KEY);
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('shift-step-4'), '완료').toHaveAttribute('data-current', 'true', { timeout: 15_000 });
  await page.getByTestId('stop').click();
  await expect(page.getByTestId('hand')).toHaveAttribute('data-position', F_POSITION);
  expect(await currentStep(page)).toBe(4);
  await expect(page.getByTestId('now-info')).toHaveText(AT_ARRIVAL);
  await expect(next(page)).toBeHidden();
  await expectHandAt(page, fX, '정지 뒤 손의 자리', 600);
  // 새로 시작하면 손은 도 자리로 돌아가 예비박부터 센다
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('count-in')).toBeVisible();
  await expect(page.getByTestId('hand')).toHaveAttribute('data-position', C_POSITION);
  expect(await currentStep(page)).toBeNull();
  await page.getByTestId('stop').click();
  // 이동 전(예비박)에 멈추면 출발 자리
  await expect(page.getByTestId('hand')).toHaveAttribute('data-position', C_POSITION);
  expect(await currentStep(page)).toBeNull();
});

test('재생 중에 한 단계 앞으로를 누르면 재생이 멈추고, 멈춘 자리에서 이어 간다', async ({ page }) => {
  await seedSettings({})(page);
  await openLesson(page, 'L09');
  const act = page.getByTestId('act-listen');
  await act.click();
  await untilStep(page, 1);
  await next(page).click();
  await expect(act).not.toHaveAttribute('data-state', 'running');
  // 이동이 끝나기 전에 멈췄으므로 도 자리에서 처음 → 떼기
  await expect(page.getByTestId('hand')).toHaveAttribute('data-position', C_POSITION);
  expect(await currentStep(page)).toBe(0);
});

test('재생 중 "준비"에서 한 단계 앞으로를 누르면, 움직임을 취소하고 손이 미끄러짐 없이 바로 도 자리의 "떼기"로 간다 (4.7)', async ({ page }) => {
  await seedSettings({})(page);
  await openLesson(page, 'L09');
  const cX = await keyX(page, C_KEY);
  const fX = await keyX(page, F_KEY);
  await page.getByTestId('act-listen').click();
  // '준비'(이동의 마지막 200ms)가 되는 바로 그 프레임에 누르고, 두 프레임(약 33ms) 뒤의 손 자리를 읽는다. 사이에 왕복이 없어야 해서 화면 안에서 다 한다
  const seen = await page.evaluate(
    () =>
      new Promise<{ step: number | null; before: number; after: number }>((resolve) => {
        const stepNow = () => {
          const index = [...document.querySelectorAll('[data-testid^="shift-step-"]')].findIndex((el) => el.getAttribute('data-current') === 'true');
          return index < 0 ? null : index;
        };
        const x = () => {
          const r = document.querySelector('[data-testid="finger-badge-1"]')?.getBoundingClientRect();
          return r ? r.x + r.width / 2 : Number.NaN;
        };
        const startedAt = performance.now();
        const look = () => {
          if (performance.now() - startedAt > 12_000) return resolve({ step: -2, before: Number.NaN, after: Number.NaN });
          if (stepNow() !== 3) return void requestAnimationFrame(look);
          const before = x();
          (document.querySelector('[data-testid="shift-next"]') as HTMLElement).click();
          requestAnimationFrame(() => requestAnimationFrame(() => resolve({ step: stepNow(), before, after: x() })));
        };
        look();
      }),
  );
  expect(seen.step, '눌렀더니 떼기').toBe(0);
  expect(Math.abs(seen.before - fX), '누르기 전에는 손이 파 자리 가까이').toBeLessThanOrEqual(NEAR * 2);
  expect(Math.abs(seen.after - cX), '두 프레임 뒤에는 이미 도 자리').toBeLessThanOrEqual(NEAR);
});

// ── 모션 줄이기 (4.7) ──

test('모션 줄이기: 한 단계씩 볼 때도 정지 그림 세 장(출발 · 중간 · 도착)이고 시간을 끌지 않는다', async ({ page }) => {
  await seedSettings({ motion: 'reduce' })(page);
  await openLesson(page, 'L09');
  const cX = await keyX(page, C_KEY);
  const fX = await keyX(page, F_KEY);
  const mid = (cX + fX) / 2;
  const duration = () => page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="hand"] .rh2-hand-root') as Element).transitionDuration);
  // 떼기·들기는 출발, 이동은 두 자리의 한가운데, 준비는 도착, 완료는 도착
  const stills = [cX, cX, mid, fX, fX];
  for (let step = 0; step < 5; step += 1) {
    await next(page).click();
    await expect(page.getByTestId(`shift-step-${step}`)).toHaveAttribute('data-current', 'true');
    expect(await duration(), `${STEP_NAMES[step]}에서 시간 끌기 없음`).toBe('0s');
    await expectHandAt(page, stills[step], `${STEP_NAMES[step]}의 정지 그림`, 600);
  }
});

test('모션 줄이기: 재생에서도 이동하는 쉼에는 정지 그림 세 장(도 자리 · 한가운데 · 파 자리)만 지나간다', async ({ page }) => {
  await seedSettings({ motion: 'reduce' })(page);
  await openLesson(page, 'L09');
  const cX = await keyX(page, C_KEY);
  const fX = await keyX(page, F_KEY);
  const samples = await listenThrough(page);
  const xs = [...new Set(samples.flatMap((s) => (s.x === null ? [] : [s.x])))].sort((a, b) => a - b);
  expect(xs, '손 가로 자리는 세 곳뿐').toHaveLength(3);
  expect(Math.abs(xs[0] - cX)).toBeLessThanOrEqual(NEAR);
  expect(Math.abs(xs[1] - (cX + fX) / 2)).toBeLessThanOrEqual(NEAR);
  expect(Math.abs(xs[2] - fX)).toBeLessThanOrEqual(NEAR);
  // 단계 목록은 그대로 떼기 → 들기 → 이동 → 준비 → 완료
  expect(sequenceOf(samples.map((s) => s.step).filter((s) => s !== null))).toEqual([0, 1, 2, 3, 4]);
});

// ── 글자·대비·잘림: 단계마다 ──

test('모든 단계에서 글자 크기·잘림·겹침·조작 수가 맞는다 (A1·C1)', async ({ page }) => {
  await openLesson(page, 'L09');
  for (let step = -1; step < 5; step += 1) {
    if (step >= 0) await next(page).click();
    const where = step < 0 ? '처음' : STEP_NAMES[step];
    const { samples, violations } = await measureText(page);
    expect(samples, `${where}: 잴 글자`).toBeGreaterThan(0);
    expect(violations, `${where}: 글자 크기`).toEqual([]);
    expect(await clipped(page), `${where}: 잘림`).toEqual([]);
    expect(await overlaps(page), `${where}: 영역 겹침`).toEqual([]);
    expect(await controlCount(page), `${where}: 조작 수`).toBeLessThanOrEqual(24);
    for (const id of ['shift-steps', 'now-note', 'now-info', 'now-instruction']) {
      const { ok, why } = await fitsInRegion(page, id);
      expect(ok, `${where}: ${why}`).toBe(true);
    }
  }
});

for (const contrast of ['normal', 'high'] as const) {
  test(`모든 단계에서 글자 대비가 맞는다 (A2, ${contrast === 'high' ? '높게' : '보통'})`, async ({ page }) => {
    await page.addInitScript((mode) => localStorage.setItem('melodica.v2.settings', JSON.stringify({ state: { contrast: mode }, version: 2 })), contrast);
    await openLesson(page, 'L09');
    for (let step = -1; step < 5; step += 1) {
      if (step >= 0) await next(page).click();
      const where = step < 0 ? '처음' : STEP_NAMES[step];
      const { violations, measured } = await measureContrast(page);
      expect(measured, `${where}: 대비를 잰 글자`).toBeGreaterThan(0);
      expect(violations, `${where}: 대비`).toEqual([]);
    }
  });
}

test('이동 도중에 일시정지하면 그 자리에서 멈추고(단계 · 손), 이어서 글자 크기와 잘림이 맞는다 (A1)', async ({ page }) => {
  await seedSettings({})(page);
  await openLesson(page, 'L09');
  const act = page.getByTestId('act-listen');
  await act.click();
  await untilStep(page, 1);
  await act.click();
  await expect(act).toHaveAttribute('data-state', 'paused');
  const step = await currentStep(page);
  expect(step, '일시정지한 단계').not.toBeNull();
  expect(step as number, '아직 이동이 끝나기 전').toBeLessThan(4);
  const frozen = { step, phase: await phaseOf(page), x: await handX(page) };
  await page.waitForTimeout(700);
  expect(await currentStep(page), '단계가 그대로').toBe(frozen.step);
  expect(await phaseOf(page), '손 모양이 그대로').toBe(frozen.phase);
  expect(Math.abs((await handX(page)) - frozen.x), '손이 그 자리에').toBeLessThanOrEqual(1);
  expect(await handPosition(page), '손자리는 아직 도 자리').toBe(C_POSITION);

  // 재생이 멈춘 장면에서 잰다(시간이 흘러 장면이 바뀌지 않는다)
  const { violations } = await measureText(page);
  expect(violations).toEqual([]);
  expect(await clipped(page)).toEqual([]);
  expect(await overlaps(page)).toEqual([]);
  expect(await controlCount(page)).toBeLessThanOrEqual(24);

  await page.getByTestId('stop').click();
  expect(await currentStep(page), '정지하면 단계가 비고').toBeNull();
  await expect(page.getByTestId('hand')).toHaveAttribute('data-position', C_POSITION);
});
