import { expect, test, type Page } from '@playwright/test';
import { keyAt, keyLayout } from '../../src/draw/keyboard/keyGeometry';
import { rangeKeys } from '../../src/music/domain';
import { keyboardDrawingBox, keyboardDrawingScale } from '../../src/stage/regions';
import { stageInfo } from '../support/inspect';
import { waitForStage } from '../support/screens';

// 건반 그림 시험 (설계서 N3-1, 5.5, 4.4). 부품 모음의 '건반' 구역에서, 네 가지 화면 크기 모두에서 돈다.
// 건반 그림은 입력 명령만 부른다. 구역이 진짜 입력 명령(createCommands)에 꽂아 눌림 표시·소리 시작·끝을 아래 기록으로 보인다.
// 길이는 건반 그림 단위(viewBox '20 102 1320 520')로 잰다: 화면 좌표를 그림 좌표로 바꾸는 행렬이 그림의 실제 배율까지 담고 있다.

const LOW = 60;
const HIGH = 72;
const MIDIS = rangeKeys(LOW, HIGH);
const layout = keyLayout(LOW, HIGH);
const NOW_MIDI = 64; // 구역이 '지금 음'으로 둔 미
const LESSON_MIDIS = [60, 62, 64, 65, 67];

async function openKeyboard(page: Page, contrast: 'normal' | 'high' = 'normal') {
  await page.goto(`/?gallery=1&section=keyboard${contrast === 'high' ? '&contrast=high' : ''}`);
  await waitForStage(page);
  await expect(page.getByTestId('keyboard')).toBeVisible();
  await settle(page);
}

/** 글꼴과 건반이 내려가는 전환이 끝난 뒤에 돌려준다 */
async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
}

type Box = { x: number; y: number; width: number; height: number };

/** 요소 상자를 건반 그림 단위로 (눌려 내려간 만큼도 그대로 들어 있다) */
const drawingBoxes = (page: Page, selector: string) =>
  page.evaluate((css) => {
    const svg = document.querySelector<SVGSVGElement>('[data-testid="keyboard"]');
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) throw new Error('건반 그림이 없습니다');
    const inverse = ctm.inverse();
    return [...svg.querySelectorAll<SVGGraphicsElement>(css)].map((el) => {
      const r = el.getBoundingClientRect();
      const a = new DOMPoint(r.left, r.top).matrixTransform(inverse);
      const b = new DOMPoint(r.right, r.bottom).matrixTransform(inverse);
      return {
        midi: Number(el.closest<SVGElement>('[data-midi]')?.dataset.midi ?? el.dataset.midi ?? -1),
        text: el.textContent ?? '',
        x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y,
      };
    });
  }, selector);

const near = (actual: number, expected: number, tolerance: number, what: string) =>
  expect(Math.abs(actual - expected), `${what}: ${actual} (기대 ${expected} ± ${tolerance})`).toBeLessThanOrEqual(tolerance);

const logItems = (page: Page) => page.getByTestId('keyboard-log-item');
/** 화면 위의 한 점(건반 그림 단위)을 화면 좌표로 */
const screenPoint = (page: Page, x: number, y: number) =>
  page.evaluate(([px, py]) => {
    const ctm = document.querySelector<SVGSVGElement>('[data-testid="keyboard"]')?.getScreenCTM();
    if (!ctm) throw new Error('건반 그림이 없습니다');
    const p = new DOMPoint(px, py).matrixTransform(ctm);
    return { x: p.x, y: p.y };
  }, [x, y]);

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    // 앱 아이콘(favicon)은 N8-1(PWA)에서 넣는다
    if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errors.push(`console.error: ${m.text()} (${m.location().url})`);
  });
});
test.afterEach(() => {
  expect(errors, '건반을 쓰는 동안 오류가 없다').toEqual([]);
});

