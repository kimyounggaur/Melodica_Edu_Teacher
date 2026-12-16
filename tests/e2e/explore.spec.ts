import { expect, test, type Page } from '@playwright/test';
import { NO_FINGER_TEXT } from '../../src/screens/lesson/lessonView';
import { screenAcceptance } from '../support/acceptance';
import { audioCounts, countAudio, resetOscillators } from '../support/audio';
import { settle } from '../support/drawing';
import { boxesOf, clipped, controlCount, fitsInRegion, measureText, obscuredControls, regionOf, stageInfo, textSizes } from '../support/inspect';
import { startSampling, stopSampling } from '../support/playback';
import { openLesson } from '../support/screens';
import type { LessonId } from '../support/screenNames';

// 인수 테스트(설계서 N0-3): A1·A2·C1. 해당 화면을 완성한 PR이 tests/pending.json에서 번호를 지운다.
// 음 익히기(N5-1)는 A1·C1(N4-3)에 이어 A2(고대비)까지 채워서 세 가지 모두 이 화면의 모든 차시(1·2·5·6·7)에서 돈다.
screenAcceptance('explore');

// ──────────────────────────────────────────────────────────────────────────────────────────────
// 음 익히기 차시 시험 (설계서 5.5·5.6·5.7, 6.1의 둘째 표, N5-1). 네 가지 화면 크기 모두에서 돈다.
// 소리는 스피커로 듣지 않는다: 소리 장치의 발음 횟수를 센다(tests/support/audio.ts).
// ──────────────────────────────────────────────────────────────────────────────────────────────

const SETTLE = 250; // 소리 장치가 발음을 만들기까지 기다리는 시간(ms)

/** 음 익히기 차시와 그 음 (7.2): 칩의 글자와 건반 번호 */
const CHIPS: Array<{ lesson: LessonId; names: string[]; midis: number[] }> = [
  { lesson: 'L01', names: ['도', '높은 도'], midis: [60, 72] },
  { lesson: 'L02', names: ['도', '레', '미', '파', '솔'], midis: [60, 62, 64, 65, 67] },
  { lesson: 'L05', names: ['도', '레', '미'], midis: [60, 62, 64] },
  { lesson: 'L06', names: ['도', '레', '미', '파', '솔'], midis: [60, 62, 64, 65, 67] },
  { lesson: 'L07', names: ['파', '솔', '라', '시', '높은 도'], midis: [65, 67, 69, 71, 72] },
];

/** 차시를 열고 음 익히기 화면(칩·건반·손)이 자리 잡을 때까지 기다린다 */
async function openExplore(page: Page, id: LessonId) {
  await openLesson(page, id);
  await expect(page.getByTestId('now-note')).toBeVisible();
  await expect(page.getByTestId('note-chips')).toBeVisible();
  await settle(page);
}

const chip = (page: Page, midi: number) => page.getByTestId(`note-chip-${midi}`);
const activeFingers = (page: Page) => page.locator('[data-testid^="finger-badge-"][data-active="true"]');

