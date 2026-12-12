import { expect, test, type Page } from '@playwright/test';
import { content, type LessonId } from '../../src/content';
import { clipped, controlCount, fitsInRegion, measureContrast, measureText, obscuredControls, overlaps, regionOf, stageInfo, type Box } from '../support/inspect';
import { settle } from '../support/drawing';
import { openLesson } from '../support/screens';

// N4-3: 수업 화면의 카드 셋과 지금 패널(넓은 배치)·정보 띠(좁은 배치) (설계서 4.2·4.3·5.4~5.6).
// 영역 자리와 칸의 좌표는 설계서 표의 숫자를 손으로 옮겨 적었다(코드에서 뽑지 않았다).
// 화면 크기 네 가지는 4개 프로젝트가 맡는다: 무대 폭 1920(1920×1080·1366×768), 1728(1280×800), 1440(1024×768).

const SESSION_KEY = 'melodica.v2.session';
const SETTINGS_KEY = 'melodica.v2.settings';
const LESSON_IDS = content.lessons.map((lesson) => lesson.id);

/** 4.2: 넓은 배치 영역 [x, y, 폭, 높이]. W 는 무대 폭(1920 또는 1728) */
const wideRegions = (W: number): Record<string, [number, number, number, number]> => ({
  header: [0, 0, W, 80],
  score: [40, 100, W - 520, 240],
  keyboard: [40, 360, W - 520, 580],
  now: [W - 456, 100, 416, 840],
  footer: [0, 960, W, 120],
});
/** 4.3: 좁은 배치 영역 (무대 폭 1440) */
const NARROW_REGIONS: Record<string, [number, number, number, number]> = {
  header: [0, 0, 1440, 80],
  score: [40, 96, 1360, 200],
  keyboard: [40, 312, 1360, 500],
  info: [40, 828, 1360, 116],
  footer: [0, 960, 1440, 120],
};

/** 숨 차시(3·4차시)의 가운데 카드는 건반이 아니라 숨·박 판이다(N5-2). 판도 건반 카드와 같은 keyboard 영역에 놓인다 */
const BREATH_LESSONS: readonly LessonId[] = ['L03', 'L04'];

/** 차시를 열고 수업 화면(악보·건반 또는 숨·박 판·지금 패널)이 보일 때까지 기다린다. 12차시는 확인으로 열려서 보기로 바꾼다 */
async function openLessonScreen(page: Page, id: LessonId) {
  await openLesson(page, id);
  if (id === 'L12') await page.getByTestId('act-look').click();
  await expect(page.getByTestId('now-note')).toBeVisible();
  await expect(page.getByTestId(BREATH_LESSONS.includes(id) ? 'board' : 'keyboard')).toBeVisible();
  await expect(page.getByTestId('staff')).toBeVisible();
  await settle(page);
}

/** 페이지를 열기 전에 저장값을 심는다(주소를 다시 열어도 같은 값이다) */
async function seed(page: Page, session?: object, settings?: object) {
  await page.addInitScript(
    ([sessionKey, sessionValue, settingsKey, settingsValue]) => {
      if (sessionValue) localStorage.setItem(sessionKey, sessionValue);
      if (settingsValue) localStorage.setItem(settingsKey, settingsValue);
    },
    [SESSION_KEY, session ? JSON.stringify({ state: session, version: 2 }) : '', SETTINGS_KEY, settings ? JSON.stringify({ state: settings, version: 2 }) : ''] as const,
  );
}

/** Shift+2: 도(C4)에서 한 옥타브 위의 레(D5=74)를 누른다 (6.4). 눌린 채로 둔다 */
async function holdShiftDigit2(page: Page) {
  await page.keyboard.down('Shift');
  await page.keyboard.down('Digit2');
}
async function releaseShiftDigit2(page: Page) {
  await page.keyboard.up('Digit2');
  await page.keyboard.up('Shift');
}

/** data-testid 요소의 무대 기준 좌표 */
function docBox(page: Page, id: string): Promise<Box> {
  return page.evaluate((name) => {
    const stage = document.querySelector<HTMLElement>('[data-stage]');
    const el = document.querySelector(`[data-testid="${name}"]`);
    if (!stage || !el) throw new Error(`${name}가 없습니다`);
    const s = stage.getBoundingClientRect();
    const scale = s.width / Number(stage.dataset.width);
    const r = el.getBoundingClientRect();
    return { x: (r.x - s.x) / scale, y: (r.y - s.y) / scale, width: r.width / scale, height: r.height / scale };
  }, id);
}

