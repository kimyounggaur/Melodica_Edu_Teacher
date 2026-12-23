import { expect, test, type Page } from '@playwright/test';
import { intersects, type Box } from '../support/inspect';
import { openLesson } from '../support/screens';

// 6차시 3D 건반. 불러오는 동안은 2D 건반이 보이므로, 여기서는 반드시 3D 가 다 뜬 뒤(data-status=ready)를 시험한다.
// 시험용 컴퓨터는 그래픽 장치 없이 그려서 한 장에 0.3초쯤 걸린다: 움직임을 기다리는 곳은 넉넉히 잡는다.

const WHITES = [60, 62, 64, 65, 67, 69, 71, 72];
const ALL_KEYS = Array.from({ length: 13 }, (_, i) => 60 + i);
/** 3D 를 그리는 데만 쓰는 파일들 */
const THREE_FILES = /\/assets\/(three|scene3d|melodica3d|GLTFLoader|SkeletonUtils|meshopt|right-hand|env-|skin-tile)/;

const stage3D = (page: Page) => page.getByTestId('hand3d');
const ready = (page: Page) => expect(stage3D(page)).toHaveAttribute('data-status', 'ready', { timeout: 20000 });

async function open3D(page: Page) {
  await openLesson(page, 'L06');
  await ready(page);
  await expect(page.getByTestId('finger-badge-1')).toBeVisible();
}

const boxOf = async (page: Page, testid: string): Promise<Box> => {
  const box = await page.getByTestId(testid).boundingBox();
  if (!box) throw new Error(`${testid} 가 화면에 없습니다`);
  return box;
};

/** 화면의 한 점 둘레(5×5)의 평균 색 */
async function colorAt(page: Page, x: number, y: number): Promise<{ r: number; g: number; b: number }> {
  const png = await page.screenshot({ clip: { x: Math.round(x) - 2, y: Math.round(y) - 2, width: 5, height: 5 } });
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const g = canvas.getContext('2d')!;
    g.drawImage(image, 0, 0);
    const pixels = g.getImageData(0, 0, canvas.width, canvas.height).data;
    const sum = [0, 0, 0];
    for (let i = 0; i < pixels.length; i += 4) for (let k = 0; k < 3; k++) sum[k]! += pixels[i + k]!;
    const [r, gg, b] = sum.map((v) => Math.round(v / (pixels.length / 4)));
    return { r: r!, g: gg!, b: b! };
  }, png.toString('base64'));
}

/** 건반 버튼 안에서 앞 끝에 가까운 점(손과 이름표가 없는 라·시·높은 도에서 색을 잰다) */
const frontOf = (box: Box) => ({ x: box.x + box.width / 2, y: box.y + box.height * 0.85 });
/** 왼쪽 끝 덮개의 가운데: 3D 가 그려져 있으면 청록이다. 옥타브를 바꿔도 있는 '맨 왼쪽 건반'에서 잰다 */
async function capColor(page: Page) {
  const key = (await page.locator('[data-key]').first().boundingBox())!;
  return colorAt(page, key.x - key.width * 0.35, key.y + key.height * 0.5);
}
const isTeal = (c: { r: number; g: number; b: number }) => c.r < 90 && c.g > 100 && c.b > 90;

test('3D 가 뜬 뒤에도 건반은 2D 와 같은 이름·역할을 가진다', async ({ page }) => {
  await open3D(page);
  await expect(page.getByTestId('keyboard')).toHaveCount(1);
  await expect(page.getByTestId('keyboard').getByRole('button')).toHaveCount(13);
  await expect(page.getByTestId('key-60')).toHaveAttribute('aria-label', '도 C4 건반');
  await expect(page.getByTestId('key-60')).toHaveAttribute('data-state', 'now');
});

