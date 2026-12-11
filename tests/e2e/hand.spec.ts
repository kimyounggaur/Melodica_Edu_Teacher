import { expect, test, type Page } from '@playwright/test';
import { keyLayout } from '../../src/draw/keyboard/keyGeometry';
import { keyboardDrawingScale } from '../../src/stage/regions';
import { drawingBoxes, near, screenPoint, settle } from '../support/drawing';
import { EXTRA } from '../support/hooks';
import { boxesOf, intersects, stageInfo, type Box } from '../support/inspect';
import { itemTest } from '../support/pending';
import { openLesson, waitForStage } from '../support/screens';
import type { LessonId } from '../support/screenNames';

// 인수 테스트(설계서 N0-3): B10 · B11. 완성한 PR(N3-2)이 tests/pending.json에서 번호를 지운다.

const first = async (page: Page, selector: string): Promise<Box | undefined> => (await boxesOf(page, selector))[0];

itemTest('B10', '건반 그림의 이름 띠·손·묶음 글자·머리말이 겹치지 않음', async ({ page }) => {
  // 1차시는 손 없이 묶음 글자, 나머지는 손과 이름 띠. `hand`는 손 그림 자신의 상자여야 한다(건반 전체를 덮는 판이 아님).
  const cases: Array<{ lesson: LessonId; parts: string[] }> = [
    { lesson: 'L01', parts: ['group-bracket-2', 'group-bracket-3'] },
    { lesson: 'L02', parts: ['hand'] },
    { lesson: 'L05', parts: ['hand'] },
    { lesson: 'L07', parts: ['hand'] },
    { lesson: 'L09', parts: ['hand'] },
  ];
  for (const { lesson, parts } of cases) {
    await openLesson(page, lesson);
    const boxes: Array<[string, Box]> = [];
    const named: Array<[string, string]> = [
      ['이름 띠', EXTRA.nameBand],
      ['머리말', EXTRA.keyboardHeader],
      ...parts.map((p): [string, string] => [p, `[data-testid="${p}"]`]),
    ];
    for (const [name, selector] of named) {
      const box = await first(page, selector);
      expect(box, `${lesson}: ${name}이(가) 보여야 합니다`).toBeDefined();
      boxes.push([name, box as Box]);
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        expect(intersects(boxes[i][1], boxes[j][1]), `${lesson}: ${boxes[i][0]}과(와) ${boxes[j][0]}이(가) 겹침`).toBe(false);
      }
    }
  }
});

itemTest('B11', '손 번호는 손끝 배지 한 벌뿐 (건반 쪽 번호 0개)', async ({ page }) => {
  await openLesson(page, 'L02'); // 도 자리 · 손이 보이는 차시
  for (const n of [1, 2, 3, 4, 5]) {
    await expect(page.getByTestId(`finger-badge-${n}`), `손끝 배지 ${n}`).toHaveCount(1);
  }
  // 건반 카드 안에서 1~5만 적힌 글자는 배지 안의 것뿐이다
  const digits = await page.evaluate(() => {
    const card = document.querySelector('[data-region="keyboard"]');
    if (!card) throw new Error('건반 카드(data-region="keyboard")가 없습니다');
    const inBadge: string[] = [];
    const elsewhere: string[] = [];
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent?.trim() ?? '';
      if (!/^[1-5]$/.test(text)) continue;
      (n.parentElement?.closest('[data-testid^="finger-badge-"]') ? inBadge : elsewhere).push(text);
    }
    return { inBadge, elsewhere };
  });
  expect(digits.inBadge.sort()).toEqual(['1', '2', '3', '4', '5']);
  expect(digits.elsewhere, '건반 쪽(손끝 배지 밖)의 손 번호').toEqual([]);

  // 손이 없는 1차시에는 배지도 없다
  await openLesson(page, 'L01');
  await expect(page.locator('[data-testid^="finger-badge-"]')).toHaveCount(0);
});

// ──────────────────────────────────────────────────────────────────────────────────────────────
// 손 그림 시험 (설계서 N3-2, 5.5, 4.4, 4.7). 부품 모음의 '손' 구역에서, 네 가지 화면 크기 모두에서 돈다.
// 위의 B10·B11 은 수업 화면(?lesson=)을 열어야 해서 차시 화면(N4~N5)이 생길 때까지 대기 목록에 남는다.
// 여기서는 같은 규칙을 손 구역에서 직접 잰다. 길이는 건반 그림 단위로 잰다(tests/support/drawing.ts).
// ──────────────────────────────────────────────────────────────────────────────────────────────