/**
 * 영역(`data-region`)마다 무대 기준 좌표. 배율은 무대 폭에서 직접 구한다:
 * data-scale 은 소수 셋째 자리까지만 있어 1280×800(무대 1728)에서 0.6쯤 어긋나기 때문이다.
 */
function regionDocBoxes(page: Page): Promise<Record<string, Box>> {
  return page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('[data-stage]');
    if (!stage) throw new Error('[data-stage]가 없습니다');
    const s = stage.getBoundingClientRect();
    const scale = s.width / Number(stage.dataset.width);
    const out: Record<string, { x: number; y: number; width: number; height: number }> = {};
    for (const el of document.querySelectorAll('[data-region]')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      out[el.getAttribute('data-region') ?? ''] = { x: (r.x - s.x) / scale, y: (r.y - s.y) / scale, width: r.width / scale, height: r.height / scale };
    }
    return out;
  });
}

/** 요소의 글자 크기(무대 기준 px: 무대 배율을 곱하기 전의 계산된 값) */
const fontSize = (page: Page, id: string): Promise<number> =>
  page.evaluate((name) => {
    const el = document.querySelector(`[data-testid="${name}"]`);
    if (!el) throw new Error(`${name}가 없습니다`);
    return parseFloat(getComputedStyle(el).fontSize);
  }, id);

test('영역은 4.2·4.3의 표대로 놓인다: 악보·건반 카드와 지금 패널(넓은 배치) 또는 정보 띠(좁은 배치)', async ({ page }) => {
  await openLessonScreen(page, 'L05');
  const { width, layout } = await stageInfo(page);
  expect([1920, 1728, 1440]).toContain(width);
  const want = layout === 'wide' ? wideRegions(width) : NARROW_REGIONS;
  const boxes = await regionDocBoxes(page);
  for (const [name, [x, y, w, h]] of Object.entries(want)) {
    expect(boxes[name], `${name} 영역이 있다`).toBeDefined();
    expect(boxes[name].x, `${name} x`).toBeCloseTo(x, 0);
    expect(boxes[name].y, `${name} y`).toBeCloseTo(y, 0);
    expect(boxes[name].width, `${name} 폭`).toBeCloseTo(w, 0);
    expect(boxes[name].height, `${name} 높이`).toBeCloseTo(h, 0);
  }
  // 이 배치에 없는 쪽 영역은 그리지 않는다
  expect(boxes[layout === 'wide' ? 'info' : 'now'], '다른 배치의 영역').toBeUndefined();
});

test('12개 차시 모두: 지금 패널(정보 띠)의 잘림 0, 영역 겹침 0, 글자 크기·대비, 가려짐, 조작 24개 이하 (가장 긴 지시문인 3·7차시 포함, 4.4·5.6·5.7)', async ({ page }) => {
  for (const id of LESSON_IDS) {
    await openLessonScreen(page, id);
    const { layout } = await stageInfo(page);
    const panel = layout === 'wide' ? 'now' : 'info';
    for (const testid of ['now-note', 'now-info', 'now-instruction']) {
      expect(await regionOf(page, testid), `${id} ${testid}의 영역`).toBe(panel);
      const fit = await fitsInRegion(page, testid);
      expect(fit.ok, `${id} ${testid}: ${fit.why}`).toBe(true);
    }
    expect(await clipped(page), `${id} 잘림`).toEqual([]);
    expect(await overlaps(page), `${id} 영역 겹침`).toEqual([]);
    expect((await measureText(page)).violations, `${id} 글자 크기`).toEqual([]);
    expect((await measureContrast(page)).violations, `${id} 글자 대비`).toEqual([]);
    expect(await obscuredControls(page), `${id} 가려진 조작`).toEqual([]);
    expect(await controlCount(page), `${id} 조작 수`).toBeLessThanOrEqual(24);
  }
});