test('옆모습 칸은 건반·이름표·번호표를 가리지 않고, 이름표와 번호표도 서로 겹치지 않는다 (손가락 다섯 개를 하나씩)', async ({ page }) => {
  test.setTimeout(60_000);
  await open3D(page);
  await expect(page.getByTestId('hand3d-side')).toHaveText('옆에서 본 손');
  const whole = await boxOf(page, 'hand3d');
  const side = await boxOf(page, 'hand3d-side');
  const inside = (box: Box) =>
    box.x >= whole.x - 0.5 && box.y >= whole.y - 0.5 && box.x + box.width <= whole.x + whole.width + 0.5 && box.y + box.height <= whole.y + whole.height + 0.5;
  expect(inside(side), '옆모습 칸은 3D 칸 안에 있다').toBe(true);
  const fixed = [...ALL_KEYS.map((midi) => `key-${midi}`), ...WHITES.map((midi) => `hand3d-name-${midi}`)];
  for (const id of fixed) {
    const box = await boxOf(page, id);
    expect(inside(box), `${id} 가 3D 칸 안에 다 보인다`).toBe(true);
    expect(intersects(box, side, 0), `${id} 와 옆모습 칸`).toBe(false);
  }
  const names = await Promise.all(WHITES.map((midi) => boxOf(page, `hand3d-name-${midi}`)));
  names.slice(1).forEach((name, i) => expect(name.x, `이름표 ${i + 1}·${i + 2}`).toBeGreaterThanOrEqual(names[i]!.x + names[i]!.width));
  for (const midi of [60, 62, 64, 65, 67]) {
    await page.getByTestId(`note-chip-${midi}`).click();
    await page.waitForTimeout(700); // 손가락이 다 내려갈 때까지
    for (const finger of [1, 2, 3, 4, 5]) {
      const badge = await boxOf(page, `finger-badge-${finger}`);
      expect(intersects(badge, side, 0), `${midi} 를 누를 때 번호 ${finger} 와 옆모습 칸`).toBe(false);
      expect(names.some((name) => intersects(badge, name, 0)), `${midi} 를 누를 때 번호 ${finger} 와 이름표`).toBe(false);
    }
  }
});

test('이름표는 자기 건반 가운데에 있고 글자가 잘리지 않는다', async ({ page }) => {
  await open3D(page);
  for (const midi of WHITES) {
    const key = await boxOf(page, `key-${midi}`);
    const name = await boxOf(page, `hand3d-name-${midi}`);
    expect(Math.abs(name.x + name.width / 2 - (key.x + key.width / 2)), `${midi} 이름표의 가운데`).toBeLessThan(1);
    expect(name.y, `${midi} 이름표의 위`).toBeGreaterThan(key.y);
    const spill = await page.getByTestId(`hand3d-name-${midi}`).evaluate((el) => {
      const text = el.firstElementChild!.getBoundingClientRect();
      const pill = el.getBoundingClientRect();
      return Math.max(pill.left - text.left, text.right - pill.right);
    });
    expect(spill, `${midi} 이름표 밖으로 나간 글자`).toBeLessThan(0);
  }
});

test('건반 열세 개를 뒤쪽·가운데·앞쪽 어디서나 누를 수 있다', async ({ page }) => {
  await open3D(page);
  const wrong = await page.evaluate((midis) => {
    const out: string[] = [];
    for (const midi of midis) {
      const r = document.querySelector(`[data-testid="key-${midi}"]`)!.getBoundingClientRect();
      for (const part of [0.12, 0.5, 0.9]) {
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * part)?.closest<HTMLElement>('[data-key]');
        if (hit?.dataset.midi !== String(midi)) out.push(`${midi}@${part} → ${hit?.dataset.midi ?? '없음'}`);
      }
    }
    return out;
  }, ALL_KEYS);
  expect(wrong).toEqual([]);
});

test('건반 버튼은 그려진 건반 위에 있다: 시를 누르면 바로 그 자리의 건반만 노래진다', async ({ page }) => {
  test.setTimeout(60_000);
  await open3D(page);
  const spots = await Promise.all([69, 71, 72].map(async (midi) => frontOf(await boxOf(page, `key-${midi}`))));
  const [la, si, high] = spots as [Box, Box, Box];
  const before = await colorAt(page, si.x, si.y);
  expect(before.b, '누르기 전의 시').toBeGreaterThan(190);
  await page.mouse.move(si.x, si.y);
  await page.mouse.down();
  await expect(page.getByTestId('key-71')).toHaveAttribute('data-state', 'pressed');
  await expect.poll(async () => (await colorAt(page, si.x, si.y)).b, { message: '눌린 시', timeout: 10_000 }).toBeLessThan(160);
  expect((await colorAt(page, la.x, la.y)).b, '옆 건반 라').toBeGreaterThan(190);
  expect((await colorAt(page, high.x, high.y)).b, '옆 건반 높은 도').toBeGreaterThan(190);
  await page.mouse.up();
  await expect(page.getByTestId('key-71')).not.toHaveAttribute('data-state', 'pressed');
});

test('전에 옆모습 칸에 가렸던 라♯과 높은 도도 눌린다', async ({ page }) => {
  await open3D(page);
  for (const midi of [70, 72]) {
    const key = page.getByTestId(`key-${midi}`);
    await key.hover();
    await page.mouse.down();
    await expect(key).toHaveAttribute('data-state', 'pressed');
    await page.mouse.up();
    await expect(key).not.toHaveAttribute('data-state', 'pressed');
  }
});