const layout = keyLayout(60, 72);
const centerOf = (midi: number) => layout.shapes.find((s) => s.midi === midi)!.center;
/** 손 1~5가 맡는 건반 (설계서 5.5) */
const FINGER_KEYS = { c: [60, 62, 64, 65, 67], f: [65, 67, 69, 71, 72] } as const;
/** 손자리 이동 보기에서 쓰는 두 자리: 손 그림 왼쪽 끝(손 1의 건반 가운데 − 77)이 옮겨 간다 */
const ORIGIN = { from: centerOf(60) - 77, to: centerOf(65) - 77 };

async function openHand(page: Page, contrast: 'normal' | 'high' = 'normal') {
  await page.goto(`/?gallery=1&section=hand${contrast === 'high' ? '&contrast=high' : ''}`);
  await waitForStage(page);
  await expect(page.getByTestId('hand-card')).toBeVisible();
  await settle(page);
}

/** 모션 줄이기를 켠다: 손자리 바꾸기와 누름이 곧바로 끝난다 */
async function reduceMotion(page: Page) {
  await page.getByTestId('hand-reduced').click();
  await expect(page.getByTestId('hand-reduced')).toHaveAttribute('aria-checked', 'true');
}

/** 손 그림 뿌리(.rh2-hand-root)의 이동: 가로 e, 세로 f, 배율 a */
const handPose = (page: Page) =>
  page.locator('.rh2-hand-root').evaluate((el) => {
    const m = new DOMMatrix(getComputedStyle(el).transform);
    return { e: m.e, f: m.f, a: m.a };
  });

const nailBoxes = (page: Page) => drawingBoxes(page, '[data-testid="hand"] .rh2-digit .rh2-nail');

const cssToken = (page: Page, name: string) =>
  page.evaluate((n) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${n})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, name);