test('지금 패널의 칸 높이 예산: 큰 계이름 140 · 음 정보 88 · 수행 지시가 5.6의 차례대로 놓인다 (넓은 배치)', async ({ page }) => {
  await openLessonScreen(page, 'L05');
  const { layout } = await stageInfo(page);
  test.skip(layout !== 'wide', '넓은 배치에만 있다');
  const panel = (await regionDocBoxes(page)).now;
  const note = await docBox(page, 'now-note');
  const info = await docBox(page, 'now-info');
  const instruction = await docBox(page, 'now-instruction');
  // 패널 안쪽 여백 24 → 소제목 28 → 사이 12 → 큰 계이름 140 → 사이 12 → 음 정보 88(2줄까지) → 사이 12 → 수행 지시
  expect(note.x, '큰 계이름 x').toBeCloseTo(panel.x + 24, 0);
  expect(note.width, '안쪽 폭').toBeCloseTo(368, 0);
  expect(note.y, '큰 계이름 y').toBeCloseTo(panel.y + 24 + 28 + 12, 0);
  // 큰 계이름 상자는 글자 높이(글자 크기의 약 1.45배)까지 담느라 140보다 크지만, 아래 바깥 여백이 그만큼 음수라서 차지하는 자리는 140이다:
  // 그래서 상자 높이가 아니라 다음 칸의 자리(음 정보 y = 큰 계이름 y + 140 + 12)로 예산을 확인한다
  expect(note.height, '큰 계이름 상자는 140 칸 이상').toBeGreaterThanOrEqual(140);
  expect(info.y, '음 정보 y').toBeCloseTo(note.y + 140 + 12, 0);
  expect(info.height, '음 정보 높이').toBeGreaterThanOrEqual(87.5);
  expect(instruction.y, '수행 지시 y').toBeCloseTo(info.y + 88 + 12, 0);
  expect(instruction.height, '수행 지시: 4줄(173)은 들어간다').toBeGreaterThanOrEqual(172.5);
  // 음 칩 줄(72, N5-1)은 수행 지시 아래, 박 표시와 토글은 그 아래, 모두 패널 안쪽 여백 안에 있다
  const chips = await docBox(page, 'chip-row');
  const beat = await docBox(page, 'beat-display');
  const toggles = await docBox(page, 'toggle-names');
  expect(chips.y, '칩 줄은 수행 지시 아래').toBeGreaterThanOrEqual(instruction.y + instruction.height - 0.5);
  expect(chips.height, '칩 줄 높이').toBeCloseTo(72, 0);
  expect(beat.y, '박 표시는 칩 줄 아래').toBeGreaterThanOrEqual(chips.y + chips.height - 0.5);
  expect(toggles.y, '토글은 박 표시 아래').toBeGreaterThanOrEqual(beat.y + beat.height - 1);
  expect(toggles.y + toggles.height, '토글은 패널 아래 여백 24 안쪽').toBeLessThanOrEqual(panel.y + panel.height - 24 + 1);
});

test('정보 띠의 칸: 큰 계이름 260 · 수행 지시 600 · 오른쪽 432, 사이 16, 양옆 18 (좁은 배치)', async ({ page }) => {
  // 오른쪽 칸은 음 익히기 차시에서는 가만히 있을 때 음 칩, 그 밖의 차시(와 재생 중)는 박 표시다 (5.6, N5-1)
  await openLessonScreen(page, 'L07');
  const { layout } = await stageInfo(page);
  test.skip(layout !== 'narrow', '좁은 배치에만 있다');
  const band = (await regionDocBoxes(page)).info;
  const note = await docBox(page, 'now-note');
  const instruction = await docBox(page, 'now-instruction');
  const side = await docBox(page, 'note-chips');
  expect(note.x, '큰 계이름 x').toBeCloseTo(band.x + 18, 0);
  expect(note.width, '큰 계이름 칸 폭').toBeLessThanOrEqual(260.5);
  expect(instruction.x, '수행 지시 x').toBeCloseTo(band.x + 18 + 260 + 16, 0);
  expect(instruction.width, '수행 지시 칸 폭').toBeCloseTo(600, 0);
  expect(side.x, '음 칩 줄 x').toBeCloseTo(band.x + 18 + 260 + 16 + 600 + 16, 0);
  expect(side.width, '오른쪽 칸 폭').toBeLessThanOrEqual(432.5);
  // 연습곡 차시는 같은 칸에 박 표시가 있다
  await openLessonScreen(page, 'L10');
  const beat = await docBox(page, 'beat-display');
  expect(beat.x, '박 표시 x').toBeCloseTo(band.x + 18 + 260 + 16 + 600 + 16, 0);
  expect(beat.width, '오른쪽 칸 폭').toBeLessThanOrEqual(432.5);
  // 수행 지시는 2줄까지: 30 × 줄 높이로 띠 높이 116 안에 들어간다
  expect(instruction.height, '수행 지시 높이').toBeLessThanOrEqual(116);
  // 토글은 정보 띠가 아니라 건반 카드 머리말로 간다
  expect(await regionOf(page, 'toggle-names')).toBe('keyboard');
});