/** 건반 카드 머리말: 제목과 조작이 머리말 안에 있고 서로 겹치지 않으며, 단추 글자가 자기 상자 안에 있고 단추 안 여백이 눌리지 않았는가 */
function headerProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const header = document.querySelector<HTMLElement>('[data-testid="keyboard-header"]');
    if (!header) return ['keyboard-header 가 없습니다'];
    const scale = Number(document.querySelector<HTMLElement>('[data-stage]')?.dataset.scale ?? 1);
    const out: string[] = [];
    const bounds = header.getBoundingClientRect();
    const nameOf = (el: HTMLElement) => el.getAttribute('data-testid') ?? el.textContent?.trim().slice(0, 12) ?? el.tagName;
    const items = [...header.querySelectorAll<HTMLElement>('[data-testid="keyboard-title"], button, [role="switch"]')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    });
    for (const el of items) {
      const r = el.getBoundingClientRect();
      if (r.left < bounds.left - 1 || r.right > bounds.right + 1 || r.top < bounds.top - 1 || r.bottom > bounds.bottom + 1) {
        out.push(`${nameOf(el)} 이(가) 머리말 밖으로 나감`);
      }
      if (el.scrollWidth > el.clientWidth + 1) out.push(`${nameOf(el)} 의 내용이 넘침`);
      for (const text of el.querySelectorAll<HTMLElement>('span')) {
        const t = text.getBoundingClientRect();
        if (t.width > 1 && (t.left < r.left - 1 || t.right > r.right + 1)) out.push(`${nameOf(el)} 의 글자가 단추 밖으로 나감`);
      }
      // 단추 글자 양옆 여백(.ui-btn 은 안쪽 여백 24 씩): 줄어들어 글자가 테두리에 붙으면 알린다
      const label = el.querySelector<HTMLElement>('span');
      if (label && el.classList.contains('ui-btn') && (r.width - label.getBoundingClientRect().width) / scale < 40) {
        out.push(`${nameOf(el)} 의 안쪽 여백이 눌림`);
      }
    }
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i].getBoundingClientRect();
        const b = items[j].getBoundingClientRect();
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) {
          out.push(`${nameOf(items[i])} 과(와) ${nameOf(items[j])} 이(가) 겹침`);
        }
      }
    }
    return out;
  });
}

/** 칩 줄: 칩이 모두 칩 줄 상자 안에 있고, 서로 겹치지 않는가 */
function chipProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const row = document.querySelector<HTMLElement>('[data-testid="note-chips"]');
    if (!row) return ['note-chips 가 없습니다'];
    const bounds = row.getBoundingClientRect();
    const out: string[] = [];
    const chips = [...row.querySelectorAll<HTMLElement>('[data-testid^="note-chip-"]')];
    chips.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const name = el.getAttribute('data-testid');
      if (r.left < bounds.left - 1 || r.right > bounds.right + 1) out.push(`${name} 이(가) 칩 줄 밖으로 나감 (${Math.round(r.right - bounds.right)}px)`);
      if (i > 0 && r.left < chips[i - 1].getBoundingClientRect().right - 1) out.push(`${name} 이(가) 앞 칩과 겹침`);
    });
    return out;
  });
}

/** 화면 한 상태를 두루 잰다: 잘림·글자 크기·머리말·칩 줄·가려진 조작·조작 수 */
async function expectClean(page: Page, where: string, options: { popoverOpen?: boolean } = {}) {
  expect(await clipped(page), `${where}: 잘림`).toEqual([]);
  expect((await measureText(page)).violations, `${where}: 글자 크기`).toEqual([]);
  expect(await headerProblems(page), `${where}: 건반 카드 머리말`).toEqual([]);
  expect(await chipProblems(page), `${where}: 칩 줄`).toEqual([]);
  const fit = await fitsInRegion(page, 'note-chips');
  expect(fit.ok, `${where}: ${fit.why}`).toBe(true);
  expect(await controlCount(page), `${where}: 조작 수`).toBeLessThanOrEqual(24);
  // 펼침이 열려 있으면 그 아래 조작이 가려지는 것이 맞다
  if (!options.popoverOpen) expect(await obscuredControls(page), `${where}: 가려진 조작`).toEqual([]);
}

// ── 칩 ─────────────────────────────────────────────────────────────────────────────────────────