test('처음 열면 엄지가 고른 음(도)을 누르고 있고, 다른 음을 고르면 떼고, 다시 고르면 또 누른다', async ({ page }) => {
  await open3D(page);
  // 엄지가 내려가면 번호표는 건반 안쪽으로 올라간다. 건반 앞 끝에서 번호표까지의 거리를 건반 한 칸 폭으로 재면 뗐을 때 0.88, 눌렀을 때 0.99 다
  const thumb = async () => {
    const key = await boxOf(page, 'key-60');
    const badge = await boxOf(page, 'finger-badge-1');
    return (key.y + key.height - (badge.y + badge.height / 2)) / key.width;
  };
  await expect.poll(thumb, { message: '처음', timeout: 6_000 }).toBeGreaterThan(0.97);
  await page.getByTestId('note-chip-64').click();
  await expect.poll(thumb, { message: '미를 고른 뒤', timeout: 6_000 }).toBeLessThan(0.9);
  await page.getByTestId('note-chip-60').click();
  await expect.poll(thumb, { message: '도를 다시 고른 뒤', timeout: 6_000 }).toBeGreaterThan(0.97);
});

test('지금 음의 손가락 번호표만 강조한다', async ({ page }) => {
  await open3D(page);
  await expect(page.getByTestId('finger-badge-1')).toHaveAttribute('data-active', 'true');
  await expect(page.locator('[data-testid^="finger-badge-"][data-active="true"]')).toHaveCount(1);
});

test('손 그림을 숨겼다 보이고 옥타브를 바꿨다 되돌려도 3D 가 그대로 나온다', async ({ page }) => {
  test.setTimeout(60_000);
  await open3D(page);
  const same = async (what: string, caption: string, badge: boolean) => {
    await expect(stage3D(page), what).toHaveAttribute('data-status', 'ready');
    await expect(page.getByTestId('hand3d-side'), what).toHaveText(caption);
    await expect(page.getByTestId('finger-badge-1'), what).toBeVisible({ visible: badge });
    await expect.poll(async () => isTeal(await capColor(page)), { message: `${what}: 멜로디카가 그려져 있다`, timeout: 10_000 }).toBe(true);
  };
  await same('처음', '옆에서 본 손', true);
  await page.getByTestId('toggle-hand').click();
  await same('손 숨김', '옆에서 본 건반', false);
  await page.getByTestId('toggle-hand').click();
  await same('손 다시', '옆에서 본 손', true);
  await page.getByTestId('octave').click();
  await page.getByTestId('octave-high').click();
  await expect(page.getByTestId('key-72')).toHaveAttribute('aria-label', '도 C5 건반');
  await same('옥타브 높게', '옆에서 본 건반', false);
  await page.getByTestId('octave').click();
  await page.getByTestId('octave-base').click();
  await expect(page.getByTestId('key-60')).toHaveAttribute('aria-label', '도 C4 건반');
  await same('옥타브 기본', '옆에서 본 손', true);
});

test('그래픽 장치가 끊기면 2D 건반을 보여 주고, 돌아오면 누르지 않아도 3D 를 다시 그린다', async ({ page }) => {
  await open3D(page);
  await page.getByTestId('hand3d-canvas').evaluate((canvas: HTMLCanvasElement) => {
    const lose = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    (window as unknown as { restore3D: () => void }).restore3D = () => lose.restoreContext();
    lose.loseContext();
  });
  await expect(stage3D(page)).toHaveAttribute('data-status', 'loading');
  await expect(page.locator('svg[data-testid="keyboard"]')).toBeVisible();
  await expect(page.getByTestId('keyboard')).toHaveCount(1);
  await page.evaluate(() => (window as unknown as { restore3D: () => void }).restore3D());
  await ready(page);
  await expect(page.getByTestId('finger-badge-1')).toBeVisible();
  await expect.poll(async () => isTeal(await capColor(page)), { timeout: 10_000 }).toBe(true);
});

test('무대 폭은 그대로인데 화면만 4K 로 커지면 3D 그림도 그만큼 촘촘해진다', async ({ page }) => {
  await open3D(page);
  await page.setViewportSize({ width: 3840, height: 2160 });
  // 넓은 배치의 3D 칸은 1400, 두 배로 보이면 2800 이다. 느려지지 않게 1.5배(2100)까지만 그린다
  await expect.poll(() => page.getByTestId('hand3d-canvas').evaluate((c: HTMLCanvasElement) => c.width), { timeout: 10_000 }).toBe(2100);
});

test('3D 를 쓰지 않는 화면은 3D 엔진과 손 모형을 받지 않는다', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => {
    if (THREE_FILES.test(request.url())) asked.push(new URL(request.url()).pathname);
  });
  await page.goto('/');
  await expect(page.getByTestId('start-pick')).toBeVisible();
  await openLesson(page, 'L05');
  await expect(page.getByTestId('keyboard')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(asked).toEqual([]);
  await open3D(page);
  expect(asked.some((path) => path.includes('three')) && asked.some((path) => path.includes('right-hand')), '6차시는 받는다').toBe(true);
});