test('큰 계이름 글자 크기: 기본 132(넓은) · 72(좁은), "높은 도"는 칸에 맞게 줄어도 학생용 30 이상 (5.6)', async ({ page }) => {
  await openLessonScreen(page, 'L05');
  const { layout } = await stageInfo(page);
  expect(await fontSize(page, 'now-note')).toBe(layout === 'wide' ? 132 : 72);
  // 7차시(파 자리)의 다섯째 음이 높은 도: 음 정보는 "C5 · 손 5"
  await seed(page, { lessonId: 'L07', perLesson: { L07: { noteIndex: 4 } } });
  await openLessonScreen(page, 'L07');
  await expect(page.getByTestId('now-note')).toHaveText('높은 도');
  await expect(page.getByTestId('now-info')).toHaveText('C5 · 손 5');
  const size = await fontSize(page, 'now-note');
  expect(size, '높은 도 글자 크기').toBeGreaterThanOrEqual(layout === 'wide' ? 100 : 70);
  expect(size, '높은 도 글자 크기').toBeLessThanOrEqual(layout === 'wide' ? 132 : 72);
  const fit = await fitsInRegion(page, 'now-note');
  expect(fit.ok, fit.why).toBe(true);
  const note = await docBox(page, 'now-note');
  expect(note.width, '큰 계이름 상자 폭').toBeLessThanOrEqual(layout === 'wide' ? 368.5 : 260.5);
  expect(await clipped(page)).toEqual([]);
  expect((await measureText(page)).violations).toEqual([]);
});

test('손 번호가 없는 음: 12차시에서 높은 도를 고르면 음 정보가 "C5 · 손가락은 곡에 맞게 정하기"이고 두 배치 모두 잘리지 않는다 (5.6)', async ({ page }) => {
  await seed(page, { lessonId: 'L12', perLesson: { L12: { noteIndex: 3 } } });
  await openLessonScreen(page, 'L12');
  await expect(page.getByTestId('now-note')).toHaveText('높은 도');
  await expect(page.getByTestId('now-info')).toHaveText('C5 · 손가락은 곡에 맞게 정하기');
  expect(await clipped(page), '잘림').toEqual([]);
  for (const testid of ['now-note', 'now-info', 'now-instruction']) {
    const fit = await fitsInRegion(page, testid);
    expect(fit.ok, `${testid}: ${fit.why}`).toBe(true);
  }
  expect((await measureText(page)).violations, '글자 크기').toEqual([]);
  // 손은 가까운 손가락을 지어내지 않는다: 손 번호 5개가 그대로 있고 눌림 모양만 없다(눌림 모양은 손 시험이 본다)
  await expect(page.getByTestId('hand')).toBeVisible();
});

test('고른 음이 지금 패널·악보 음 지도·건반에 같이 나타난다 (5차시 미)', async ({ page }) => {
  await seed(page, { lessonId: 'L05', perLesson: { L05: { noteIndex: 2 } } });
  await openLessonScreen(page, 'L05');
  await expect(page.getByTestId('now-note')).toHaveText('미');
  await expect(page.getByTestId('now-info')).toHaveText('E4 · 손 3');
  await expect(page.getByTestId('staff-note-2')).toHaveAttribute('data-current', 'true');
  await expect(page.getByTestId('staff-note-0')).toHaveAttribute('data-current', 'false');
  await expect(page.getByTestId('key-64')).toHaveAttribute('data-state', 'now');
  await expect(page.getByTestId('key-60')).toHaveAttribute('data-state', 'lesson'); // 이 차시에 쓰는 음
  await expect(page.getByTestId('key-61')).toHaveAttribute('data-state', 'normal');
});