test.describe('손 그림 (N3-2)', () => {
  let errors: string[] = [];
  test.beforeEach(({ page }) => {
    errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errors.push(`console.error: ${m.text()} (${m.location().url})`);
    });
  });
  test.afterEach(() => {
    expect(errors, '손을 쓰는 동안 오류가 없다').toEqual([]);
  });

  for (const [position, label, keys] of [
    ['c-position', '도 자리', FINGER_KEYS.c],
    ['f-position', '파 자리', FINGER_KEYS.f],
  ] as const) {
    test(`${label}: 손가락 다섯 개가 손 1~5의 흰건반 가운데에 놓인다 (번호표·손톱)`, async ({ page }) => {
      await openHand(page);
      await reduceMotion(page);
      if (position === 'f-position') await page.getByTestId('hand-position-f').click();
      await expect(page.getByTestId('hand')).toHaveAttribute('data-position', position);
      await settle(page);
      const discs = await drawingBoxes(page, '[data-testid^="finger-badge-"] .finger-badge-disc');
      const nails = await nailBoxes(page);
      expect(discs).toHaveLength(5);
      expect(nails).toHaveLength(5);
      keys.forEach((midi, i) => {
        const key = layout.shapes.find((s) => s.midi === midi)!;
        near(discs[i].x + discs[i].width / 2, key.center, 0.6, `손 ${i + 1} 번호표 가로 가운데`);
        // 손톱은 비스듬한 손가락 끝에 붙어서 건반 가운데에서 조금(최대 6) 벗어난다
        near(nails[i].x + nails[i].width / 2, key.center, 8, `손 ${i + 1} 손톱 가로 가운데`);
        expect(nails[i].y, `손 ${i + 1} 손톱은 건반 위쪽 끝(${key.y}) 아래`).toBeGreaterThan(key.y);
        expect(nails[i].y + nails[i].height, `손 ${i + 1} 손톱은 흰건반 안`).toBeLessThan(key.y + key.height);
        expect(discs[i].y + discs[i].height, `손 ${i + 1} 번호표는 손톱 위`).toBeLessThan(nails[i].y);
      });
      // 번호표는 서로 흰건반 하나(154)씩 떨어져 있어 겹치지 않는다
      for (let i = 1; i < 5; i++) near(discs[i].x - discs[i - 1].x, layout.whiteWidth, 0.6, `번호표 ${i}-${i + 1} 간격`);
    });
  }

  test('손 번호는 손끝 번호표 한 벌뿐이고 건반 쪽에는 번호가 없다 (B11 과 같은 검사)', async ({ page }) => {
    await openHand(page);
    for (const n of [1, 2, 3, 4, 5]) await expect(page.getByTestId(`finger-badge-${n}`), `손끝 번호표 ${n}`).toHaveCount(1);
    await expect(page.locator('[data-testid^="finger-badge-"]')).toHaveCount(5);
    // 1.x 의 건반 쪽 번호(점·숫자)와 손 그림 안의 옛 번호는 만들지 않는다
    await expect(page.locator('.key-finger-dot, .key-finger-number, .rh2-finger-number')).toHaveCount(0);
    const digits = await page.evaluate(() => {
      const card = document.querySelector('[data-testid="hand-card"]');
      if (!card) throw new Error('건반 카드가 없습니다');
      const inBadge: string[] = [];
      const elsewhere: string[] = [];
      const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent?.trim() ?? '';
        if (!/^[1-5]$/.test(text)) continue;
        (n.parentElement?.closest('[data-testid^="finger-badge-"]') ? inBadge : elsewhere).push(text);
      }
      return { inBadge, elsewhere };
    });
    expect(digits.inBadge.sort()).toEqual(['1', '2', '3', '4', '5']);
    expect(digits.elsewhere, '손끝 번호표 밖의 손 번호').toEqual([]);
  });

  for (const contrast of ['normal', 'high'] as const) {
    test(`번호표: 글자 max(32, 30÷배율), 반지름 = 글자 × 0.82, 흰 원 + accent 테두리 + ink 숫자 (${contrast === 'high' ? '고대비' : '보통 대비'})`, async ({ page }) => {
      await openHand(page, contrast);
      const stage = await stageInfo(page);
      const k = stage.rect.width / stage.width;
      const scale = keyboardDrawingScale(stage.width, stage.layout);
      const font = Math.max(32, 30 / scale); // 그림 단위
      const digits = await page.evaluate(() =>
        [...document.querySelectorAll<SVGTextElement>('[data-testid^="finger-badge-"] text')].map((el) => {
          const m = el.getScreenCTM();
          return {
            text: el.textContent ?? '',
            px: parseFloat(getComputedStyle(el).fontSize) * (m ? Math.hypot(m.a, m.b) : 0),
            audience: el.closest('[data-audience]')?.getAttribute('data-audience'),
            fill: getComputedStyle(el).fill,
          };
        }),
      );
      expect(digits.map((d) => d.text)).toEqual(['1', '2', '3', '4', '5']);
      for (const d of digits) {
        expect(d.audience, `손 ${d.text}: 학생용 글자`).toBe('student');
        near(d.px / k, font * scale, 0.3, `손 ${d.text} 글자 크기(무대 px)`);
        expect(d.px / k, `손 ${d.text}: 학생용은 30 이상`).toBeGreaterThanOrEqual(29.95);
        expect(d.fill, `손 ${d.text}: 글자색은 ink`).toBe(await cssToken(page, '--ink'));
      }
      const discs = await drawingBoxes(page, '[data-testid^="finger-badge-"] .finger-badge-disc');
      for (const disc of discs) {
        near(disc.width / 2, font * 0.82, 0.3, '번호표 반지름(가로)');
        near(disc.height / 2, font * 0.82, 0.3, '번호표 반지름(세로)');
      }
      // 숫자는 원 가운데에 있고, 이음줄은 원의 아래 가장자리를 가로질러 손끝 쪽으로 내려온다
      const digitBoxes = await drawingBoxes(page, '[data-testid^="finger-badge-"] .finger-badge-digit');
      const stems = await drawingBoxes(page, '[data-testid^="finger-badge-"] .finger-badge-stem');
      expect(digitBoxes).toHaveLength(5);
      expect(stems).toHaveLength(5);
      discs.forEach((disc, i) => {
        const bottom = disc.y + disc.height;
        near(digitBoxes[i].x + digitBoxes[i].width / 2, disc.x + disc.width / 2, 2.5, `손 ${i + 1} 숫자 가로 가운데`);
        near(stems[i].x, disc.x + disc.width / 2, 0.5, `손 ${i + 1} 이음줄 가로`);
        expect(stems[i].y, `손 ${i + 1} 이음줄은 원 안쪽에서 시작`).toBeLessThan(bottom);
        expect(stems[i].y + stems[i].height, `손 ${i + 1} 이음줄은 원 아래로 나옴`).toBeGreaterThan(bottom + 4);
      });
      const paint = await page.locator('[data-testid="finger-badge-1"] .finger-badge-disc').evaluate((el) => {
        const style = getComputedStyle(el);
        return { fill: style.fill, stroke: style.stroke };
      });
      expect(paint.fill, '흰 원').toBe(await cssToken(page, '--card'));
      expect(paint.stroke, 'accent 테두리').toBe(await cssToken(page, '--accent'));
    });
  }

  test('이름 띠와 손(번호표 포함)의 상자가 겹치지 않는다. 손 상자는 건반 전체를 덮는 판이 아니다 (B10 과 같은 검사)', async ({ page }) => {
    await openHand(page);
    await reduceMotion(page);
    const noOverlap = async (what: string) => {
      await settle(page);
      const [band] = await boxesOf(page, EXTRA.nameBand);
      const [hand] = await boxesOf(page, '[data-testid="hand"]');
      expect(band, `${what}: 이름 띠가 보여야 합니다`).toBeDefined();
      expect(hand, `${what}: 손이 보여야 합니다`).toBeDefined();
      expect(intersects(band, hand), `${what}: 이름 띠와 손이 겹침`).toBe(false);
    };
    await noOverlap('누르는 손 없음');
    for (const n of [1, 2, 3, 4, 5]) {
      await page.getByTestId(`hand-finger-${n}`).click();
      await noOverlap(`손 ${n} 누름`);
    }
    await page.getByTestId('hand-position-f').click();
    await noOverlap('파 자리 손 5 누름');
    await page.getByTestId('hand-finger-off').click();
    // 손을 들어 올려 옮기는 중에도 이름 띠와 겹치지 않는다 (진행도 0.55: 가장 높이 든 모양)
    await page.getByTestId('hand-reduced').click(); // 모션 줄이기를 끄고 1.x 의 이동을 본다
    await page.getByTestId('hand-moving').click();
    await page.getByTestId('hand-progress').fill('55');
    await noOverlap('손자리 이동 중(든 모양)');
    const [hand] = await boxesOf(page, '[data-testid="hand"]');
    const [keyboard] = await boxesOf(page, '[data-testid="keyboard"]');
    expect(hand.width, '손 상자는 건반 그림 폭의 70% 안').toBeLessThan(keyboard.width * 0.7);
  });

  test('손 번호가 있는 음을 누르면 그 손가락만 눌린다. 손 번호 없는 음은 손가락을 움직이지 않는다 (원 설계서 18.6-2)', async ({ page }) => {
    await openHand(page);
    await reduceMotion(page);
    const rest = await nailBoxes(page);
    await expect(page.locator('.rh2-finger-contact')).toHaveCount(0);
    await expect(page.locator('.finger-badge[data-active="true"]')).toHaveCount(0);
    for (const n of [1, 2, 3, 4, 5]) {
      await page.getByTestId(`hand-finger-${n}`).click();
      await settle(page);
      const pressed = await nailBoxes(page);
      pressed.forEach((nail, i) => {
        // 누른 손가락만 13(그림 단위) 내려가고 나머지 손톱은 그대로다
        near(nail.y - rest[i].y, i === n - 1 ? 13 : 0, 1, `손 ${n} 누름: 손 ${i + 1} 손톱 세로 이동`);
      });
      await expect(page.locator('.finger-badge[data-active="true"]')).toHaveCount(1);
      await expect(page.getByTestId(`finger-badge-${n}`)).toHaveAttribute('data-active', 'true');
      await expect(page.locator('.rh2-finger-contact')).toHaveCount(1);
      const [contact] = await drawingBoxes(page, '.rh2-finger-contact');
      near(contact.x + contact.width / 2, centerOf(FINGER_KEYS.c[n - 1]), 1, `손 ${n} 닿는 표시의 가로 가운데`);
      expect(await page.getByTestId(`key-${FINGER_KEYS.c[n - 1]}`).getAttribute('data-state'), `손 ${n}의 건반`).toBe('pressed');
    }
    // 번호표의 굵은 테두리: 누르는 손가락은 원 테두리가 굵다(색만으로 알리지 않는다)
    await page.getByTestId('hand-finger-2').click();
    const widths = await page.locator('.finger-badge-disc').evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).strokeWidth)));
    expect(widths[1], '누르는 손가락 번호표').toBeGreaterThan(widths[0]);
    expect(widths[0]).toBe(widths[2]);
    // 도 자리의 라(손 번호 없음): 건반은 눌리지만 손가락은 움직이지 않고 가까운 손가락을 지어내지 않는다
    await page.getByTestId('hand-finger-unnumbered').click();
    await settle(page);
    expect(await page.getByTestId('key-69').getAttribute('data-state'), '라 건반은 눌림 표시').toBe('pressed');
    (await nailBoxes(page)).forEach((nail, i) => near(nail.y - rest[i].y, 0, 0.5, `손 번호 없는 음: 손 ${i + 1} 손톱`));
    await expect(page.locator('.rh2-finger-contact')).toHaveCount(0);
    await expect(page.locator('.finger-badge[data-active="true"]')).toHaveCount(0);
    // 파 자리에서는 미가 손 번호 없는 음이고, 도 자리에서 손 1이던 도는 손 번호가 없다
    await page.getByTestId('hand-position-f').click();
    await settle(page);
    expect(await page.getByTestId('key-64').getAttribute('data-state')).toBe('pressed');
    await expect(page.locator('.finger-badge[data-active="true"]')).toHaveCount(0);
  });

  test('모션 줄이기가 꺼져 있어도 누른 손가락은 곧 눌린 자리에 닿는다', async ({ page }) => {
    await openHand(page);
    const rest = await nailBoxes(page);
    await page.getByTestId('hand-finger-3').click();
    await expect.poll(async () => (await nailBoxes(page))[2].y - rest[2].y, { timeout: 2000 }).toBeCloseTo(13, 0);
    await page.getByTestId('hand-finger-off').click();
    await expect.poll(async () => (await nailBoxes(page))[2].y - rest[2].y, { timeout: 2000 }).toBeCloseTo(0, 0);
  });

  test('손 층은 누름을 가로채지 않는다: 손가락 아래 건반도 그대로 눌리고, 누르면 손도 따라 누른다', async ({ page }) => {
    await openHand(page);
    await reduceMotion(page);
    // 손가락·손바닥이 덮은 자리(세로 300·380)를 눌러도 그 아래 건반이 받는다
    for (const y of [300, 380]) {
      for (const white of layout.whites) {
        const at = await screenPoint(page, white.center, y);
        const hit = await page.evaluate(([x, py]) => document.elementFromPoint(x, py)?.closest<SVGElement>('[data-key]')?.dataset.midi ?? null, [at.x, at.y]);
        expect(hit, `세로 ${y}의 ${white.name} 건반 가운데`).toBe(String(white.midi));
      }
    }
    // 손 1 아래의 도(60)를 마우스로 누르면 손 1이 누른다
    const on62 = await screenPoint(page, centerOf(62), 380);
    await page.mouse.move(on62.x, on62.y);
    await page.mouse.down();
    await expect(page.getByTestId('finger-badge-2')).toHaveAttribute('data-active', 'true');
    expect(await page.getByTestId('key-62').getAttribute('data-state')).toBe('pressed');
    await page.mouse.up();
    await expect(page.locator('.finger-badge[data-active="true"]')).toHaveCount(0);
    expect(await page.getByTestId('key-62').getAttribute('data-state')).toBe('lesson');
    // 손 번호 없는 라(69)를 누르면 건반만 눌리고 손은 가만히 있다
    const on69 = await screenPoint(page, centerOf(69), 380);
    await page.mouse.move(on69.x, on69.y);
    await page.mouse.down();
    expect(await page.getByTestId('key-69').getAttribute('data-state')).toBe('pressed');
    await expect(page.locator('.finger-badge[data-active="true"]')).toHaveCount(0);
    await page.mouse.up();
  });

  test('손 번호 가리기는 번호표의 원을 남기고 숫자만 비운다. 손 그림 숨기기는 손 층 전체와 번호표를 그리지 않는다', async ({ page }) => {
    await openHand(page);
    const before = await drawingBoxes(page, '[data-testid^="finger-badge-"] .finger-badge-disc');
    await page.getByTestId('hand-hide-numbers').click();
    await expect(page.locator('[data-testid^="finger-badge-"]')).toHaveCount(5);
    await expect(page.locator('[data-testid^="finger-badge-"] text')).toHaveCount(0);
    const after = await drawingBoxes(page, '[data-testid^="finger-badge-"] .finger-badge-disc');
    after.forEach((disc, i) => {
      near(disc.x, before[i].x, 0.01, `원 ${i + 1} 왼쪽`);
      near(disc.y, before[i].y, 0.01, `원 ${i + 1} 위쪽`);
      near(disc.width, before[i].width, 0.01, `원 ${i + 1} 폭`);
    });
    await expect(page.getByTestId('hand')).toBeVisible();
    await page.getByTestId('hand-hide-numbers').click();
    await expect(page.locator('[data-testid^="finger-badge-"] text')).toHaveCount(5);
    // 손 그림 숨기기
    await expect(page.getByTestId('name-band')).toHaveAttribute('data-place', 'top');
    await page.getByTestId('hand-hide-hand').click();
    await expect(page.getByTestId('hand')).toHaveCount(0);
    await expect(page.locator('[data-testid^="finger-badge-"]')).toHaveCount(0);
    await expect(page.locator('.right-hand-rig-v2')).toHaveCount(0);
    await expect(page.getByTestId('name-band')).toHaveAttribute('data-place', 'bottom');
    // 건반은 그대로 눌린다
    const on60 = await screenPoint(page, centerOf(60), 380);
    await page.mouse.move(on60.x, on60.y);
    await page.mouse.down();
    expect(await page.getByTestId('key-60').getAttribute('data-state')).toBe('pressed');
    await page.mouse.up();
  });

  test('손자리 이동 (1.x 의 movement): 떼기 → 들기 → 이동 → 준비를 진행도(0~1)가 그대로 따른다 (모션 줄이기 꺼짐)', async ({ page }) => {
    await openHand(page);
    await page.getByTestId('hand-moving').click();
    const slider = page.getByTestId('hand-progress');
    const at = async (percent: number) => {
      await slider.fill(String(percent));
      await settle(page);
      return handPose(page);
    };
    const pose0 = await at(0);
    near(pose0.e, ORIGIN.from, 0.01, '진행도 0: 출발 자리');
    near(pose0.f, 0, 0.01, '진행도 0: 건반 위');
    near((await at(15)).f, 0, 0.01, '진행도 0.15: 들기 시작');
    near((await at(22)).f, (-22 * (0.22 - 0.15)) / 0.15, 0.01, '진행도 0.22: 들어 올리는 중');
    const pose30 = await at(30);
    near(pose30.f, -22, 0.01, '진행도 0.3: 가장 높이 듦');
    near(pose30.e, ORIGIN.from, 0.01, '진행도 0.3: 아직 출발 자리');
    const pose55 = await at(55);
    near(pose55.f, -22, 0.01, '진행도 0.55: 든 채로');
    near(pose55.e, (ORIGIN.from + ORIGIN.to) / 2, 0.01, '진행도 0.55: 두 자리 한가운데');
    const pose80 = await at(80);
    near(pose80.e, ORIGIN.to, 0.01, '진행도 0.8: 새 자리 도착');
    near(pose80.f, -22, 0.01, '진행도 0.8: 내려놓기 시작');
    near((await at(90)).f, -11, 0.01, '진행도 0.9: 반쯤 내려놓음');
    const pose100 = await at(100);
    near(pose100.e, ORIGIN.to, 0.01, '진행도 1: 새 자리');
    near(pose100.f, 0, 0.01, '진행도 1: 건반 위');
    expect(pose100.a, '손 그림 배율').toBe(1);
    // 이동 중에는 누름 모양이 없다: 눌린 건반이 있어도 손가락은 움직이지 않는다
    await page.getByTestId('hand-finger-3').click();
    await at(55);
    await expect(page.locator('.finger-badge[data-active="true"]')).toHaveCount(0);
    await expect(page.locator('.rh2-finger-contact')).toHaveCount(0);
    await expect(page.locator('[data-testid^="finger-badge-"]')).toHaveCount(5);
  });

  test('모션 줄이기: 손자리 이동은 출발·중간·도착 세 장의 정지 그림이다 (4.7)', async ({ page }) => {
    await openHand(page);
    await reduceMotion(page);
    await page.getByTestId('hand-moving').click();
    const slider = page.getByTestId('hand-progress');
    const poses: Array<{ percent: number; e: number; f: number; phase: string | null }> = [];
    for (let percent = 0; percent <= 100; percent += 5) {
      await slider.fill(String(percent));
      await settle(page);
      const pose = await handPose(page);
      poses.push({ percent, e: Math.round(pose.e * 100) / 100, f: Math.round(pose.f * 100) / 100, phase: await page.locator('.right-hand-rig-v2').getAttribute('data-motion-phase') });
    }
    const distinct = new Set(poses.map((pose) => `${pose.e}/${pose.f}`));
    expect(distinct.size, '서로 다른 그림은 세 장').toBe(3);
    for (const pose of poses) {
      if (pose.percent < 30) {
        near(pose.e, ORIGIN.from, 0.01, `진행도 ${pose.percent}%: 출발 가로`);
        near(pose.f, 0, 0.01, `진행도 ${pose.percent}%: 출발은 건반 위`);
      } else if (pose.percent < 80) {
        near(pose.e, (ORIGIN.from + ORIGIN.to) / 2, 0.01, `진행도 ${pose.percent}%: 중간은 두 자리 한가운데`);
        near(pose.f, -22, 0.01, `진행도 ${pose.percent}%: 중간은 손을 든 모양`);
        expect(pose.phase).toBe('translate');
      } else {
        near(pose.e, ORIGIN.to, 0.01, `진행도 ${pose.percent}%: 도착 가로`);
        near(pose.f, 0, 0.01, `진행도 ${pose.percent}%: 도착은 건반 위`);
      }
    }
    // 모션 줄이기에서는 손자리를 바꾸면(이동 보기 없이) 바로 새 자리다
    await page.getByTestId('hand-moving').click();
    await page.getByTestId('hand-position-f').click();
    await expect.poll(async () => (await handPose(page)).e, { timeout: 1500 }).toBeCloseTo(ORIGIN.to, 1);
    near((await handPose(page)).f, 0, 0.01, '바로 건반 위에 놓인다');
  });

  test('손 그림이 건반과 어긋나지 않고 건반 그림 밖으로 번호표가 나가지 않는다 (파 자리 끝)', async ({ page }) => {
    await openHand(page);
    await reduceMotion(page);
    await page.getByTestId('hand-position-f').click();
    await settle(page);
    const discs = await drawingBoxes(page, '[data-testid^="finger-badge-"] .finger-badge-disc');
    const last = layout.shapes.find((s) => s.midi === 72)!;
    near(discs[4].x + discs[4].width / 2, last.center, 0.6, '파 자리 손 5(높은 도) 번호표');
    expect(discs[4].x + discs[4].width, '번호표가 건반 오른쪽 끝(1296)을 넘지 않음').toBeLessThanOrEqual(1296);
  });

  // 기준 사진 10장 (설계서 N3-2): 도 자리 손 1~5, 파 자리 손 1~5 누름. 1920×1080 한 벌만 둔다.
  // 사진은 이 컴퓨터의 Google Chrome 으로 찍었다. 다른 브라우저·글꼴이면 달라질 수 있어, 사람이 눈으로 한 번 보고 확인해야 한다.
  for (const [position, label] of [['c', '도'], ['f', '파']] as const) {
    for (const finger of [1, 2, 3, 4, 5] as const) {
      test(`기준 사진: ${label} 자리 손 ${finger} 누름`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== '1920x1080', '기준 사진은 1920×1080 한 벌만 둔다');
        await openHand(page);
        await reduceMotion(page);
        if (position === 'f') await page.getByTestId('hand-position-f').click();
        await page.getByTestId(`hand-finger-${finger}`).click();
        await expect(page.getByTestId(`finger-badge-${finger}`)).toHaveAttribute('data-active', 'true');
        await settle(page);
        await expect(page.getByTestId('hand-card')).toHaveScreenshot(`hand-${position}-${finger}.png`, { animations: 'disabled', caret: 'hide' });
      });
    }
  }
});