test('칩은 이 차시의 음을 그대로 늘어놓고, 처음에는 첫 음이 골라져 있다 (5.7)', async ({ page }) => {
  for (const { lesson, names, midis } of CHIPS) {
    await openExplore(page, lesson);
    const buttons = page.getByTestId('note-chips').getByRole('button');
    await expect(buttons, `${lesson} 칩 글자`).toHaveText(names);
    for (const [index, midi] of midis.entries()) {
      await expect(chip(page, midi), `${lesson} · ${names[index]}`).toHaveAttribute('aria-pressed', index === 0 ? 'true' : 'false');
    }
    // 칩이 놓이는 곳: 넓은 배치는 지금 패널, 좁은 배치는 정보 띠
    const { layout } = await stageInfo(page);
    expect(await regionOf(page, 'note-chips'), `${lesson} 칩 줄이 놓인 영역`).toBe(layout === 'wide' ? 'now' : 'info');
  }
});

test('칩을 눌러도 소리가 나지 않는다 — 건반을 누르면 난다 (5.7)', async ({ page }) => {
  await countAudio(page);
  await openExplore(page, 'L05');
  await page.waitForTimeout(SETTLE);
  await resetOscillators(page);
  for (const midi of [62, 64, 60]) await chip(page, midi).click();
  await page.waitForTimeout(SETTLE);
  expect((await audioCounts(page)).oscillators, '칩을 세 번 누른 뒤 발음 수').toBe(0);
  // 같은 방법으로 건반은 소리가 난다(재는 방법이 소리를 놓치지 않는다는 확인)
  await page.getByTestId('key-62').click();
  await page.waitForTimeout(SETTLE);
  expect((await audioCounts(page)).oscillators, '건반을 한 번 누른 뒤 발음 수').toBe(1);
});

test('칩으로 고른 음이 큰 계이름·음 정보·악보 음 지도·건반·손에 같이 나타난다 (5차시 미)', async ({ page }) => {
  await openExplore(page, 'L05');
  await expect(page.getByTestId('now-note')).toHaveText('도');
  await chip(page, 64).click();
  await expect(page.getByTestId('now-note')).toHaveText('미');
  await expect(page.getByTestId('now-note')).toHaveAttribute('data-kind', 'idle');
  await expect(page.getByTestId('now-info')).toHaveText('E4 · 손 3');
  await expect(page.getByTestId('staff-note-2')).toHaveAttribute('data-current', 'true');
  await expect(page.getByTestId('staff-note-0')).toHaveAttribute('data-current', 'false');
  await expect(page.getByTestId('staff-cursor')).toHaveAttribute('data-index', '2');
  await expect(page.getByTestId('key-64')).toHaveAttribute('data-state', 'now');
  await expect(page.getByTestId('key-60')).toHaveAttribute('data-state', 'lesson');
  await expect(chip(page, 64)).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 60)).toHaveAttribute('aria-pressed', 'false');
  // 손은 고른 음을 누르는 모양으로 선다(소리 없이): 손 3 하나만 눌림
  await expect(activeFingers(page)).toHaveCount(1);
  await expect(page.getByTestId('finger-badge-3')).toHaveAttribute('data-active', 'true');
});

test('고른 음은 차시마다 저장돼서 새로 열어도 남고, 다른 차시에는 영향이 없다', async ({ page }) => {
  await openExplore(page, 'L05');
  await chip(page, 64).click();
  await page.reload();
  await expect(page.getByTestId('now-note')).toHaveText('미');
  await expect(chip(page, 64)).toHaveAttribute('aria-pressed', 'true');
  await openExplore(page, 'L06');
  await expect(chip(page, 60)).toHaveAttribute('aria-pressed', 'true'); // 6차시는 첫 음 그대로
  await expect(page.getByTestId('now-note')).toHaveText('도');
  await openExplore(page, 'L05');
  await expect(page.getByTestId('now-note')).toHaveText('미');
});

test('재생 중에 칩을 누르면 멈추고 그 음으로 바뀐다 (6.1: 연습을 바꾸면 정지 후 적용)', async ({ page }) => {
  await openExplore(page, 'L05');
  const listen = page.getByTestId('act-listen');
  await listen.click();
  await expect(listen).toHaveAttribute('data-state', 'running');
  await chip(page, 62).click();
  await expect(listen).toHaveAttribute('data-state', 'current');
  await expect(page.getByTestId('now-note')).toHaveAttribute('data-kind', 'idle');
  await expect(page.getByTestId('now-note')).toHaveText('레');
  await expect(chip(page, 62)).toHaveAttribute('aria-pressed', 'true');
});