test('음 정보는 손이 있는 차시만 손 번호를 말한다 (1차시는 "C4", 5차시는 "C4 · 손 1", 7차시는 "F4 · 손 1")', async ({ page }) => {
  await openLessonScreen(page, 'L01');
  await expect(page.getByTestId('now-info')).toHaveText('C4');
  await openLessonScreen(page, 'L05');
  await expect(page.getByTestId('now-info')).toHaveText('C4 · 손 1');
  await openLessonScreen(page, 'L07');
  await expect(page.getByTestId('now-info')).toHaveText('F4 · 손 1');
});

test('악보 카드 머리말은 지금 연습의 이름·박자·빠르기이고, 건반 카드 머리말은 보이는 범위다 (5.4·5.5)', async ({ page }) => {
  await openLessonScreen(page, 'L05');
  await expect(page.getByTestId('score-header')).toHaveText('한 음 불고 쉬기 · 4/4 · 빠르기 60');
  await expect(page.getByTestId('keyboard-title')).toHaveText('확대 보기 · 도(C4)~높은 도(C5)');
  expect(await regionOf(page, 'score-header')).toBe('score');
  expect(await regionOf(page, 'keyboard-header')).toBe('keyboard');
  await openLessonScreen(page, 'L10');
  await expect(page.getByTestId('score-header')).toContainText('4/4');
  await expect(page.getByTestId('staff')).toBeVisible();
});

test('건반 누르기: 마우스와 숫자키가 눌림 표시를 만들고, 떼면 지워진다', async ({ page }) => {
  await openLessonScreen(page, 'L05');
  const key = page.getByTestId('key-62');
  const box = await key.boundingBox();
  if (!box) throw new Error('key-62 상자가 없습니다');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.85);
  await page.mouse.down();
  await expect(key).toHaveAttribute('data-state', 'pressed');
  await page.mouse.up();
  await expect(key).not.toHaveAttribute('data-state', 'pressed');

  await page.keyboard.down('Digit3'); // 미
  await expect(page.getByTestId('key-64')).toHaveAttribute('data-state', 'pressed');
  await page.keyboard.up('Digit3');
  await expect(page.getByTestId('key-64')).not.toHaveAttribute('data-state', 'pressed');
});

test('범위 밖 음을 숫자키로 누르면 건반이 그 옥타브로 옮겨 가고 머리말이 바뀐다 (6.4)', async ({ page }) => {
  await openLessonScreen(page, 'L05');
  await holdShiftDigit2(page); // 높은 레(D5)
  await expect(page.getByTestId('keyboard-title')).toHaveText('확대 보기 · 도(C5)~높은 도(C6)');
  await expect(page.getByTestId('key-74')).toHaveAttribute('data-state', 'pressed');
  await releaseShiftDigit2(page);
  await expect(page.getByTestId('key-74')).not.toHaveAttribute('data-state', 'pressed');
  // 옮겨 가도 옥타브 설정은 저장되지 않는다: 새로 열면 기본 범위
  await page.reload();
  await expect(page.getByTestId('keyboard-title')).toHaveText('확대 보기 · 도(C4)~높은 도(C5)');
});

test('실제 악기 음역을 정했다면 음역 밖의 음을 누를 때 알린다 (5.5): 건반에는 빗금, 눌림은 그대로', async ({ page }) => {
  await seed(page, undefined, { instrumentLow: 60, instrumentHigh: 72 });
  await openLessonScreen(page, 'L05');
  await holdShiftDigit2(page); // D5(74)는 음역 밖
  await expect(page.getByTestId('notice')).toHaveText('실제 악기 음역 밖의 음이에요');
  await expect(page.getByTestId('key-74')).toHaveAttribute('data-state', 'pressed');
  await releaseShiftDigit2(page);
});

test('가리기 토글은 차시에 있는 것만 보인다: 1차시는 계이름만, 3·4차시는 없음, 나머지는 셋 (5.6)', async ({ page }) => {
  const expected: Record<string, number> = { L01: 1, L02: 3, L03: 0, L04: 0, L05: 3, L06: 3, L07: 3, L08: 3, L09: 3, L10: 3, L11: 3 };
  for (const [id, count] of Object.entries(expected)) {
    await openLessonScreen(page, id as LessonId);
    const names = ['toggle-names', 'toggle-fingers', 'toggle-hand'];
    const shown = await Promise.all(names.map((name) => page.getByTestId(name).count()));
    expect(shown.reduce((a, b) => a + b, 0), `${id} 토글 수`).toBe(count);
    if (id === 'L01') expect(shown, '1차시는 계이름 가리기만').toEqual([1, 0, 0]);
  }
  // 12차시(보기로 바꿔서)
  await openLessonScreen(page, 'L12');
  expect(await page.getByTestId('toggle-names').count()).toBe(1);
  expect(await page.getByTestId('toggle-fingers').count()).toBe(1);
  expect(await page.getByTestId('toggle-hand').count()).toBe(1);
});

