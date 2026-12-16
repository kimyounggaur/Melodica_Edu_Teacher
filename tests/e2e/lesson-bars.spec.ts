import { expect, test, type Page } from '@playwright/test';
import { content } from '../../src/content';
import { clipped, controlCount, iconOnlyButtons, measureContrast, measureText, obscuredControls, overlaps, stageInfo, type Box } from '../support/inspect';
import { settle } from '../support/drawing';
import { openLesson } from '../support/screens';

// N4-2: 수업 화면의 위 줄(5.2)과 아래 줄(5.3). 버튼 자리는 설계서 표의 숫자를 손으로 옮겨 적었다(코드에서 뽑지 않았다).
// 화면 크기 네 가지는 4개 프로젝트가 맡는다: 무대 폭 1920(1920×1080·1366×768), 1728(1280×800), 1440(1024×768).

type Row = Array<[testId: string, x: number, width: number]>;

/** 5.3: 아래 줄 버튼. 모두 y 972(영역 안 12), 높이 96. 활동 버튼 5개는 40부터 사이 12, 정지는 활동 버튼 뒤 24, 소리는 오른쪽 끝 40 안쪽, 빠르기는 소리 앞 12 */
const FOOTER: Record<number, Row> = {
  1920: [['act-look', 40, 208], ['act-hands', 260, 208], ['act-listen', 480, 208], ['act-play', 700, 208], ['act-check', 920, 208], ['stop', 1152, 150], ['tempo', 1488, 210], ['sound', 1710, 170]],
  1728: [['act-look', 40, 184], ['act-hands', 236, 184], ['act-listen', 432, 184], ['act-play', 628, 184], ['act-check', 824, 184], ['stop', 1032, 140], ['tempo', 1306, 200], ['sound', 1518, 170]],
  1440: [['act-look', 40, 168], ['act-hands', 220, 168], ['act-listen', 400, 168], ['act-play', 580, 168], ['act-check', 760, 168], ['stop', 952, 120], ['tempo', 1098, 150], ['sound', 1260, 140]],
};

/** 5.2: 위 줄 버튼. 모두 y 12, 높이 56. 목차는 왼쪽 40, 나머지는 오른쪽 끝 40 안쪽에서부터 사이 12 */
const HEADER: Record<number, Row> = {
  1920: [['contents', 40, 130], ['prev-lesson', 1122, 160], ['next-lesson', 1294, 160], ['memo', 1466, 120], ['settings', 1598, 120], ['fullscreen', 1730, 150]],
  1728: [['contents', 40, 130], ['prev-lesson', 930, 160], ['next-lesson', 1102, 160], ['memo', 1274, 120], ['settings', 1406, 120], ['fullscreen', 1538, 150]],
  1440: [['contents', 40, 120], ['prev-lesson', 802, 110], ['next-lesson', 924, 110], ['memo', 1046, 100], ['settings', 1158, 100], ['fullscreen', 1270, 130]],
};
/** 5.2: 제목 자리 x 194~1098(폭 904) / 좁은 배치 x 184~778(폭 594). 1728은 194~906 */
const TITLE_SLOT: Record<number, [number, number]> = { 1920: [194, 1098], 1728: [194, 906], 1440: [184, 778] };

/** data-testid 요소의 무대 기준 좌표 */
function docBoxes(page: Page, ids: string[]): Promise<Record<string, Box>> {
  return page.evaluate((names) => {
    const stage = document.querySelector<HTMLElement>('[data-stage]');
    if (!stage) throw new Error('[data-stage]가 없습니다');
    const s = stage.getBoundingClientRect();
    const scale = s.width / Number(stage.dataset.width); // data-scale 은 소수 셋째 자리까지만 있어 1280×800에서 0.5쯤 어긋난다
    const out: Record<string, { x: number; y: number; width: number; height: number }> = {};
    for (const id of names) {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      out[id] = { x: (r.x - s.x) / scale, y: (r.y - s.y) / scale, width: r.width / scale, height: r.height / scale };
    }
    return out;
  }, ids);
}

/**
 * 위·아래 줄에서 글자가 자기 상자를 넘치는 것. 가로는 모든 글줄, 세로는 단추와 제목 상자만 본다:
 * 글줄 안쪽 글자 상자는 글꼴 높이가 줄 높이보다 커서 scrollHeight 가 더 크게 나오지만 눈에 보이는 글자는 잘리지 않는다.
 */
