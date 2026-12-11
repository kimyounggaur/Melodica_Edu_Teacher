import { expect, test, type Locator, type Page } from '@playwright/test';
import { GLYPHS } from '../../src/draw/glyphs';
import { contrastRatio, luminance, type Rgb } from '../support/contrast';
import { MUSIC_GLYPH } from '../support/hooks';
import { iconOnlyButtons, measureContrast, measureText, stageInfo } from '../support/inspect';
import { waitForStage } from '../support/screens';

// 부품 모음 화면(?gallery=1) 점검 (설계서 N1-3, 4.6, 부록 F).
// 네 가지 화면 크기 모두에서 돈다. 길이는 무대 px(화면 px ÷ 무대 배율)로 잰다.

const SECTIONS = ['buttons', 'activity', 'choices', 'overlays', 'glyphs', 'keyboard', 'hand', 'staff'] as const;
type Section = (typeof SECTIONS)[number];
type Contrast = 'normal' | 'high';
const CONTRASTS: readonly Contrast[] = ['normal', 'high'];

/** 부품 모음의 한 구역을 연다. 글꼴과 150ms 전환이 끝난 뒤에 돌려준다(글자 대비는 투명도를 곱해서 재기 때문). */
async function openGallery(page: Page, section: Section, contrast: Contrast = 'normal') {
  await page.goto(`/?gallery=1&section=${section}${contrast === 'high' ? '&contrast=high' : ''}`);
  await waitForStage(page);
  await expect(page.getByTestId(`gallery-${section}`)).toBeVisible();
  await settle(page);
}

async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
}

/** 화면 px ÷ 무대 배율 = 무대 px. 배율은 무대의 실제 폭에서 구한다(data-scale은 소수 셋째 자리로 반올림한 값이라 오차가 있다). */
async function stageUnit(page: Page) {
  const info = await stageInfo(page);
  return { k: info.rect.width / info.width, x: info.rect.x, y: info.rect.y, width: info.width, layout: info.layout };
}

type Rect = { x: number; y: number; width: number; height: number; right: number; bottom: number };
const rectOf = (locator: Locator): Promise<Rect> =>
  locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
  });

/** 요소의 상자를 무대 기준 px로 */
async function stageRectOf(page: Page, locator: Locator): Promise<Rect> {
  const [u, r] = await Promise.all([stageUnit(page), rectOf(locator)]);
  return { x: (r.x - u.x) / u.k, y: (r.y - u.y) / u.k, width: r.width / u.k, height: r.height / u.k, right: (r.right - u.x) / u.k, bottom: (r.bottom - u.y) / u.k };
}

const cssOf = (locator: Locator, property: string) => locator.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property);
const near = (actual: number, expected: number, tolerance: number, what: string) =>
  expect(Math.abs(actual - expected), `${what}: ${actual} (기대 ${expected} ± ${tolerance})`).toBeLessThanOrEqual(tolerance);