test('토글 자리: 넓은 배치는 지금 패널 아래, 좁은 배치는 건반 카드 머리말 오른쪽 (4.3·5.6)', async ({ page }) => {
  await openLessonScreen(page, 'L05');
  const { layout } = await stageInfo(page);
  for (const id of ['toggle-names', 'toggle-fingers', 'toggle-hand']) {
    expect(await regionOf(page, id), `${id}의 영역`).toBe(layout === 'wide' ? 'now' : 'keyboard');
  }
  if (layout === 'narrow') {
    const head = await docBox(page, 'keyboard-header');
    const title = await docBox(page, 'keyboard-title');
    const first = await docBox(page, 'toggle-names');
    expect(first.x, '토글은 머리말 제목 오른쪽').toBeGreaterThan(title.x + title.width);
    expect(first.y, '토글은 머리말 안').toBeGreaterThanOrEqual(head.y - 1);
    expect(first.y + first.height, '토글은 머리말 안').toBeLessThanOrEqual(head.y + head.height + 1);
  }
});

test('가리기 토글: 계이름은 빈 상자로, 손 번호는 숫자만 비우고, 손 그림은 숨기고 이름 띠가 아래로 간다 (5.5)', async ({ page }) => {
  await openLessonScreen(page, 'L05');
  // 처음: 모두 보임(토글은 꺼짐)
  for (const id of ['toggle-names', 'toggle-fingers', 'toggle-hand']) await expect(page.getByTestId(id), `${id} 처음`).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('key-name-60')).toHaveText('도');
  await expect(page.getByTestId('name-cell-0')).toHaveText('도');
  await expect(page.getByTestId('finger-badge-1')).toHaveText('1');
  await expect(page.getByTestId('name-band')).toHaveAttribute('data-place', 'top');

  await page.getByTestId('toggle-names').click();
  await expect(page.getByTestId('toggle-names')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('key-name-60')).toHaveText(''); // 건반 이름 띠: 빈 상자
  await expect(page.getByTestId('name-cell-0')).toHaveText(''); // 악보 이름 줄: 빈 상자
  await expect(page.getByTestId('now-note'), '지금 패널의 큰 계이름은 가리지 않는다').toHaveText('도');

  await page.getByTestId('toggle-fingers').click();
  await expect(page.getByTestId('finger-badge-1')).toHaveText(''); // 번호표 원은 남고 숫자만 빈다
  await expect(page.getByTestId('hand')).toBeVisible();

  await page.getByTestId('toggle-hand').click();
  await expect(page.getByTestId('hand')).toHaveCount(0);
  await expect(page.getByTestId('name-band')).toHaveAttribute('data-place', 'bottom'); // 손이 없으면 이름 띠는 흰건반 아래
});

test('가리기 토글은 차시를 바꿔도 그대로이고 새로고침 뒤에도 남는다 (7.4)', async ({ page }) => {
  await openLessonScreen(page, 'L05');
  await page.getByTestId('toggle-names').click();
  await page.getByTestId('next-lesson').click();
  await expect(page.getByTestId('lesson-title')).toContainText('6차시');
  await expect(page.getByTestId('toggle-names')).toHaveAttribute('aria-checked', 'true');
  await page.reload();
  await expect(page.getByTestId('toggle-names')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('toggle-fingers')).toHaveAttribute('aria-checked', 'false');
});

test('지금 패널(정보 띠)은 학생용 글자·꼭 보여야 하는 요소 표시가 붙어 있다 (9.5)', async ({ page }) => {
  await openLessonScreen(page, 'L05');
  for (const id of ['now-note', 'now-info', 'now-instruction']) {
    const el = page.getByTestId(id);
    await expect(el, `${id} data-audience`).toHaveAttribute('data-audience', 'student');
    await expect(el, `${id} data-must-show`).toHaveAttribute('data-must-show');
  }
});