test('건반 카드의 그림 상자와 그림 배율이 설계서 4.2와 같다', async ({ page }) => {
  await openKeyboard(page);
  const stage = await stageInfo(page);
  const box = keyboardDrawingBox(stage.width, stage.layout);
  const k = stage.rect.width / stage.width;
  const card = await page.getByTestId('keyboard-card').boundingBox();
  if (!card) throw new Error('건반 카드가 없습니다');
  near(card.width / k, box.width, 0.6, '카드 폭(무대 px)');
  near(card.height / k, box.height, 0.6, '카드 높이(무대 px)');
  // 그림의 실제 배율: 화면 변환 행렬의 확대 배율 ÷ 무대 배율
  const rendered = await page.evaluate(() => {
    const m = document.querySelector<SVGSVGElement>('[data-testid="keyboard"]')?.getScreenCTM();
    if (!m) throw new Error('건반 그림이 없습니다');
    return Math.hypot(m.a, m.b);
  });
  near(rendered / k, keyboardDrawingScale(stage.width, stage.layout), 0.002, '그림 배율');
  expect(await page.getByTestId('keyboard').getAttribute('viewBox')).toBe('20 102 1320 520');
});

test('건반 열세 개: 이름·MIDI·위치가 rangeKeys 한 곳에서 나온다', async ({ page }) => {
  await openKeyboard(page);
  const keys = await drawingBoxes(page, '[data-key] .key-hit');
  // 그리는 순서는 흰건반 다음 검은건반(검은건반이 위에 올라와야 먼저 눌린다). 음만 모으면 낮은 음부터 열세 개다.
  expect(keys.map((key) => key.midi).sort((a, b) => a - b), '낮은 음부터 열세 개').toEqual(MIDIS);
  expect(keys.map((key) => key.midi).slice(-5), '검은건반 다섯 개가 흰건반 뒤에 그려진다').toEqual(layout.blacks.map((s) => s.midi));
  expect(layout.whites.length + layout.blacks.length).toBe(13);
  for (const key of keys) {
    const shape = layout.shapes.find((s) => s.midi === key.midi)!;
    const where = `MIDI ${key.midi}`;
    near(key.x, shape.x, 0.6, `${where} 왼쪽`);
    near(key.y, shape.y, 0.6, `${where} 위쪽`);
    near(key.width, shape.width, 0.6, `${where} 폭`);
    near(key.height, shape.height, 0.6, `${where} 높이`);
  }
  // 이름표(aria-label)에도 같은 계이름·음 이름이 들어 있다
  expect(await page.getByTestId('key-60').getAttribute('aria-label')).toBe('도 C4 건반');
  expect(await page.getByTestId('key-72').getAttribute('aria-label')).toBe('높은 도 C5 건반');
  expect(await page.getByTestId('key-61').getAttribute('aria-label')).toBe('도♯ C♯4 건반');
});

test('어느 건반이 눌리는지는 그림이 정한다: 검은건반이 먼저, 건반 밖은 아무 건반도 아니다', async ({ page }) => {
  await openKeyboard(page);
  const points: Array<[number, number]> = [];
  for (let x = 40.3; x < 1330; x += 17.3) for (let y = 126.4; y < 450; y += 13.7) points.push([x, y]);
  // 화면 위에서 그 점을 맨 위에서 받는 건반(없으면 null)
  const dom = await page.evaluate((samples) => {
    const svg = document.querySelector<SVGSVGElement>('[data-testid="keyboard"]');
    const ctm = svg?.getScreenCTM();
    if (!ctm) throw new Error('건반 그림이 없습니다');
    return samples.map(([x, y]) => {
      const p = new DOMPoint(x, y).matrixTransform(ctm);
      const hit = document.elementFromPoint(p.x, p.y)?.closest<SVGElement>('[data-key]');
      return hit ? Number(hit.dataset.midi) : null;
    });
  }, points);
  let compared = 0;
  const counts = new Map<number | null, number>();
  points.forEach(([x, y], i) => {
    const expected = keyAt(layout, x, y);
    // 건반 가장자리(1.2 이내)는 화면 좌표의 반올림 때문에 두 쪽 모두 맞을 수 있어 비교하지 않는다
    const steady = [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].every(([dx, dy]) => keyAt(layout, x + dx, y + dy) === expected);
    if (!steady) return;
    compared++;
    counts.set(expected, (counts.get(expected) ?? 0) + 1);
    if (dom[i] !== expected) throw new Error(`(${x.toFixed(1)}, ${y.toFixed(1)})에서 건반 ${dom[i]} 을 받았는데 계산은 ${expected} 입니다`);
  });
  expect(compared, '비교한 점 수').toBeGreaterThan(900);
  for (const midi of MIDIS) expect(counts.get(midi) ?? 0, `MIDI ${midi}를 받는 점`).toBeGreaterThan(5);
  expect(counts.get(null) ?? 0, '건반 밖의 점').toBeGreaterThan(50);
});

