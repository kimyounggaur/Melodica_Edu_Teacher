import { expect, type Page } from '@playwright/test';
import { regionBoxes, stageInfo, type Box } from '../support/inspect';
import { itemTest } from '../support/pending';
import { openLesson } from '../support/screens';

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

itemTest('B15', '1024×768·1280×800의 무대 폭·배율·배치 / 창 크기를 바꾼 뒤 영역 좌표가 다시 맞음', async ({ page }) => {
  await page.setViewportSize({ width: SIZES[1].width, height: SIZES[1].height });
  await openLesson(page, 'L05');
  // 새로고침 없이 창 크기만 바꿔 가며 네 가지 교실 화면을 차례로 확인한다
  for (const size of [SIZES[1], SIZES[3], SIZES[2], SIZES[0], SIZES[3]]) await expectStageFits(page, size);
});