function overflowing(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const selector = '[data-region="header"] button, [data-region="footer"] button, [data-testid="lesson-title"], [data-testid="lesson-title"] *';
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1 || getComputedStyle(el).visibility === 'hidden') continue;
      const name = el.getAttribute('data-testid') ?? `${el.tagName.toLowerCase()}.${el.className}`;
      if (el.scrollWidth > el.clientWidth + 1) out.push(`${name}: 가로 ${el.scrollWidth} > ${el.clientWidth}`);
      const box = el.tagName === 'BUTTON' || el.getAttribute('data-testid') === 'lesson-title';
      if (box && el.scrollHeight > el.clientHeight + 1) out.push(`${name}: 세로 ${el.scrollHeight} > ${el.clientHeight}`);
    }
    return out;
  });
}

test('위 줄·아래 줄 버튼은 5.2·5.3의 표대로 놓인다 (무대 기준 좌표·폭·높이, 오차 1)', async ({ page }) => {
  await openLesson(page, 'L05');
  const { width: stageWidth } = await stageInfo(page);
  expect([1920, 1728, 1440]).toContain(stageWidth);
  const header = HEADER[stageWidth];
  const footer = FOOTER[stageWidth];
  const boxes = await docBoxes(page, [...header, ...footer].map(([id]) => id));
  for (const [id, x, width] of header) {
    expect(boxes[id], `${id}가 있다`).toBeDefined();
    expect(boxes[id].x, `${id} x`).toBeCloseTo(x, 0);
    expect(boxes[id].width, `${id} 폭`).toBeCloseTo(width, 0);
    expect(boxes[id].y, `${id} y`).toBeCloseTo(12, 0);
    expect(boxes[id].height, `${id} 높이`).toBeCloseTo(56, 0);
  }
  for (const [id, x, width] of footer) {
    expect(boxes[id], `${id}가 있다`).toBeDefined();
    expect(boxes[id].x, `${id} x`).toBeCloseTo(x, 0);
    expect(boxes[id].width, `${id} 폭`).toBeCloseTo(width, 0);
    expect(boxes[id].y, `${id} y`).toBeCloseTo(972, 0);
    expect(boxes[id].height, `${id} 높이`).toBeCloseTo(96, 0);
  }
  // 제목은 자기 자리 안에서 왼쪽 끝에서 시작한다
  const [from, to] = TITLE_SLOT[stageWidth];
  const { 'lesson-title': title } = await docBoxes(page, ['lesson-title']);
  expect(title.x, '제목 x').toBeCloseTo(from, 0);
  expect(title.x + title.width, '제목 오른쪽 끝').toBeLessThanOrEqual(to + 1);
});

test('1440에서 정지 버튼 끝(1072)과 빠르기 버튼 시작(1098) 사이는 26이다 (5.3)', async ({ page }) => {
  await openLesson(page, 'L05');
  const { width } = await stageInfo(page);
  test.skip(width !== 1440, '좁은 배치(무대 폭 1440)에서만 해당');
  const { stop, tempo } = await docBoxes(page, ['stop', 'tempo']);
  expect(stop.x + stop.width).toBeCloseTo(1072, 0);
  expect(tempo.x - (stop.x + stop.width)).toBeCloseTo(26, 0);
});

test('위 줄에는 단원·차시 제목 두 줄이 있다: 단원 이름과 "n차시 · 제목" (5.2)', async ({ page }) => {
  await openLesson(page, 'L10');
  const title = page.getByTestId('lesson-title');
  const unit = content.units.find((u) => u.id === 'U5');
  expect(unit).toBeDefined();
  await expect(title).toContainText(unit!.title);
  await expect(title).toContainText('10차시');
});

