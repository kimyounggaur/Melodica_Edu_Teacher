import { expect, test, type Page } from '@playwright/test';
import { overlaps, regionBoxes, stageInfo, type Box } from '../support/inspect';
import { itemTest } from '../support/pending';
import { waitForStage } from '../support/screens';
import { clientToStage } from '../../src/stage/pointer';
import { lessonRegions } from '../../src/stage/regions';

// 인수 테스트(설계서 N0-3): B15. 완성한 PR(N1-2)이 tests/pending.json에서 번호를 지운다.
// 무대 폭·배율·배치는 설계서 4.1·11.2의 표, 영역 좌표는 4.2·4.3의 표다.

type Size = { width: number; height: number; stageWidth: number; layout: 'wide' | 'narrow'; scale: number };
const SIZES: Size[] = [
  { width: 1920, height: 1080, stageWidth: 1920, layout: 'wide', scale: 1.0 },
  { width: 1366, height: 768, stageWidth: 1920, layout: 'wide', scale: 0.711 },
  { width: 1280, height: 800, stageWidth: 1728, layout: 'wide', scale: 0.741 },
  { width: 1024, height: 768, stageWidth: 1440, layout: 'narrow', scale: 0.711 },
];

/** 수업 화면의 영역 좌표 (무대 기준) */
function expectedRegions(size: Size): Record<string, Box> {
  const W = size.stageWidth;
  if (size.layout === 'wide') {
    return {
      header: { x: 0, y: 0, width: W, height: 80 },
      score: { x: 40, y: 100, width: W - 520, height: 240 },
      keyboard: { x: 40, y: 360, width: W - 520, height: 580 },
      now: { x: W - 456, y: 100, width: 416, height: 840 },
      footer: { x: 0, y: 960, width: W, height: 120 },
    };
  }
  return {
    header: { x: 0, y: 0, width: 1440, height: 80 },
    score: { x: 40, y: 96, width: 1360, height: 200 },
    keyboard: { x: 40, y: 312, width: 1360, height: 500 },
    info: { x: 40, y: 828, width: 1360, height: 116 },
    footer: { x: 0, y: 960, width: 1440, height: 120 },
  };
}

/** 창 크기를 바꾼 뒤 잠시 기다려 무대가 다시 맞춰지면, 폭·배치·배율과 영역 좌표가 표와 같아야 한다 */
async function expectStageFits(page: Page, size: Size) {
  await page.setViewportSize({ width: size.width, height: size.height });
  const label = `${size.width}×${size.height}`;

  await expect.poll(async () => {
    const info = await stageInfo(page);
    return `${info.width} ${info.layout} ${info.scale.toFixed(3)}`;
  }, { message: `${label}의 무대 폭·배치·배율` }).toBe(`${size.stageWidth} ${size.layout} ${size.scale.toFixed(3)}`);

  const expected = expectedRegions(size);
  await expect.poll(async () => {
    const actual = await regionBoxes(page);
    const names = Object.keys(expected);
    // 영역이 빠졌거나 필요 없는 영역(예: 좁은 배치의 now)이 남아 있으면 큰 값으로 알린다
    if (names.some((n) => !actual[n]) || (size.layout === 'narrow' && actual.now) || (size.layout === 'wide' && actual.info)) return 9999;
    return Math.max(...names.flatMap((n) => (['x', 'y', 'width', 'height'] as const).map((k) => Math.abs(actual[n][k] - expected[n][k]))));
  }, { message: `${label}의 영역 좌표가 4.2·4.3의 표와 어긋난 최대치(무대 px)` }).toBeLessThan(1.5);
}

/**
 * 수업 화면을 연다. 차시를 고르는 `?lesson=L05`만 쓰고, 차시 제목(`lesson-title`)은 기다리지 않는다:
 * 이 항목은 무대와 영역 자리만 보며, 제목은 수업 화면이 생기는 N4-2의 일이다.
 * (N0-3에서는 openLesson 으로 제목까지 기다렸다. 기대 값은 그대로이고 여는 방식만 줄였다.)
 */
async function openLessonStage(page: Page) {
  await page.goto('/?lesson=L05');
  await waitForStage(page);
}

itemTest('B15', '1024×768·1280×800의 무대 폭·배율·배치 / 창 크기를 바꾼 뒤 영역 좌표가 다시 맞음', async ({ page }) => {
  await page.setViewportSize({ width: SIZES[1].width, height: SIZES[1].height });
  await openLessonStage(page);
  // 새로고침 없이 창 크기만 바꿔 가며 네 가지 교실 화면을 차례로 확인한다
  for (const size of [SIZES[1], SIZES[3], SIZES[2], SIZES[0], SIZES[3]]) await expectStageFits(page, size);
});

// ---- 아래는 N1-2가 더한 확인 (B15 밖) ----

test('빈 수업 틀: 이 화면 크기에서 영역끼리 겹치지 않는다 (N1-2, 4가지 화면 크기는 4개 프로젝트가 맡는다)', async ({ page }) => {
  await openLessonStage(page);
  expect(await overlaps(page)).toEqual([]);
  // 영역이 모두 있고 무대 밖으로 나가지 않는다
  const { width } = await stageInfo(page);
  const boxes = await regionBoxes(page);
  expect(Object.keys(boxes).length).toBeGreaterThanOrEqual(5);
  for (const [name, b] of Object.entries(boxes)) {
    expect(b.x, name).toBeGreaterThanOrEqual(-0.5);
    expect(b.y, name).toBeGreaterThanOrEqual(-0.5);
    expect(b.x + b.width, name).toBeLessThanOrEqual(width + 0.5);
    expect(b.y + b.height, name).toBeLessThanOrEqual(1080 + 0.5);
  }
});