test('고른 음으로 시범 듣기를 하면 그 음을 연주하고, 끝나면 그 음을 누른 모양으로 돌아온다', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('melodica.v2.settings', JSON.stringify({ state: { bpm: 120 }, version: 2 })));
  await openExplore(page, 'L05');
  await chip(page, 64).click();
  await startSampling(page);
  const listen = page.getByTestId('act-listen');
  await listen.click();
  await expect(listen).toHaveAttribute('data-state', 'running');
  await expect(listen).toHaveAttribute('data-state', 'current', { timeout: 20_000 });
  const samples = await stopSampling(page);
  const played = samples.filter((s) => s.bigKind === 'note').flatMap((s) => s.pressed);
  expect(new Set(played), '재생 중 눌린 건반').toEqual(new Set([64]));
  expect(samples.some((s) => s.bigKind === 'note' && s.big === '미' && s.finger === 3), '미를 손 3으로 누름').toBe(true);
  const last = samples[samples.length - 1];
  expect(last.bigKind).toBe('idle');
  expect(last.big).toBe('미');
  expect(last.finger, '끝난 뒤에도 고른 음을 누른 모양').toBe(3);
  expect(last.pressed, '끝난 뒤 건반 눌림은 없다').toEqual([]);
});

// ── 차시마다 다른 조작 ─────────────────────────────────────────────────────────────────────────

test('건반 카드 머리말의 조작은 차시의 controls 대로만 놓인다: 1·5·6차시 옥타브, 2차시 손 따로 보기, 7차시 손자리+옥타브 (5.5)', async ({ page }) => {
  // 조작 수는 5.7 표의 숫자(위 줄 6 + 아래 줄 8 + 칩 + 이 차시의 조작 + 가리기 토글)를 손으로 옮겨 적었다.
  // 1차시만 표보다 하나 적다: 표의 18은 "이전 차시"를 센 값인데, 5.2는 1차시에서 이 버튼을 자리만 두고 숨기라고 한다.
  const expected: Record<string, { 'hand-alone': number; 'position-toggle': number; octave: number; controls: number }> = {
    L01: { 'hand-alone': 0, 'position-toggle': 0, octave: 1, controls: 18 - 1 },
    L02: { 'hand-alone': 1, 'position-toggle': 0, octave: 0, controls: 23 },
    L05: { 'hand-alone': 0, 'position-toggle': 0, octave: 1, controls: 21 },
    L06: { 'hand-alone': 0, 'position-toggle': 0, octave: 1, controls: 23 },
    L07: { 'hand-alone': 0, 'position-toggle': 1, octave: 1, controls: 24 },
  };
  for (const [lesson, { controls, ...counts }] of Object.entries(expected)) {
    await openExplore(page, lesson as LessonId);
    for (const [testid, count] of Object.entries(counts)) {
      await expect(page.getByTestId(testid), `${lesson} · ${testid}`).toHaveCount(count);
    }
    expect(await regionOf(page, 'keyboard-header'), lesson).toBe('keyboard');
    expect(await controlCount(page), `${lesson} 조작 수`).toBe(controls);
  }
});