function parseRgb(css: string): Rgb {
  const srgb = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(css);
  if (srgb) return [Number(srgb[1]) * 255, Number(srgb[2]) * 255, Number(srgb[3]) * 255];
  const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(css);
  if (!m) throw new Error(`색을 읽지 못했습니다: ${css}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}
/**
 * 토큰(--ink 같은 CSS 변수)의 실제 색. 변수 값을 글로 읽으면 빌드가 #ffffff를 #fff로 줄여 놓은 것까지 읽어야 해서,
 * 브라우저에게 그 변수로 글자색을 칠하게 하고 계산된 색을 받는다.
 */
const tokenRgb = async (page: Page, name: string): Promise<Rgb> =>
  parseRgb(
    await page.evaluate((n) => {
      const probe = document.createElement('span');
      probe.style.color = `var(${n})`;
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    }, name),
  );

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    // 앱 아이콘(favicon)은 N8-1(PWA)에서 넣는다. 그때까지 브라우저가 스스로 요청하는 favicon.ico의 404는 앱의 오류가 아니다.
    if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errors.push(`console.error: ${m.text()} (${m.location().url})`);
  });
});
test.afterEach(() => {
  expect(errors, '부품 모음을 쓰는 동안 오류가 없다').toEqual([]);
});

test('구역 단추로 구역을 옮기고, 주소에는 구역과 대비가 남는다', async ({ page }) => {
  await page.goto('/?gallery=1');
  await waitForStage(page);
  await expect(page.getByTestId('gallery-buttons'), '구역을 정하지 않으면 버튼 구역').toBeVisible();
  // 이미 고른 구역을 다시 누르면 바뀌는 것이 없으므로, 버튼 구역은 맨 끝에 돌아온다
  for (const section of [...SECTIONS.slice(1), SECTIONS[0]]) {
    await page.getByTestId(`gallery-section-${section}`).click();
    await expect(page.getByTestId(`gallery-${section}`)).toBeVisible();
    expect(new URL(page.url()).searchParams.get('section')).toBe(section);
  }
  await page.getByTestId('gallery-contrast').click();
  expect(new URL(page.url()).searchParams.get('contrast')).toBe('high');
  await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
});

test('모든 구역·두 대비에서 글자 없는 버튼이 없다 (4.6: 모든 버튼에 글자)', async ({ page }) => {
  for (const contrast of CONTRASTS) {
    for (const section of SECTIONS) {
      await openGallery(page, section, contrast);
      const where = `${section} · ${contrast}`;
      expect(await iconOnlyButtons(page), `${where}: 글자 없는 버튼`).toEqual([]);
      expect(await page.locator('button').count(), `${where}: 버튼이 있다`).toBeGreaterThan(3);
    }
  }
});

test('글자 크기와 대비가 기준을 넘는다: 학생용 30·7:1, 교사용 18·4.5:1 (4.4·4.5)', async ({ page }) => {
  for (const contrast of CONTRASTS) {
    for (const section of SECTIONS) {
      await openGallery(page, section, contrast);
      const where = `${section} · ${contrast}`;
      const text = await measureText(page);
      expect(text.violations, `${where}: 기준에 못 미치는 글자`).toEqual([]);
      expect(text.samples, `${where}: 잰 글자 수`).toBeGreaterThan(10);
      const color = await measureContrast(page);
      expect(color.violations, `${where}: 대비가 모자란 글자`).toEqual([]);
      expect(color.unmeasured, `${where}: 바탕을 재지 못한 글자(그라데이션·배경 그림)`).toBe(0);
      expect(color.measured, `${where}: 잰 글자 수`).toBeGreaterThan(10);
    }
  }
});

test('펼쳐진 대화상자·펼침 상자에서도 글자 크기와 대비가 맞다', async ({ page }) => {
  for (const contrast of CONTRASTS) {
    await openGallery(page, 'overlays', contrast);
    await page.getByTestId('demo-popover-trigger').click();
    await expect(page.getByTestId('demo-popover')).toBeVisible();
    await settle(page);
    expect((await measureText(page)).violations, `펼침 · ${contrast}: 글자 크기`).toEqual([]);
    expect((await measureContrast(page)).violations, `펼침 · ${contrast}: 대비`).toEqual([]);
    expect(await iconOnlyButtons(page), `펼침 · ${contrast}: 글자 없는 버튼`).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('demo-popover')).toHaveCount(0);

    await page.getByTestId('demo-dialog-open').click();
    await expect(page.getByTestId('gallery-dialog')).toBeVisible();
    await settle(page);
    expect((await measureText(page)).violations, `대화상자 · ${contrast}: 글자 크기`).toEqual([]);
    expect((await measureContrast(page)).violations, `대화상자 · ${contrast}: 대비`).toEqual([]);
    // 대화상자가 열리면 뒤의 화면은 화면 읽기 프로그램에서 가려지므로(aria-hidden) 대화상자 안의 버튼만 본다
    const labels = await page.getByTestId('gallery-dialog').locator('button').evaluateAll((els) => els.map((el) => (el as HTMLElement).innerText.trim()));
    expect(labels, `대화상자 · ${contrast}: 버튼 글자`).toEqual(['닫기']);
  }
});

test('고대비 토글: 테두리 2px → 3px, 되돌리면 2px (4.5: 고대비는 테두리·선을 굵게)', async ({ page }) => {
  await openGallery(page, 'buttons');
  const button = page.getByTestId('btn-normal-normal');
  const root = page.locator('html');
  const toggle = page.getByTestId('gallery-contrast');
  expect(await cssOf(root, '--border-w')).toBe('2px');
  expect(await cssOf(button, 'border-top-width')).toBe('2px');
  await expect(toggle).toHaveAttribute('aria-checked', 'false');

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect(root).toHaveAttribute('data-contrast', 'high');
  expect(await cssOf(root, '--border-w')).toBe('3px');
  expect(await cssOf(button, 'border-top-width')).toBe('3px');

  await toggle.click();
  await expect(root).toHaveAttribute('data-contrast', 'normal');
  expect(await cssOf(button, 'border-top-width')).toBe('2px');

  await openGallery(page, 'buttons', 'high'); // 주소로 처음부터 고대비
  await expect(page.getByTestId('gallery-contrast')).toHaveAttribute('aria-checked', 'true');
  expect(await cssOf(page.getByTestId('btn-normal-normal'), 'border-top-width')).toBe('3px');
});

test('버튼 크기: 위 줄 56 · 아래 줄 96 · 그 밖은 높이 56 이상, 폭 88 이상 (4.6)', async ({ page }) => {
  await openGallery(page, 'buttons');
  const sizeOf = (id: string) => stageRectOf(page, page.getByTestId(id));
  near((await sizeOf('btn-size-header')).height, 56, 0.5, '위 줄 버튼 높이');
  near((await sizeOf('btn-size-footer')).height, 96, 0.5, '아래 줄 버튼 높이');
  for (const id of ['btn-size-regular', 'btn-size-min', 'btn-disclosure']) {
    const r = await sizeOf(id);
    expect(r.height, `${id} 높이`).toBeGreaterThanOrEqual(56 - 0.5);
    expect(r.width, `${id} 폭`).toBeGreaterThanOrEqual(88 - 0.5);
  }
  // 이 구역의 모든 버튼
  const all = await page.getByTestId('gallery-buttons').locator('button').evaluateAll((els) => els.map((el) => el.getAttribute('data-testid') ?? el.textContent));
  const u = await stageUnit(page);
  for (const [i, name] of all.entries()) {
    const r = await rectOf(page.getByTestId('gallery-buttons').locator('button').nth(i));
    expect(r.height / u.k, `${name} 높이`).toBeGreaterThanOrEqual(56 - 0.5);
    expect(r.width / u.k, `${name} 폭`).toBeGreaterThanOrEqual(88 - 0.5);
  }
  // 펼침 버튼은 글자 오른쪽에 아래 화살표가 붙는다
  await expect(page.getByTestId('btn-disclosure').locator('svg')).toHaveCount(1);
  // 글자 크기: 버튼 22, 아이콘 24
  expect(await cssOf(page.getByTestId('btn-normal-normal'), 'font-size')).toBe('22px');
  near((await stageRectOf(page, page.getByTestId('btn-normal-normal').locator('svg').first())).width, 24, 0.5, '버튼 아이콘');
});

test('버튼 모양: 마우스 올림은 6% 어두워지고(위 줄은 밝아짐), 누르면 1px 내려간다 (4.6)', async ({ page }) => {
  await openGallery(page, 'buttons');
  const bg = async (id: string) => parseRgb(await cssOf(page.getByTestId(id), 'background-color'));
  for (const tone of ['normal', 'primary', 'stop']) {
    const base = luminance(await bg(`btn-${tone}-normal`));
    const hover = luminance(await bg(`btn-${tone}-hover`));
    expect(hover, `${tone}: 마우스 올림이 더 어둡다`).toBeLessThan(base);
  }
  // 어두운 위 줄 바탕에서는 투명 → 옅게 밝아진다
  const darkBase = await cssOf(page.getByTestId('btn-dark-normal'), 'background-color');
  const darkHover = await cssOf(page.getByTestId('btn-dark-hover'), 'background-color');
  expect(darkHover, '위 줄 버튼: 마우스 올림에서 바탕이 생긴다').not.toBe(darkBase);

  const transformOf = async (id: string) => cssOf(page.getByTestId(id), 'transform');
  expect(await transformOf('btn-normal-normal')).toBe('none');
  expect(await transformOf('btn-normal-pressed')).toBe('matrix(1, 0, 0, 1, 0, 1)');

  // 실제 마우스로도 같은 일이 일어난다
  const live = page.getByTestId('btn-normal-normal');
  const before = parseRgb(await cssOf(live, 'background-color'));
  await live.hover();
  await settle(page);
  expect(luminance(parseRgb(await cssOf(live, 'background-color'))), '실제 마우스 올림').toBeLessThan(luminance(before));
  await page.mouse.move(0, 0);
});

test('활동 버튼: 두 줄, 높이 96, 이름 28(좁은 배치 26)·상태 줄 20, 지금 활동이면 primary (4.6·6.1)', async ({ page }) => {
  await openGallery(page, 'activity');
  const u = await stageUnit(page);
  const primary = await tokenRgb(page, '--primary');
  const white = await tokenRgb(page, '--header-ink');
  const idle = page.getByTestId('demo-act-hands-idle');

  for (const state of ['idle', 'current', 'running', 'paused']) {
    const button = page.getByTestId(`demo-act-hands-${state}`);
    await expect(button, state).toHaveAttribute('data-state', state);
    near((await stageRectOf(page, button)).height, 96, 0.5, `${state} 높이`);
    const bg = parseRgb(await cssOf(button, 'background-color'));
    const fg = parseRgb(await cssOf(button, 'color'));
    if (state === 'idle') {
      expect(bg, 'idle 바탕은 primary가 아니다').not.toEqual(primary);
    } else {
      expect(bg, `${state}: 지금 활동은 primary 바탕`).toEqual(primary);
      expect(fg, `${state}: 흰 글자`).toEqual(white);
      expect(contrastRatio(fg, bg), `${state}: 대비`).toBeGreaterThanOrEqual(4.5);
    }
    // 두 줄: 이름 줄 아래에 상태 줄
    const [name, line] = [button.locator('> span').nth(0), button.locator('> span').nth(1)];
    const [a, b] = [await rectOf(name), await rectOf(line)];
    expect(b.y, `${state}: 상태 줄이 이름 줄 아래`).toBeGreaterThanOrEqual(a.bottom - 1);
    expect(await cssOf(name, 'font-size'), `${state}: 이름 글자`).toBe(u.layout === 'wide' ? '28px' : '26px');
    expect(await cssOf(line, 'font-size'), `${state}: 상태 줄 글자`).toBe('20px');
  }
  near((await stageRectOf(page, idle.locator('svg').first())).width, 26, 0.5, '활동 버튼 아이콘');
  // 상태 줄 문구는 부르는 쪽이 정한다(6.1): 같은 버튼에서 줄만 달라진다
  await expect(page.getByTestId('demo-act-hands-paused')).toContainText('이 마디 다시 시작');
  await expect(page.getByTestId('demo-act-hands-running')).toContainText('누르면 일시정지');
});

test('칩: 높이 72·모서리 36·글자 30, 고르면 체크가 붙고, 학생용 글자다 (4.6)', async ({ page }) => {
  await openGallery(page, 'choices');
  const chips = ['demo-chip-normal', 'demo-chip-selected', 'demo-chip-long', 'fit-chip-도', 'fit-chip-미'];
  for (const id of chips) {
    const chip = page.getByTestId(id);
    near((await stageRectOf(page, chip)).height, 72, 0.5, `${id} 높이`);
    expect(await cssOf(chip, 'border-top-left-radius'), `${id} 모서리`).toBe('36px');
    expect(await cssOf(chip.locator('span').last(), 'font-size'), `${id} 글자`).toBe('30px');
    await expect(chip, `${id}는 학생용 글자`).toHaveAttribute('data-audience', 'student');
  }
  // 고른 칩: aria-pressed + 체크 아이콘(색만으로 알리지 않는다)
  const selected = page.getByTestId('demo-chip-selected');
  await expect(selected).toHaveAttribute('aria-pressed', 'true');
  await expect(selected.locator('svg')).toHaveCount(1);
  const plain = page.getByTestId('demo-chip-normal');
  await expect(plain).toHaveAttribute('aria-pressed', 'false');
  await expect(plain.locator('svg')).toHaveCount(0);
  // 학생용 글자는 ink만 쓴다
  const ink = await tokenRgb(page, '--ink');
  expect(parseRgb(await cssOf(selected, 'color')), '고른 칩 글자색').toEqual(ink);
  expect(parseRgb(await cssOf(plain, 'color')), '칩 글자색').toEqual(ink);
});

test('칩 다섯 개가 지금 패널 안쪽 폭(368) 한 줄에 들어간다 — 고른 칩이 체크만큼 넓어져도 (5.8)', async ({ page }) => {
  await openGallery(page, 'choices');
  const row = page.getByTestId('chip-fit');
  const notes = ['도', '레', '미', '파', '솔'];
  near((await stageRectOf(page, row)).width, 368, 0.5, '칩 줄 폭');
  for (const note of notes) {
    await page.getByTestId(`fit-chip-${note}`).click();
    await expect(page.getByTestId(`fit-chip-${note}`)).toHaveAttribute('aria-pressed', 'true');
    for (const other of notes.filter((n) => n !== note)) await expect(page.getByTestId(`fit-chip-${other}`)).toHaveAttribute('aria-pressed', 'false');
    const fit = await row.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth, right: el.getBoundingClientRect().right }));
    expect(fit.scroll, `${note} 고름: 줄이 넘치지 않는다`).toBeLessThanOrEqual(fit.client);
    const boxes = await Promise.all(notes.map((n) => rectOf(page.getByTestId(`fit-chip-${n}`))));
    const tops = boxes.map((b) => Math.round(b.y));
    expect(new Set(tops).size, `${note} 고름: 한 줄`).toBe(1);
    expect(Math.max(...boxes.map((b) => b.right)), `${note} 고름: 오른쪽 끝`).toBeLessThanOrEqual(fit.right + 0.5);
    for (let i = 1; i < boxes.length; i++) expect(boxes[i].x, `${note} 고름: 칩이 겹치지 않는다`).toBeGreaterThanOrEqual(boxes[i - 1].right - 0.5);
  }
});

test('토글: 스위치 폭 52, 켜지면 손잡이가 오른쪽·바탕이 accent, 클릭과 Space로 바뀐다 (4.6)', async ({ page }) => {
  await openGallery(page, 'choices');
  const track = (id: string) => page.getByTestId(id).locator('[aria-hidden="true"]').first();
  near((await stageRectOf(page, track('demo-toggle-off'))).width, 52, 0.5, '스위치 폭');

  const knobSide = async (id: string) => {
    const t = track(id);
    const knob = t.locator('> span');
    const [tr, kr] = [await rectOf(t), await rectOf(knob)];
    return kr.x + kr.width / 2 - (tr.x + tr.width / 2); // + 오른쪽, − 왼쪽
  };
  expect(await knobSide('demo-toggle-off'), '꺼짐: 손잡이가 왼쪽').toBeLessThan(0);
  expect(await knobSide('demo-toggle-on'), '켜짐: 손잡이가 오른쪽').toBeGreaterThan(0);
  await expect(page.getByTestId('demo-toggle-on')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('demo-toggle-off')).toHaveAttribute('aria-checked', 'false');
  const accent = await tokenRgb(page, '--accent');
  expect(parseRgb(await cssOf(track('demo-toggle-on'), 'background-color')), '켜짐 바탕').toEqual(accent);
  expect(parseRgb(await cssOf(track('demo-toggle-off'), 'background-color')), '꺼짐 바탕은 accent가 아니다').not.toEqual(accent);

  const live = page.getByTestId('toggle-live');
  await expect(live).toHaveAttribute('role', 'switch');
  const first = (await live.getAttribute('aria-checked')) === 'true';
  await live.click();
  await expect(live).toHaveAttribute('aria-checked', String(!first));
  await live.focus();
  await page.keyboard.press('Space');
  await expect(live).toHaveAttribute('aria-checked', String(first));
  await settle(page);
  near(await knobSide('toggle-live'), await knobSide(first ? 'demo-toggle-on' : 'demo-toggle-off'), 0.5, '되돌린 뒤 손잡이 자리(처음과 같은 쪽)');
});

test('고르기 묶음: 하나만 고르고 화살표 키로 옮기며, 고른 칸에 체크가 붙는다 (4.6)', async ({ page }) => {
  await openGallery(page, 'choices');
  const group = page.getByTestId('seg-motion');
  await expect(group).toHaveAttribute('role', 'radiogroup');
  const items = group.getByRole('radio');
  await expect(items).toHaveCount(3);
  await expect(group.locator('[aria-checked="true"]')).toHaveCount(1);
  const first = items.nth(0);
  await expect(first).toHaveAttribute('aria-checked', 'true');
  await expect(first.locator('svg')).toHaveCount(1);
  for (const i of [1, 2]) await expect(items.nth(i).locator('svg')).toHaveCount(0);

  await first.focus();
  // 사람이 누르듯 키를 잠깐 쥔다: Radix 라디오는 '화살표 키가 눌린 동안' 초점이 옮겨 가면 그 칸을 고르는데, 키를 0ms로 떼면 고르기 전에 키가 올라온다
  await page.keyboard.press('ArrowRight', { delay: 40 });
  await expect(items.nth(1)).toHaveAttribute('aria-checked', 'true');
  await expect(items.nth(1)).toBeFocused();
  await expect(group.locator('[aria-checked="true"]')).toHaveCount(1);
  await expect(items.nth(1).locator('svg')).toHaveCount(1);
  await expect(first.locator('svg')).toHaveCount(0);
  await items.nth(2).click();
  await expect(items.nth(2)).toHaveAttribute('aria-checked', 'true');

  // 칸 크기: 높이 56 이상, 폭 88 이상. 고른 칸은 accent 바탕 + 흰 글자
  const u = await stageUnit(page);
  for (let i = 0; i < 3; i++) {
    const r = await rectOf(items.nth(i));
    expect(r.height / u.k, `칸 ${i} 높이`).toBeGreaterThanOrEqual(56 - 0.5);
    expect(r.width / u.k, `칸 ${i} 폭`).toBeGreaterThanOrEqual(88 - 0.5);
  }
  await page.mouse.move(0, 0); // 방금 누른 칸 위에 마우스가 있으면 6% 어두운 '마우스 올림' 색이 된다
  await settle(page);
  expect(parseRgb(await cssOf(items.nth(2), 'background-color')), '고른 칸 바탕').toEqual(await tokenRgb(page, '--accent'));
  expect(parseRgb(await cssOf(items.nth(2), 'color')), '고른 칸 글자').toEqual(await tokenRgb(page, '--header-ink'));
  // 메모 패널의 관찰 네 칸은 글자 20
  expect(await cssOf(page.getByTestId('seg-observe').getByRole('radio').first(), 'font-size')).toBe('20px');
});

test('탭: 화살표 키·Home·End로 옮기고, 고른 탭은 굵은 글자이며 내용이 바뀐다 (5.10)', async ({ page }) => {
  await openGallery(page, 'overlays');
  const tabs = page.getByRole('tablist', { name: '설정 항목' }).getByRole('tab');
  await expect(tabs).toHaveCount(5);
  const ids = ['display', 'sound', 'input', 'instrument', 'data'];
  await expect(page.getByTestId('gallery-tab-display')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toContainText('대비, 모션 줄이기');

  await page.getByTestId('gallery-tab-display').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('gallery-tab-sound')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('gallery-tab-sound')).toBeFocused();
  await expect(page.getByRole('tabpanel')).toContainText('음량');
  await page.keyboard.press('End');
  await expect(page.getByTestId('gallery-tab-data')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight'); // 끝에서 처음으로
  await expect(page.getByTestId('gallery-tab-display')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Home');
  await expect(page.getByTestId('gallery-tab-display')).toBeFocused();

  const weight = async (id: string) => Number(await cssOf(page.getByTestId(`gallery-tab-${id}`), 'font-weight'));
  const selectedWeight = await weight('display');
  for (const id of ids.slice(1)) expect(selectedWeight, `고른 탭이 ${id}보다 굵다`).toBeGreaterThan(await weight(id));
  // 눌러서도 옮긴다
  await page.getByTestId('gallery-tab-instrument').click();
  await expect(page.getByTestId('gallery-tab-instrument')).toHaveAttribute('aria-selected', 'true');
  const u = await stageUnit(page);
  for (const id of ids) {
    const r = await rectOf(page.getByTestId(`gallery-tab-${id}`));
    expect(r.height / u.k, `${id} 탭 높이`).toBeGreaterThanOrEqual(56 - 0.5);
    expect(r.width / u.k, `${id} 탭 폭`).toBeGreaterThanOrEqual(88 - 0.5);
  }
});

test('알림: 위 줄 제목 자리 크기(34, 좁은 배치 28), 한 줄, aria-live=polite (4.9)', async ({ page }) => {
  await openGallery(page, 'overlays');
  const u = await stageUnit(page);
  const notice = page.getByTestId('notice');
  await expect(notice).toHaveAttribute('aria-live', 'polite');
  await expect(notice).toHaveAttribute('role', 'status');
  const size = u.layout === 'wide' ? 34 : 28;
  expect(await cssOf(notice, 'font-size')).toBe(`${size}px`);
  const r = await stageRectOf(page, notice);
  expect(r.height, '알림이 한 줄이다').toBeLessThan(size * 1.7);
  const strip = await notice.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(strip.scroll, '알림 글이 잘리지 않는다').toBeLessThanOrEqual(strip.client);
  // 위 줄(어두운 바탕) 위의 버튼 글자는 흰색
  const white = await tokenRgb(page, '--header-ink');
  expect(parseRgb(await cssOf(notice, 'color')), '알림 글자색').toEqual(white);
  expect(parseRgb(await cssOf(page.getByTestId('demo-header-contents'), 'color')), '위 줄 버튼 글자색').toEqual(white);
});

/** Tab 키로 차례로 가며, 초점을 받은 조작마다 계산된 모양을 모은다. 초점이 문서를 벗어나면 끝낸다. */
async function tabStops(page: Page, max = 100) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
  const stops: { index: number; id: string; control: boolean; dark: boolean; ring: { style: string; width: string; offset: string; color: string; bg: string } }[] = [];
  const seen = new Set<number>();
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body || el === document.documentElement) return null;
      const s = getComputedStyle(el);
      // 고리 둘레의 바탕: 위로 올라가며 처음 만나는 불투명한 배경색
      let bg = 'rgb(255, 255, 255)';
      for (let n = el.parentElement; n; n = n.parentElement) {
        const c = getComputedStyle(n).backgroundColor;
        const m = /^rgba?\(([^)]+)\)$/.exec(c);
        const parts = m ? m[1].split(/[,\s/]+/).filter(Boolean).map(Number) : [];
        if (parts.length >= 3 && (parts.length < 4 || parts[3] === 1)) {
          bg = c;
          break;
        }
      }
      return {
        index: [...document.querySelectorAll('*')].indexOf(el),
        id: el.getAttribute('data-testid') ?? `${el.getAttribute('role') ?? el.tagName.toLowerCase()}:${(el.textContent ?? '').trim().slice(0, 12)}`,
        control: el.matches('button, [role="radio"], [role="switch"], [role="tab"]'),
        dark: el.matches('[data-tone="dark"]'),
        ring: { style: s.outlineStyle, width: s.outlineWidth, offset: s.outlineOffset, color: s.outlineColor, bg },
      };
    });
    if (!stop || seen.has(stop.index)) break;
    seen.add(stop.index);
    stops.push(stop);
  }
  return stops;
}

test('포커스 고리: 키보드로 가는 모든 조작에 3px 실선·간격 2px가 보이고 바탕과 3:1 이상이다 — 위 줄 바탕에서는 focus-on-dark (4.6)', async ({ page }) => {
  for (const contrast of CONTRASTS) {
    for (const section of ['buttons', 'activity', 'choices', 'overlays'] as const) {
      await openGallery(page, section, contrast);
      const where = `${section} · ${contrast}`;
      const light = await tokenRgb(page, '--focus');
      const dark = await tokenRgb(page, '--focus-on-dark');
      const stops = await tabStops(page);
      expect(stops.filter((s) => s.control).length, `${where}: 키보드로 간 조작 수`).toBeGreaterThanOrEqual(5);
      for (const stop of stops.filter((s) => s.control)) {
        const label = `${where} · ${stop.id}`;
        expect(stop.ring.style, `${label}: 고리 모양`).toBe('solid');
        expect(stop.ring.width, `${label}: 고리 굵기`).toBe('3px');
        expect(stop.ring.offset, `${label}: 고리 간격`).toBe('2px');
        const color = parseRgb(stop.ring.color);
        expect(color, `${label}: 고리 색`).toEqual(stop.dark ? dark : light);
        expect(contrastRatio(color, parseRgb(stop.ring.bg)), `${label}: 고리와 바탕의 대비`).toBeGreaterThanOrEqual(3);
      }
    }
  }
});

test('포커스 고리를 억지로 보인 칸(data-demo-state=focus)도 같은 고리다 — 어두운 위 줄 바탕 포함', async ({ page }) => {
  const cases: Array<[Section, string[], boolean]> = [
    ['buttons', ['btn-normal-focus', 'btn-primary-focus', 'btn-stop-focus'], false],
    ['buttons', ['btn-dark-focus'], true],
    ['activity', ['demo-act-idle-focus', 'demo-act-current-focus'], false],
    ['choices', ['demo-chip-focus', 'demo-chip-selected-focus', 'demo-toggle-focus', 'demo-toggle-on-focus'], false],
  ];
  for (const contrast of CONTRASTS) {
    for (const [section, ids, onDark] of cases) {
      await openGallery(page, section, contrast);
      const expected = await tokenRgb(page, onDark ? '--focus-on-dark' : '--focus');
      for (const id of ids) {
        const el = page.getByTestId(id);
        expect(await cssOf(el, 'outline-style'), `${id} · ${contrast}`).toBe('solid');
        expect(await cssOf(el, 'outline-width'), `${id} · ${contrast}`).toBe('3px');
        expect(await cssOf(el, 'outline-offset'), `${id} · ${contrast}`).toBe('2px');
        expect(parseRgb(await cssOf(el, 'outline-color')), `${id} · ${contrast}: 고리 색`).toEqual(expected);
      }
    }
  }
  // 초점이 없는 보통 칸에는 고리가 없다
  await openGallery(page, 'buttons');
  expect(await cssOf(page.getByTestId('btn-normal-normal'), 'outline-style')).not.toBe('solid');
});

test('대화상자: 무대 안 (80, 60, W−160 × 960), 제목 30·본문 24, 닫기·Esc·바깥 누름, 초점이 돌아온다 (4.8·5.9)', async ({ page }) => {
  await openGallery(page, 'overlays');
  const opener = page.getByTestId('demo-dialog-open');
  const dialog = page.getByTestId('gallery-dialog');
  await expect(dialog).toHaveCount(0);

  await opener.click();
  await expect(dialog).toBeVisible();
  await settle(page);
  const u = await stageUnit(page);
  // 무대 안(자식)에 있고, 표의 자리·크기와 같다
  await expect(page.locator('[data-stage] [data-testid="gallery-dialog"]')).toHaveCount(1);
  const box = await stageRectOf(page, dialog);
  near(box.x, 80, 1, '대화상자 x');
  near(box.y, 60, 1, '대화상자 y');
  near(box.width, u.width - 160, 1, '대화상자 폭');
  near(box.height, 960, 1, '대화상자 높이');
  // 바탕 가림막은 무대 전체를 덮는다
  const overlay = await stageRectOf(page, page.locator('[data-stage] .ui-overlay'));
  near(overlay.x, 0, 1, '가림막 x');
  near(overlay.width, u.width, 1, '가림막 폭');
  near(overlay.height, 1080, 1, '가림막 높이');

  // 제목 30, 본문 24, 오른쪽 위 '닫기'
  const title = dialog.getByRole('heading', { name: '대화상자 예시' });
  expect(await cssOf(title, 'font-size')).toBe('30px');
  expect(await cssOf(dialog.locator('p').first(), 'font-size')).toBe('24px');
  const close = page.getByTestId('dialog-close');
  await expect(close).toHaveText('닫기');
  const [cr, tr] = [await stageRectOf(page, close), await stageRectOf(page, title)];
  expect(cr.x, '닫기가 제목 오른쪽').toBeGreaterThan(tr.right);
  expect(cr.right, '닫기가 대화상자 안').toBeLessThanOrEqual(box.right + 0.5);
  expect(cr.y, '닫기가 위쪽').toBeLessThan(box.y + 120);

  // 본문만 스크롤된다: 제목·닫기는 제자리
  const body = dialog.locator('[tabindex="0"]');
  const scroll = await body.evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight, overflowY: getComputedStyle(el).overflowY }));
  expect(scroll.scroll, '본문이 대화상자보다 길다').toBeGreaterThan(scroll.client + 100);
  expect(['auto', 'scroll']).toContain(scroll.overflowY);
  await body.focus();
  await page.keyboard.press('End');
  await expect.poll(() => body.evaluate((el) => el.scrollTop), '키보드로 본문이 내려간다').toBeGreaterThan(100);
  near((await stageRectOf(page, close)).y, cr.y, 0.5, '스크롤해도 닫기는 제자리');
  near((await stageRectOf(page, dialog)).height, 960, 1, '스크롤해도 대화상자 높이');

  // 초점은 대화상자 안에 갇힌다
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="gallery-dialog"]')), `Tab ${i + 1}번째 초점이 대화상자 안`).toBe(true);
  }

  // Esc로 닫으면 연 버튼으로 돌아온다
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  // 닫기 버튼으로
  await opener.click();
  await expect(dialog).toBeVisible();
  await close.click();
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  // 바깥(가림막)을 눌러서
  await opener.click();
  await expect(dialog).toBeVisible();
  const outside = await stageUnit(page);
  await page.mouse.click(outside.x + 20 * outside.k, outside.y + 20 * outside.k);
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('펼침 상자: 누른 버튼 바로 아래·왼쪽 맞춤, 화면 안, Esc·바깥 누름으로 닫힘, 안의 조작이 된다 (4.6·4.8)', async ({ page }) => {
  await openGallery(page, 'overlays');
  const trigger = page.getByTestId('demo-popover-trigger');
  const popover = page.getByTestId('demo-popover');
  await expect(popover).toHaveCount(0);
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');

  await trigger.click();
  await expect(popover).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await settle(page);
  const u = await stageUnit(page);
  await expect(page.locator('[data-stage] [data-testid="demo-popover"]')).toHaveCount(1);

  const [t, p] = [await rectOf(trigger), await rectOf(popover)];
  near((p.y - t.bottom) / u.k, 8, 3, '버튼과 상자 사이(무대 px)');
  near((p.x - t.x) / u.k, 0, 2, '왼쪽 맞춤(무대 px)');
  const win = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  expect(p.x, '상자가 화면 안(왼쪽)').toBeGreaterThanOrEqual(0);
  expect(p.y, '상자가 화면 안(위)').toBeGreaterThanOrEqual(0);
  expect(p.right, '상자가 화면 안(오른쪽)').toBeLessThanOrEqual(win.w);
  expect(p.bottom, '상자가 화면 안(아래)').toBeLessThanOrEqual(win.h);
  // 다른 것에 덮이지 않는다
  const covered = await popover.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !hit || !el.contains(hit);
  });
  expect(covered, '상자 가운데를 누르면 상자가 받는다').toBe(false);
  // 열리면 화살표가 위로 뒤집힌다
  expect(await cssOf(trigger.locator('svg').last(), 'transform')).not.toBe('none');

  // 안의 조작: 누르면 바뀌고 상자는 열려 있다
  await popover.getByRole('radio', { name: '70' }).click();
  await expect(popover.getByRole('radio', { name: '70' })).toHaveAttribute('aria-checked', 'true');
  const countIn = popover.getByRole('switch', { name: '예비박' });
  await expect(countIn).toHaveAttribute('aria-checked', 'true');
  await countIn.click();
  await expect(countIn).toHaveAttribute('aria-checked', 'false');
  await expect(popover).toBeVisible();

  // Esc로 닫으면 버튼에 초점이 돌아온다
  await page.keyboard.press('Escape');
  await expect(popover).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  // 바깥을 눌러서
  await trigger.click();
  await expect(popover).toBeVisible();
  await page.getByRole('heading', { name: '부품 모음' }).click();
  await expect(popover).toHaveCount(0);
});

const GLYPH_KIND = {
  gClef: 'clef',
  noteheadWhole: 'notehead',
  noteheadHalf: 'notehead',
  noteheadBlack: 'notehead',
  restWhole: 'rest',
  restHalf: 'rest',
  restQuarter: 'rest',
  timeSig3: 'time-signature',
  timeSig4: 'time-signature',
  accidentalSharp: 'accidental',
  augmentationDot: 'dot',
} as const;
type GlyphName = keyof typeof GLYPH_KIND;

/**
 * 기호 원점(기준선 자리)이 오선 가운데 줄에서 몇 칸 아래에 놓이는지(+ 아래, − 위). SMuFL 약속이고 설계서에는 없다.
 * 높은음자리표는 솔 줄(아래서 둘째 줄), 온쉼표는 위에서 둘째 줄에 매달리고, 박자표 숫자는 위·아래 절반의 가운데에 선다.
 */
const ORIGIN_LINE: Record<GlyphName, number> = {
  gClef: 1,
  noteheadWhole: 0,
  noteheadHalf: 0,
  noteheadBlack: 0,
  restWhole: -1,
  restHalf: 0,
  restQuarter: 0,
  timeSig3: -1,
  timeSig4: 1,
  accidentalSharp: 0,
  augmentationDot: -0.5,
};
const UNITS_PER_SPACE = 250; // 부록 F: 윤곽 단위 250 = 오선 한 칸

test('음악 기호 11개: 두 크기 모두 path로 그려지고 음악 기호 문자가 없으며, 상자·오선과 자리가 맞다 (C3 일부, 부록 F)', async ({ page }) => {
  const names = Object.keys(GLYPH_KIND) as GlyphName[];
  expect(Object.keys(GLYPHS).sort(), '기호 표의 이름').toEqual([...names].sort());

  for (const contrast of CONTRASTS) {
    await openGallery(page, 'glyphs', contrast);
    const where = `기호 · ${contrast}`;
    // 글자로 그린 기호가 없다
    const text = await page.getByTestId('gallery-glyphs').evaluate((el) => el.textContent ?? '');
    expect(MUSIC_GLYPH.test(text), `${where}: 음악 기호 문자`).toBe(false);
    expect(await page.locator('svg text').count(), `${where}: SVG <text>`).toBe(0);
    const symbols = await page.evaluate(() => [...document.querySelectorAll('[data-symbol]')].map((el) => el.tagName.toLowerCase()));
    expect(symbols.length, `${where}: 기호 수`).toBe(22);
    expect(new Set(symbols), `${where}: 모두 path`).toEqual(new Set(['path']));

    const data = await page.evaluate(() =>
      [...document.querySelectorAll('svg[data-testid^="glyph-"]')].map((svg) => {
        const rect = (el: Element | null) => {
          const r = el?.getBoundingClientRect();
          return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
        };
        const path = svg.querySelector('path[data-glyph]');
        const box = svg.querySelector('rect[data-box-for]');
        return {
          id: svg.getAttribute('data-testid') ?? '',
          paths: svg.querySelectorAll('path[data-glyph]').length,
          glyph: path?.getAttribute('data-glyph') ?? '',
          symbol: path?.getAttribute('data-symbol') ?? '',
          boxFor: box?.getAttribute('data-box-for') ?? '',
          path: rect(path),
          box: rect(box),
          lines: [...svg.querySelectorAll('line')].map((l) => {
            const r = l.getBoundingClientRect();
            return r.y + r.height / 2;
          }),
        };
      }),
    );
    expect(data.map((d) => d.id).sort(), `${where}: 그림 22장`).toEqual(names.flatMap((n) => [20, 16].map((s) => `glyph-${n}-${s}`)).sort());

    for (const d of data) {
      const [, name, spaceText] = /^glyph-(\w+)-(\d+)$/.exec(d.id)!;
      const glyph = name as GlyphName;
      const label = `${where} · ${d.id}`;
      expect(d.paths, `${label}: path 하나`).toBe(1);
      expect(d.glyph, `${label}: 이름`).toBe(glyph);
      expect(d.boxFor, `${label}: 상자의 주인`).toBe(glyph);
      expect(d.symbol, `${label}: 종류(data-symbol)`).toBe(GLYPH_KIND[glyph]);
      expect(d.lines.length, `${label}: 오선 다섯 줄`).toBe(5);

      // 오선에서 화면 크기를 읽는다: 한 칸 = 줄 사이, 배율 = 한 칸 ÷ 250
      const spaceScreen = (d.lines[4] - d.lines[0]) / 4;
      const s = spaceScreen / UNITS_PER_SPACE;
      const u = await stageUnit(page);
      near(spaceScreen / u.k, Number(spaceText), 0.1, `${label}: 오선 한 칸(무대 px)`);

      // 그려진 윤곽의 상자 = 부록 F의 box × 배율, 세로 자리 = 기준선 원점 + box
      const [x0, y0, x1, y1] = GLYPHS[glyph].box;
      const originY = d.lines[2] + ORIGIN_LINE[glyph] * spaceScreen;
      const path = d.path!;
      near(path.width, (x1 - x0) * s, 1, `${label}: 폭`);
      near(path.height, (y1 - y0) * s, 1, `${label}: 높이`);
      near(path.y, originY + y0 * s, 1, `${label}: 위 끝`);
      // 점선 상자(glyphBox)도 같은 자리다: 점선 굵기가 상자 크기에 1~2px 보태진다
      const box = d.box!;
      near(box.x, path.x, 1.6, `${label}: 상자 x`);
      near(box.y, path.y, 1.6, `${label}: 상자 y`);
      near(box.width, path.width, 2, `${label}: 상자 폭`);
      near(box.height, path.height, 2, `${label}: 상자 높이`);
    }
  }
});