test('12개 차시 제목이 이 화면 크기에서 잘리지 않고, 이전·다음 차시가 1차시·12차시에서만 빠진다 (5.2)', async ({ page }) => {
  await openLesson(page, 'L01');
  for (const lesson of content.lessons) {
    const title = page.getByTestId('lesson-title');
    await expect(title, `${lesson.number}차시 제목`).toContainText(new RegExp(`(^|\\D)${lesson.number}차시`));
    // 제목이 길어 못 들어가면 짧은 제목(shortTitle)으로 바뀐다: 둘 중 하나는 보인다
    const text = ((await title.textContent()) ?? '').replace(/\s+/g, ' ');
    expect(text.includes(lesson.title) || text.includes(lesson.shortTitle), `${lesson.number}차시: 제목 또는 짧은 제목`).toBe(true);
    expect(await overflowing(page), `${lesson.number}차시: 넘치는 글자`).toEqual([]);
    await expect(page.getByTestId('prev-lesson')).toHaveCount(lesson.number === 1 ? 0 : 1);
    await expect(page.getByTestId('next-lesson')).toHaveCount(lesson.number === 12 ? 0 : 1);
    if (lesson.number < 12) await page.getByTestId('next-lesson').click();
  }
  // 거꾸로도 오간다
  await page.getByTestId('prev-lesson').click();
  await expect(page.getByTestId('lesson-title')).toContainText('11차시');
});

test('위·아래 줄 점검: 글자 없는 버튼 없음, 글자 크기·대비 기준, 잘림·가려짐 없음, 조작 24개 이하 (4.4·4.6·5.7)', async ({ page }) => {
  await openLesson(page, 'L05');
  expect(await iconOnlyButtons(page), '글자 없는 버튼').toEqual([]);
  expect((await measureText(page)).violations, '글자 크기').toEqual([]);
  const contrast = await measureContrast(page);
  expect(contrast.violations, '글자 대비').toEqual([]);
  expect(await clipped(page), '잘림').toEqual([]);
  expect(await obscuredControls(page), '가려진 조작').toEqual([]);
  expect(await controlCount(page), '조작 수').toBeLessThanOrEqual(24);
  expect(await overlaps(page), '영역 겹침').toEqual([]);
  expect(await overflowing(page), '넘치는 글자').toEqual([]);
});

test('빠르기 펼침이 열린 모습도 글자 크기·대비 기준을 지키고 아래 줄을 가리지 않는다 (4.4·5.3)', async ({ page }) => {
  await openLesson(page, 'L05');
  await page.getByTestId('tempo').click();
  await expect(page.getByTestId('tempo-popover')).toBeVisible();
  await settle(page);
  expect(await iconOnlyButtons(page), '글자 없는 버튼').toEqual([]);
  expect((await measureText(page)).violations, '글자 크기').toEqual([]);
  expect((await measureContrast(page)).violations, '글자 대비').toEqual([]);
  // 펼침은 빠르기 버튼 위쪽에 열리고 무대 안에 있다
  const info = await stageInfo(page);
  const popover = await page.getByTestId('tempo-popover').boundingBox();
  const tempo = await page.getByTestId('tempo').boundingBox();
  expect(popover).not.toBeNull();
  expect(tempo).not.toBeNull();
  expect(popover!.y + popover!.height, '펼침 아래 끝이 빠르기 버튼 위').toBeLessThanOrEqual(tempo!.y + 1);
  expect(popover!.x, '펼침 왼쪽 끝이 무대 안').toBeGreaterThanOrEqual(info.rect.x - 1);
  expect(popover!.x + popover!.width, '펼침 오른쪽 끝이 무대 안').toBeLessThanOrEqual(info.rect.x + info.rect.width + 1);
  expect(popover!.y, '펼침 위쪽 끝이 무대 안').toBeGreaterThanOrEqual(info.rect.y - 1);
});