test('1차시: 손 그림이 없고 묶음 글자(2·3)가 보이며, 가리기 토글은 계이름뿐이다 (5.7)', async ({ page }) => {
  await openExplore(page, 'L01');
  await expect(page.getByTestId('hand')).toHaveCount(0);
  await expect(page.locator('[data-testid^="finger-badge-"]')).toHaveCount(0);
  await expect(page.getByTestId('group-bracket-2')).toBeVisible();
  await expect(page.getByTestId('group-bracket-3')).toBeVisible();
  await expect(page.getByTestId('toggle-names')).toHaveCount(1);
  await expect(page.getByTestId('toggle-fingers')).toHaveCount(0);
  await expect(page.getByTestId('toggle-hand')).toHaveCount(0);
  expect((await measureText(page)).violations).toEqual([]);
  // 묶음 글자는 그림이 줄어도 무대 기준 30 이상(5.7)
  const { scale } = await stageInfo(page);
  const labels = (await textSizes(page)).filter((t) => t.text.endsWith('개 묶음'));
  expect(labels.map((t) => t.text).sort()).toEqual(['2개 묶음', '3개 묶음']);
  for (const label of labels) expect(label.px / scale, `${label.text} 글자 크기(무대 기준)`).toBeGreaterThanOrEqual(30 - 0.05);
});

test('7차시 손자리: "도 자리로 바꾸기"를 누르면 파는 손 4가 되고 손이 도 위로 옮겨 가며, 되돌리면 파 = 손 1 (5.5·5.7)', async ({ page }) => {
  await countAudio(page);
  await openExplore(page, 'L07');
  const toggle = page.getByTestId('position-toggle');
  await expect(toggle).toHaveText('도 자리로 바꾸기');
  await expect(toggle).toHaveAttribute('data-position', 'f-position');
  await expect(page.getByTestId('now-info')).toHaveText('F4 · 손 1');
  await expect(page.getByTestId('finger-badge-1')).toHaveAttribute('data-active', 'true');
  await page.waitForTimeout(SETTLE);
  await resetOscillators(page);

  const centerX = async (testid: string) => {
    const [box] = await boxesOf(page, `[data-testid="${testid}"]`);
    expect(box, `${testid} 상자`).toBeDefined();
    return { x: box.x + box.width / 2, width: box.width };
  };
  const keyWidth = (await centerX('key-60')).width;
  // 파 자리: 손 1이 파(65) 위
  expect(Math.abs((await centerX('finger-badge-1')).x - (await centerX('key-65')).x), '파 자리에서 손 1은 파 위').toBeLessThan(keyWidth * 0.3);

  await toggle.click();
  await expect(toggle).toHaveText('파 자리로 바꾸기');
  await expect(toggle).toHaveAttribute('data-position', 'c-position');
  await expect(page.getByTestId('now-info')).toHaveText('F4 · 손 4');
  // 손이 옮겨 가는 동안은 눌림 모양이 없다가, 끝나면 손 4가 파를 누른 모양
  await expect(page.getByTestId('finger-badge-4')).toHaveAttribute('data-active', 'true', { timeout: 5_000 });
  await expect(activeFingers(page)).toHaveCount(1);
  await expect
    .poll(async () => Math.abs((await centerX('finger-badge-1')).x - (await centerX('key-60')).x), { message: '도 자리에서 손 1은 도 위', timeout: 5_000 })
    .toBeLessThan(keyWidth * 0.3);

  // 도 자리에서 라는 손이 닿지 않는다: 손 번호를 지어내지 않는다
  await chip(page, 69).click();
  await expect(page.getByTestId('now-info')).toHaveText(`A4 · ${NO_FINGER_TEXT}`);
  await expect(activeFingers(page)).toHaveCount(0);

  // 되돌리기
  await toggle.click();
  await expect(toggle).toHaveText('도 자리로 바꾸기');
  await expect(page.getByTestId('now-info')).toHaveText('A4 · 손 3');
  await chip(page, 65).click();
  await expect(page.getByTestId('now-info')).toHaveText('F4 · 손 1');
  await expect(page.getByTestId('finger-badge-1')).toHaveAttribute('data-active', 'true', { timeout: 5_000 });
  expect((await audioCounts(page)).oscillators, '손자리를 바꾸고 칩을 눌러도 소리는 나지 않는다').toBe(0);
});