test('건반을 하나씩 눌러 보면 누르는 동안 그 음의 눌림·소리, 떼면 끝이다', async ({ page }) => {
  await openKeyboard(page);
  for (const midi of MIDIS) {
    // 흰건반은 검은건반이 덮지 않는 아래쪽, 검은건반은 가운데를 누른다
    const shape = layout.shapes.find((s) => s.midi === midi)!;
    const at = await screenPoint(page, shape.center, shape.black ? shape.y + shape.height / 2 : shape.y + shape.height - 40);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await expect(logItems(page).nth(-2), `MIDI ${midi} 누름`).toHaveText(`눌림 표시 ${midi}`);
    await expect(logItems(page).last()).toHaveText(`소리 시작 ${midi}`);
    await expect(page.getByTestId(`key-${midi}`)).toHaveAttribute('data-state', 'pressed');
    await expect(page.locator('[data-key][data-state="pressed"]'), '눌린 건반은 하나뿐').toHaveCount(1);
    await page.mouse.up();
    await expect(logItems(page).nth(-2), `MIDI ${midi} 뗌`).toHaveText('소리 끝');
    await expect(logItems(page).last()).toHaveText('눌림 표시 지움');
    await expect(page.locator('[data-key][data-state="pressed"]')).toHaveCount(0);
  }
});

test('검은건반 위를 누르면 검은건반만 반응하고 아래 흰건반은 반응하지 않는다', async ({ page }) => {
  await openKeyboard(page);
  await page.getByTestId('key-61').click(); // 도♯: 도와 레 사이
  await expect(logItems(page)).toHaveText(['눌림 표시 61', '소리 시작 61', '소리 끝', '눌림 표시 지움']);
  // 흰건반의 이름 띠·괄호·숫자키 안내가 위에 얹혀 있어도 누름을 가로채지 않는다
  await page.getByTestId('key-72').click();
  await expect(logItems(page).nth(-4)).toHaveText('눌림 표시 72');
});

test('마우스가 건반 밖으로 나가면 뗀 것이고, 누른 채 옆 건반으로 미끄러져도 새 소리는 나지 않는다', async ({ page }) => {
  await openKeyboard(page);
  const from = await screenPoint(page, layout.shapes.find((s) => s.midi === 60)!.center, 380);
  const next = await screenPoint(page, layout.shapes.find((s) => s.midi === 62)!.center, 380);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await expect(logItems(page).last()).toHaveText('소리 시작 60');
  await page.mouse.move(next.x, next.y, { steps: 6 }); // 누른 채 옆 건반 위로
  await expect(logItems(page)).toHaveText(['눌림 표시 60', '소리 시작 60', '소리 끝', '눌림 표시 지움']);
  await expect(page.locator('[data-key][data-state="pressed"]')).toHaveCount(0);
  await page.mouse.up(); // 이미 뗀 입력: 아무 일도 없다
  await page.waitForTimeout(100);
  expect(await logItems(page).count(), '이미 뗀 입력이 다시 오면 기록이 늘지 않는다').toBe(4);

  // 건반 밖(카드 위쪽)으로 나가는 경우
  const inside = await screenPoint(page, layout.shapes.find((s) => s.midi === 67)!.center, 380);
  await page.mouse.move(inside.x, inside.y);
  await page.mouse.down();
  await expect(logItems(page).last()).toHaveText('소리 시작 67');
  const card = await page.getByTestId('keyboard-card').boundingBox();
  if (!card) throw new Error('건반 카드가 없습니다');
  await page.mouse.move(inside.x, card.y - 20, { steps: 6 });
  await expect(logItems(page).last()).toHaveText('눌림 표시 지움');
  await page.mouse.up();
});