test('마우스 좌표 변환: 영역 한가운데를 누른 자리가 무대 좌표의 한가운데로 돌아온다 (4.1, 원 설계서 11.3)', async ({ page }) => {
  await openLessonStage(page);
  const info = await stageInfo(page);
  const expected = lessonRegions(info.width, info.layout);
  const found = await page.evaluate(() => {
    return [...document.querySelectorAll('[data-region]')].map((el) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      // 그 자리를 실제로 누르면 어느 영역이 받는가
      const hit = document.elementFromPoint(cx, cy)?.closest('[data-region]')?.getAttribute('data-region') ?? null;
      return { name: el.getAttribute('data-region') ?? '', cx, cy, hit };
    });
  });
  expect(found.length).toBeGreaterThanOrEqual(5);
  for (const f of found) {
    const rect = expected[f.name as keyof typeof expected];
    expect(rect, `${f.name}가 이 배치의 표에 있다`).toBeDefined();
    const stageRect = { left: info.rect.x, top: info.rect.y, width: info.rect.width, height: info.rect.height };
    const stagePoint = clientToStage({ x: f.cx, y: f.cy }, stageRect, info.width);
    expect(stagePoint.x, `${f.name} x`).toBeCloseTo(rect!.x + rect!.width / 2, 0);
    expect(stagePoint.y, `${f.name} y`).toBeCloseTo(rect!.y + rect!.height / 2, 0);
    expect(f.hit, `${f.name}의 한가운데를 누르면 그 영역이 받는다`).toBe(f.name);
  }
});

test('같은 곳을 누르면 창 크기를 바꾼 뒤에도 같은 영역이 받는다 (4.1: 크기가 달라져도 같은 건반 = 같은 음)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== '1920x1080', '창 크기를 스스로 바꾸는 확인이라 한 프로젝트에서만');
  await openLessonStage(page);
  // 무대 좌표 (200, 500)은 어느 배치에서도 건반 카드 안이다 (넓은 배치 360~940, 좁은 배치 312~812)
  for (const size of [SIZES[1], SIZES[3], SIZES[2], SIZES[0]]) {
    await expectStageFits(page, size);
    const info = await stageInfo(page);
    const hit = await page.evaluate(({ rect, width }) => {
      const x = rect.x + (200 * rect.width) / width;
      const y = rect.y + (500 * rect.height) / 1080;
      return document.elementFromPoint(x, y)?.closest('[data-region]')?.getAttribute('data-region') ?? null;
    }, { rect: info.rect, width: info.width });
    expect(hit, `${size.width}×${size.height}에서 무대 (200, 500)`).toBe('keyboard');
  }
});

test.describe('화면이 작아요 (5.12)', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== '1920x1080', '창 크기를 스스로 정하는 확인이라 한 프로젝트에서만');
  });

  test('휴대폰 세로 화면(390×844)은 무대 대신 안내 페이지를 보여 준다', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const tooSmall = page.getByTestId('too-small');
    await expect(tooSmall).toBeVisible();
    await expect(page.locator('[data-stage]')).toHaveCount(0);
    await expect(tooSmall).toContainText('이 화면은 수업용으로 작아요. 창을 키우거나 전체화면을 써 주세요.');
    const button = tooSmall.getByRole('button', { name: '전체화면' });
    await expect(button).toBeVisible();

    // 안내의 모든 글자가 24px 이상이고, 옆으로 넘치지 않는다
    const sizes = await tooSmall.evaluate((root) => {
      const out: { text: string; px: number }[] = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent?.trim();
        if (text && n.parentElement) out.push({ text, px: parseFloat(getComputedStyle(n.parentElement).fontSize) });
      }
      return out;
    });
    expect(sizes.length).toBeGreaterThanOrEqual(3);
    for (const s of sizes) expect(s.px, s.text).toBeGreaterThanOrEqual(24);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);

    // 전체화면 요청이 거절돼도 화면이 깨지지 않는다
    await button.click();
    await page.evaluate(() => document.fullscreenElement && document.exitFullscreen().catch(() => undefined));
    await expect(tooSmall).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('창을 키우면 무대로 돌아오고, 다시 줄이면 안내로 간다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByTestId('too-small')).toBeVisible();

    await page.setViewportSize({ width: 1366, height: 768 });
    await waitForStage(page);
    await expect(page.getByTestId('too-small')).toHaveCount(0);

    await page.setViewportSize({ width: 640, height: 480 }); // 배율 0.444 < 0.46
    await expect(page.getByTestId('too-small')).toBeVisible();
    await expect(page.locator('[data-stage]')).toHaveCount(0);

    await page.setViewportSize({ width: 800, height: 600 }); // 배율 0.556 ≥ 0.46
    await waitForStage(page);
    await expect(page.getByTestId('too-small')).toHaveCount(0);
  });
});