test('고른 손자리는 새로 열어도 남는다 (7차시)', async ({ page }) => {
  await openExplore(page, 'L07');
  await page.getByTestId('position-toggle').click();
  await page.reload();
  await expect(page.getByTestId('position-toggle')).toHaveText('파 자리로 바꾸기');
  await expect(page.getByTestId('now-info')).toHaveText('F4 · 손 4');
});

test('옥타브: 펼침에서 낮게·기본·높게를 고르면 건반 범위와 머리말이 바뀌고 새로 열어도 남는다 (5.5)', async ({ page }) => {
  await openExplore(page, 'L05');
  const trigger = page.getByTestId('octave');
  await expect(trigger).toHaveText('옥타브 기본');
  await expect(page.getByTestId('octave-popover')).toHaveCount(0);

  await trigger.click();
  const popover = page.getByTestId('octave-popover');
  await expect(popover).toBeVisible();
  await expect(page.getByTestId('octave-low')).toHaveText('낮게');
  await expect(page.getByTestId('octave-base')).toHaveText('기본');
  await expect(page.getByTestId('octave-high')).toHaveText('높게');
  await expect(page.getByTestId('octave-base')).toHaveAttribute('aria-checked', 'true');
  await expectClean(page, '옥타브 펼침 열림', { popoverOpen: true });

  await page.getByTestId('octave-high').click();
  await expect(popover).toBeHidden();
  await expect(trigger).toHaveText('옥타브 높게');
  await expect(page.getByTestId('keyboard-title')).toHaveText('확대 보기 · 도(C5)~높은 도(C6)');
  await expect(page.getByTestId('key-72')).toBeVisible();
  await expect(page.getByTestId('key-84')).toBeVisible();
  await expect(page.getByTestId('key-60')).toHaveCount(0);

  await trigger.click();
  await page.getByTestId('octave-low').click();
  await expect(trigger).toHaveText('옥타브 낮게');
  await expect(page.getByTestId('keyboard-title')).toHaveText('확대 보기 · 도(C3)~높은 도(C4)');
  await expect(page.getByTestId('key-48')).toBeVisible();
  await expect(page.getByTestId('key-60')).toBeVisible();
  await expect(page.getByTestId('key-72')).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId('octave')).toHaveText('옥타브 낮게');
  await expect(page.getByTestId('keyboard-title')).toHaveText('확대 보기 · 도(C3)~높은 도(C4)');

  await page.getByTestId('octave').click();
  await page.getByTestId('octave-base').click();
  await expect(page.getByTestId('keyboard-title')).toHaveText('확대 보기 · 도(C4)~높은 도(C5)');
  await expect(page.getByTestId('key-60')).toBeVisible();
});

test('옥타브 펼침은 Esc 로 닫히고, 고르지 않으면 아무것도 바뀌지 않는다', async ({ page }) => {
  await openExplore(page, 'L06');
  await page.getByTestId('octave').click();
  await expect(page.getByTestId('octave-popover')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('octave-popover')).toBeHidden();
  await expect(page.getByTestId('octave')).toHaveText('옥타브 기본');
  await expect(page.getByTestId('keyboard-title')).toHaveText('확대 보기 · 도(C4)~높은 도(C5)');
});