test('마우스 오른쪽·가운데 버튼은 소리를 내지 않는다', async ({ page }) => {
  await openKeyboard(page);
  const at = await screenPoint(page, layout.shapes.find((s) => s.midi === 64)!.center, 380);
  await page.mouse.move(at.x, at.y);
  for (const button of ['right', 'middle'] as const) {
    await page.mouse.down({ button });
    await page.mouse.up({ button });
  }
  await page.waitForTimeout(150);
  expect(await logItems(page).count()).toBe(0);
});

test('눌려도 누르는 칸은 그대로: 건반 위쪽 가장자리를 눌러도 곧바로 떼어지지 않는다', async ({ page }) => {
  await openKeyboard(page);
  // 미(64)의 위쪽 가장자리: 건반 면이 4 내려가도 포인터는 그 건반 위에 있어야 한다
  const at = await screenPoint(page, layout.shapes.find((s) => s.midi === 64)!.center, 141);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await expect(page.getByTestId('key-64')).toHaveAttribute('data-state', 'pressed');
  await settle(page);
  await page.waitForTimeout(250);
  await expect(logItems(page), '누르고 있는 동안 뗌이 오지 않는다').toHaveText(['눌림 표시 64', '소리 시작 64']);
  await expect(page.getByTestId('key-64')).toHaveAttribute('data-state', 'pressed');
  await page.mouse.up();
  await expect(logItems(page).last()).toHaveText('눌림 표시 지움');
});

test('눌린 건반과 지금 음은 그림 단위 4만큼 내려가고 나머지는 제자리다', async ({ page }) => {
  await openKeyboard(page);
  const travel = (testId: string) =>
    page.getByTestId(testId).locator('.key-travel').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).f);
  expect(await travel(`key-${NOW_MIDI}`), '지금 음(미)').toBeCloseTo(4, 3);
  expect(await travel('key-62'), '차시 음(레)').toBeCloseTo(0, 3);
  expect(await travel('key-71'), '보통 건반(시)').toBeCloseTo(0, 3);
  const at = await screenPoint(page, layout.shapes.find((s) => s.midi === 69)!.center, 380);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await settle(page);
  expect(await travel('key-69'), '눌린 건반(라)').toBeCloseTo(4, 3);
  await page.mouse.up();
  await settle(page);
  expect(await travel('key-69'), '뗀 건반').toBeCloseTo(0, 3);
});

for (const contrast of ['normal', 'high'] as const) {
  test(`건반 색은 토큰으로 칠한다: 보통·차시 음·지금 음·눌림·검은건반 (${contrast === 'high' ? '고대비' : '보통 대비'})`, async ({ page }) => {
    await openKeyboard(page, contrast);
    const faceFill = (testId: string) => page.getByTestId(testId).locator('.key-face').evaluate((el) => getComputedStyle(el).fill);
    const token = (name: string) =>
      page.evaluate((n) => {
        const probe = document.createElement('span');
        probe.style.color = `var(${n})`;
        document.body.append(probe);
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      }, name);
    expect(await faceFill('key-71'), '보통 흰건반').toBe(await token('--key-white'));
    expect(await faceFill('key-62'), '이 차시에 쓰는 음').toBe(await token('--key-lesson'));
    expect(await faceFill(`key-${NOW_MIDI}`), '지금 음').toBe(await token('--key-now'));
    expect(await faceFill('key-70'), '검은건반').toBe(await token('--key-black'));
    expect(LESSON_MIDIS).toContain(62);
    const at = await screenPoint(page, layout.shapes.find((s) => s.midi === 69)!.center, 380);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await settle(page);
    expect(await faceFill('key-69'), '눌린 건반').toBe(await token('--key-now'));
    await page.mouse.up();
  });
}