test('알림은 위 줄 제목 자리에 뜨고 4초 뒤 제목이 돌아온다 (4.9: 두 줄까지, 위 줄 80 안)', async ({ page }) => {
  // 전체화면을 막는 브라우저를 흉내 낸다 → 앱이 알림을 띄운다
  await page.addInitScript(() => {
    Object.defineProperty(Element.prototype, 'requestFullscreen', { value: () => Promise.reject(new Error('막힘')), configurable: true });
  });
  await openLesson(page, 'L05');
  const notice = page.getByTestId('notice');
  await expect(notice).toHaveText('');
  await page.getByTestId('fullscreen').click();
  await expect(notice).toContainText('전체화면을 켤 수 없어요');
  await expect(page.getByTestId('lesson-title')).toBeHidden();
  const heights = await page.evaluate(() => {
    const header = document.querySelector('[data-region="header"]')!.getBoundingClientRect();
    const notice = document.querySelector('[data-testid="notice"]')!.getBoundingClientRect();
    return { header: header.height, notice: notice.height, top: notice.top - header.top, bottom: header.bottom - notice.bottom };
  });
  expect(heights.notice, '알림 높이').toBeLessThanOrEqual(heights.header + 0.5);
  expect(heights.top, '알림이 위 줄 위쪽 안').toBeGreaterThanOrEqual(-0.5);
  expect(heights.bottom, '알림이 위 줄 아래쪽 안').toBeGreaterThanOrEqual(-0.5);
  await expect(page.getByTestId('lesson-title')).toBeVisible({ timeout: 7_000 });
  await expect(notice).toHaveText('');
});

test('소리 단추: 처음엔 "준비 중", 화면을 한 번 누르면 "켬", 누를 때마다 켬↔끔 (5.3, 6.7)', async ({ page }) => {
  await openLesson(page, 'L05');
  const sound = page.getByTestId('sound');
  await expect(sound).toHaveAttribute('data-sound-state', 'pending');
  await expect(sound).toContainText('준비 중');
  await page.getByTestId('lesson-title').click(); // 화면 아무 곳이나 한 번 → 소리 장치를 깨운다
  await expect(sound).toHaveAttribute('data-sound-state', 'on');
  await expect(sound).toContainText('켬');
  await sound.click();
  await expect(sound).toHaveAttribute('data-sound-state', 'off');
  await expect(sound).toContainText('끔');
  await sound.click();
  await expect(sound).toHaveAttribute('data-sound-state', 'on');
});

test('소리를 끄면 시범 듣기는 소리 없이 화면만 움직인다: 소리 단추는 끔, 상태는 running (6.3)', async ({ page }) => {
  await openLesson(page, 'L05');
  await page.getByTestId('sound').click(); // 켬 → 끔 (이 누름이 소리 장치를 깨우지만 소리는 꺼진 채)
  await expect(page.getByTestId('sound')).toHaveAttribute('data-sound-state', 'off');
  await page.getByTestId('act-listen').click();
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'running');
  await expect(page.getByTestId('sound')).toHaveAttribute('data-sound-state', 'off');
});

test('확인 화면: 정지·빠르기 단추는 숨고 소리 단추는 남는다. 활동 버튼은 "지금 확인 중" (5.3, C4)', async ({ page }) => {
  await openLesson(page, 'L05');
  await expect(page.getByTestId('stop')).toBeVisible();
  await expect(page.getByTestId('tempo')).toBeVisible();
  await page.getByTestId('act-check').click();
  await expect(page.getByTestId('act-check')).toHaveAttribute('data-state', 'current');
  await expect(page.getByTestId('act-check')).toContainText('지금 확인 중');
  await expect(page.getByTestId('stop')).toHaveCount(0);
  await expect(page.getByTestId('tempo')).toHaveCount(0);
  await expect(page.getByTestId('sound')).toBeVisible();
  await page.getByTestId('act-look').click();
  await expect(page.getByTestId('stop')).toBeVisible();
  await expect(page.getByTestId('tempo')).toBeVisible();
});

test('"문제 n개": 차시마다 7.3의 표대로 (L01 2 · L05 6 · L12 12)', async ({ page }) => {
  for (const [id, count] of [['L01', 2], ['L05', 6], ['L12', 12]] as const) {
    await openLesson(page, id);
    // 12차시는 확인으로 열려 "지금 확인 중"이다. 다른 활동으로 갔다 와서 숫자를 본다
    await page.getByTestId('act-look').click();
    await expect(page.getByTestId('act-check'), id).toContainText(`문제 ${count}개`);
  }
});

test('빠르기 단추는 지금 빠르기와 반복·예비박을 보여 준다: 기본 "빠르기 60" · "반복 끔 · 예비박 켬" (5.3)', async ({ page }) => {
  await openLesson(page, 'L05');
  await expect(page.getByTestId('tempo')).toContainText('빠르기 60');
  await expect(page.getByTestId('tempo')).toContainText('반복 끔 · 예비박 켬');
});