test('2차시 손 따로 보기: 누르면 건반 자리에 손 그림이 나오고, 다시 누르면 건반으로 돌아온다 (5.7)', async ({ page }) => {
  await openExplore(page, 'L02');
  const button = page.getByTestId('hand-alone');
  await expect(button).toHaveText('손 따로 보기');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('hand-alone-picture')).toHaveCount(0);
  await expect(page.getByTestId('key-60')).toBeVisible();

  await button.click();
  const picture = page.getByTestId('hand-alone-picture');
  await expect(picture).toBeVisible();
  await expect(picture).toHaveAttribute('alt', '오른손 엄지부터 새끼손가락까지 손 1~5');
  await expect(button).toHaveText('건반으로 돌아가기');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('keyboard')).toHaveCount(0);
  await expect(page.getByTestId('hand')).toHaveCount(0);
  expect(await picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), '그림 파일을 읽었다').toBe(true);
  // 그림은 건반 카드 안에서 머리말 아래의 그림 상자를 채우되 카드 밖으로 나가지 않는다
  const [card] = await boxesOf(page, '[data-region="keyboard"]');
  const [header] = await boxesOf(page, '[data-testid="keyboard-header"]');
  const [box] = await boxesOf(page, '[data-testid="hand-alone-picture"]');
  expect(box.x).toBeGreaterThanOrEqual(card.x - 1);
  expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width + 1);
  expect(box.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
  expect(box.y + box.height).toBeLessThanOrEqual(card.y + card.height + 1);
  expect(box.height, '그림이 건반 카드의 절반 넘게 크다').toBeGreaterThan(card.height / 2);
  await expectClean(page, '손 따로 보기');

  await button.click();
  await expect(button).toHaveText('손 따로 보기');
  await expect(page.getByTestId('hand-alone-picture')).toHaveCount(0);
  await expect(page.getByTestId('key-60')).toBeVisible();
  await expect(page.getByTestId('hand')).toBeVisible();
});

// ── 자리와 잘림 ────────────────────────────────────────────────────────────────────────────────

test('모든 음 익히기 차시에서 칩·머리말이 잘리거나 겹치지 않는다 (4.2·4.3·5.5·5.6)', async ({ page }) => {
  for (const { lesson } of CHIPS) {
    await openExplore(page, lesson);
    await expectClean(page, lesson);
  }
});

test('7차시의 가장 붐비는 상태(도 자리 + 높은 옥타브 + 칩 선택)에서도 잘리거나 겹치지 않는다', async ({ page }) => {
  await openExplore(page, 'L07');
  await page.getByTestId('position-toggle').click();
  await page.getByTestId('octave').click();
  await page.getByTestId('octave-high').click();
  await chip(page, 72).click();
  await expect(page.getByTestId('now-note')).toHaveText('높은 도');
  await settle(page);
  await expectClean(page, '7차시 도 자리 · 높게 · 높은 도');
});

test('가리기 토글을 모두 켜도 머리말·칩 줄이 그대로다', async ({ page }) => {
  await openExplore(page, 'L07');
  for (const toggle of ['toggle-names', 'toggle-fingers', 'toggle-hand']) await page.getByTestId(toggle).click();
  await settle(page);
  await expectClean(page, '7차시 가리기 모두 켬');
});

test('정보 띠(좁은 배치)의 셋째 칸: 가만히 있을 때 음 칩, 재생이 시작되면 칩 자리에 박 표시 (5.6) — 넓은 배치는 칩이 그대로 있다', async ({ page }) => {
  await openExplore(page, 'L05');
  const { layout } = await stageInfo(page);
  const listen = page.getByTestId('act-listen');
  await expect(page.getByTestId('note-chips')).toBeVisible();
  if (layout === 'narrow') await expect(page.getByTestId('beat-display')).toHaveCount(0);
  else await expect(page.getByTestId('beat-display')).toBeVisible();

  await listen.click();
  await expect(listen).toHaveAttribute('data-state', 'running');
  await expect(page.getByTestId('beat-display')).toBeVisible();
  if (layout === 'narrow') await expect(page.getByTestId('note-chips')).toHaveCount(0);
  else await expect(page.getByTestId('note-chips')).toBeVisible();

  await page.getByTestId('stop').click();
  await expect(listen).toHaveAttribute('data-state', 'current');
  await expect(page.getByTestId('note-chips')).toBeVisible();
  if (layout === 'narrow') await expect(page.getByTestId('beat-display')).toHaveCount(0);
});