test('이름 띠: 계이름이 흰건반마다 하나, "높은 도" 포함, 학생용 글자는 무대에서 30 이상이고 그림이 줄면 키운다 (4.4)', async ({ page }) => {
  await openKeyboard(page);
  const stage = await stageInfo(page);
  const k = stage.rect.width / stage.width;
  const names = await page.evaluate(() =>
    [...document.querySelectorAll<SVGTextElement>('[data-testid="name-band"] text')].map((el) => {
      const m = el.getScreenCTM();
      return {
        text: el.textContent ?? '',
        px: parseFloat(getComputedStyle(el).fontSize) * (m ? Math.hypot(m.a, m.b) : 0),
        audience: el.closest('[data-audience]')?.getAttribute('data-audience'),
      };
    }),
  );
  expect(names.map((n) => n.text)).toEqual(['도', '레', '미', '파', '솔', '라', '시', '높은 도']);
  // 설계서 4.4: 건반 이름 = max(34, 30 ÷ 그림 배율) → 무대에서는 max(34 × 배율, 30)
  const expected = Math.max(34 * keyboardDrawingScale(stage.width, stage.layout), 30);
  for (const name of names) {
    expect(name.audience, `${name.text}: 학생용 글자`).toBe('student');
    near(name.px / k, expected, 0.3, `${name.text} 글자 크기(무대 px)`);
    expect(name.px / k, `${name.text}: 학생용은 30 이상`).toBeGreaterThanOrEqual(29.95);
  }
  // 이름 상자 안에 글자가 들어간다: "높은 도"가 상자를 넘치지 않는다
  const pills = await drawingBoxes(page, '[data-testid^="key-name-"] .keyboard-name-pill');
  const texts = await drawingBoxes(page, '[data-testid^="key-name-"] text');
  expect(pills).toHaveLength(8);
  texts.forEach((text, i) => {
    expect(text.width, `${text.text}: 글자 폭 ${text.width.toFixed(1)} ≤ 상자 폭 ${pills[i].width.toFixed(1)}`).toBeLessThanOrEqual(pills[i].width - 6);
    near(text.y + text.height / 2, pills[i].y + pills[i].height / 2, 4, `${text.text}: 글자가 상자 세로 가운데`);
  });
});

test('이름 띠 위치: 손이 없으면 흰건반 아래쪽(y≈392), 손이 있으면 위쪽(y≈182), 계이름은 건반 가운데에 놓인다', async ({ page }) => {
  await openKeyboard(page);
  const centers = async () => {
    const pills = await drawingBoxes(page, '[data-testid^="key-name-"] .keyboard-name-pill');
    return pills.map((pill) => ({ x: pill.x + pill.width / 2, y: pill.y + pill.height / 2 }));
  };
  const whites = layout.whites;
  const bottom = await centers();
  bottom.forEach((c, i) => {
    near(c.x, whites[i].center, 0.6, `아래 띠 ${i + 1}번째 가로 가운데`);
    // 지금 음(미)의 이름은 건반과 함께 4 내려간다
    near(c.y, 392 + (whites[i].midi === NOW_MIDI ? 4 : 0), 1, `아래 띠 ${i + 1}번째 세로 가운데`);
  });
  await page.getByTestId('keyboard-band-top').click();
  await settle(page);
  const top = await centers();
  top.forEach((c, i) => {
    near(c.x, whites[i].center, 0.6, `위 띠 ${i + 1}번째 가로 가운데`);
    near(c.y, 182 + (whites[i].midi === NOW_MIDI ? 4 : 0), 1, `위 띠 ${i + 1}번째 세로 가운데`);
  });
});

test('계이름 가리기: 글자는 없어지고 이름 칸은 빈 둥근 상자로 자리 그대로 남는다', async ({ page }) => {
  await openKeyboard(page);
  const before = await drawingBoxes(page, '[data-testid^="key-name-"] .keyboard-name-pill');
  await page.getByTestId('keyboard-conceal').click();
  await expect(page.locator('[data-testid="name-band"] text')).toHaveCount(0);
  const after = await drawingBoxes(page, '[data-testid^="key-name-"] .keyboard-name-pill');
  expect(after).toHaveLength(8);
  after.forEach((box, i) => {
    for (const side of ['x', 'y', 'width', 'height'] as const) near(box[side], before[i][side], 0.6, `${i + 1}번째 상자 ${side}`);
  });
  // 화면 읽기 프로그램에도 계이름을 알려 주지 않는다
  expect(await page.getByTestId('key-64').getAttribute('aria-label')).not.toContain('미');
  await page.getByTestId('keyboard-conceal').click();
  await expect(page.locator('[data-testid="name-band"] text')).toHaveCount(8);
});

test('1차시 묶음 괄호: 검은건반 2개·3개 위에 괄호와 "2개 묶음"·"3개 묶음" (글자 30 이상), 끄면 사라진다', async ({ page }) => {
  await openKeyboard(page);
  const stage = await stageInfo(page);
  const k = stage.rect.width / stage.width;
  const black = (midi: number) => layout.blacks.find((s) => s.midi === midi)!;
  for (const [size, first, last] of [[2, 61, 63], [3, 66, 70]] as const) {
    const group = page.getByTestId(`group-bracket-${size}`);
    await expect(group).toBeVisible();
    await expect(group.locator('text')).toHaveText(`${size}개 묶음`);
    const [path] = await drawingBoxes(page, `[data-testid="group-bracket-${size}"] path`);
    near(path.x, black(first).x, 0.8, `${size}개 묶음 괄호 왼쪽`);
    near(path.x + path.width, black(last).x + black(last).width, 0.8, `${size}개 묶음 괄호 오른쪽`);
    const px = await group.locator('text').evaluate((el) => {
      const m = (el as SVGTextElement).getScreenCTM();
      return parseFloat(getComputedStyle(el).fontSize) * (m ? Math.hypot(m.a, m.b) : 0);
    });
    expect(px / k, `${size}개 묶음 글자(무대 px)`).toBeGreaterThanOrEqual(29.95);
    // 설계서는 '무대 30 이상'만 정했다. 기본 크기 32는 계이름(34)과 손 번호(32) 사이에서 고른 값이라 여기서 못 박아 둔다.
    near(px / k, Math.max(32 * keyboardDrawingScale(stage.width, stage.layout), 30), 0.3, `${size}개 묶음 글자 크기(무대 px)`);
    expect(await group.locator('text').getAttribute('data-audience')).toBe('student');
  }
  // 괄호는 검은건반을 가리지 않는다: 검은건반 아래쪽(308)보다 아래에 있다
  const bracket = (await drawingBoxes(page, '[data-testid="group-bracket-2"] path'))[0];
  expect(bracket.y).toBeGreaterThanOrEqual(308);
  await page.getByTestId('keyboard-groups').click();
  await expect(page.getByTestId('group-bracket-2')).toHaveCount(0);
  await expect(page.getByTestId('group-bracket-3')).toHaveCount(0);
});

test('숫자키 안내: 흰건반 여덟 개 아래에 1~8, 건반을 가리지 않고 교사용 18 이상, 끄면 사라진다', async ({ page }) => {
  await openKeyboard(page);
  const hints = await drawingBoxes(page, '[data-testid^="key-hint-"] rect');
  expect(hints).toHaveLength(8);
  hints.forEach((hint, i) => {
    near(hint.x + hint.width / 2, layout.whites[i].center, 0.8, `${i + 1}번 안내 가로 가운데`);
    expect(hint.y, `${i + 1}번 안내는 건반(아래쪽 끝 420) 아래`).toBeGreaterThan(420);
  });
  await expect(page.getByTestId('key-hints').locator('text')).toHaveText(['1', '2', '3', '4', '5', '6', '7', '8']);
  const stage = await stageInfo(page);
  const px = await page.getByTestId('key-hints').locator('text').first().evaluate((el) => {
    const m = (el as SVGTextElement).getScreenCTM();
    return parseFloat(getComputedStyle(el).fontSize) * (m ? Math.hypot(m.a, m.b) : 0);
  });
  const hintPx = px / (stage.rect.width / stage.width);
  expect(hintPx, '숫자 글자(무대 px)').toBeGreaterThanOrEqual(17.95);
  // 설계서는 교사용 18 이상만 정했다. 기본 크기 22는 카드 머리말·토글(20~22)에 맞춘 값이라 여기서 못 박아 둔다.
  near(hintPx, Math.max(22 * keyboardDrawingScale(stage.width, stage.layout), 18), 0.3, '숫자 글자 크기(무대 px)');
  // 안내 상자는 누름을 가로채지 않는다(건반 아래라 건반에는 겹치지 않고, 겹쳐도 통과한다)
  expect(await page.getByTestId('key-hints').evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  await page.getByTestId('keyboard-hints').click();
  await expect(page.getByTestId('key-hints')).toHaveCount(0);
});

test('악기 음역 밖의 건반에는 빗금이 있고, 그래도 누르면 입력 명령은 간다', async ({ page }) => {
  await openKeyboard(page);
  await expect(page.locator('.key-outside'), '처음에는 빗금이 없다').toHaveCount(0);
  await page.getByTestId('keyboard-limited').click(); // 음역: 파(65)~높은 도(72)
  await expect(page.locator('[data-key][data-outside-range="true"]')).toHaveCount(5); // 도·도♯·레·레♯·미
  const outside = await page.locator('[data-key][data-outside-range="true"]').evaluateAll((els) => els.map((el) => Number((el as SVGElement).dataset.midi)));
  expect(outside.sort((a, b) => a - b)).toEqual([60, 61, 62, 63, 64]);
  await expect(page.locator('.key-outside')).toHaveCount(5);
  // 빗금은 색만으로 알리는 것이 아니다: 선 무늬이고, 누름을 가로채지 않는다
  expect(await page.locator('.key-outside').first().evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  await page.getByTestId('key-62').click();
  await expect(logItems(page).nth(-4)).toHaveText('눌림 표시 62');
});

test('건반 위에 얹은 그림(손 자리)이 있어도 누름은 건반에 닿는다', async ({ page }) => {
  await openKeyboard(page);
  await page.getByTestId('keyboard-cover-toggle').click();
  await expect(page.getByTestId('keyboard-cover')).toBeVisible();
  const cover = (await drawingBoxes(page, '[data-testid="keyboard-cover"]'))[0];
  const shape = layout.shapes.find((s) => s.midi === 67)!;
  expect(cover.y, '덮개가 솔(67) 건반의 누르는 자리를 덮고 있다').toBeLessThan(380);
  expect(cover.y + cover.height).toBeGreaterThan(380);
  // click()은 그 자리를 맨 위에서 받는 것이 건반이 아니면 실패한다
  await page.getByTestId('key-67').click();
  await expect(logItems(page)).toHaveText(['눌림 표시 67', '소리 시작 67', '소리 끝', '눌림 표시 지움']);
  const at = await screenPoint(page, shape.center, 380);
  const top = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-key]')?.getAttribute('data-testid') ?? null, at);
  expect(top, '덮개 위의 점을 받는 것은 솔 건반').toBe('key-67');
  expect(await page.getByTestId('keyboard-cover').evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
});

test('화면 크기를 바꿔도 같은 건반은 같은 음이다', async ({ page }) => {
  await openKeyboard(page);
  const midis = () => page.locator('[data-key]').evaluateAll((els) => els.map((el) => Number((el as SVGElement).dataset.midi)));
  const before = await midis();
  const size = page.viewportSize();
  if (!size) throw new Error('화면 크기를 알 수 없습니다');
  await page.setViewportSize({ width: Math.round(size.width * 0.8), height: Math.round(size.height * 0.8) });
  await settle(page);
  expect(await midis(), '크기를 바꿔도 건반 순서와 음이 그대로').toEqual(before);
  await page.getByTestId('key-67').click();
  await expect(logItems(page).nth(-4)).toHaveText('눌림 표시 67');
  await page.setViewportSize(size);
});
