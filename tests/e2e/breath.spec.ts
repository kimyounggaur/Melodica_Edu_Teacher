import { expect, test, type Page } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { contrastRatio, type Rgb } from '../support/contrast';
import { settle } from '../support/drawing';
import { audioCounts, countAudio, resetOscillators } from '../support/audio';
import { clipped, controlCount, fitsInRegion, measureText, obscuredControls, regionOf, stageInfo } from '../support/inspect';
import { startSampling, stopSampling, type Snap } from '../support/playback';
import { openLesson } from '../support/screens';
import type { LessonId } from '../support/screenNames';

// 인수 테스트(설계서 N0-3): A1·A2·C1. 해당 화면을 완성한 PR이 tests/pending.json에서 번호를 지운다.
// 숨·박(N5-2)은 세 가지 모두 이 화면의 두 차시(3·4차시)에서 돈다.
screenAcceptance('breath');

// ──────────────────────────────────────────────────────────────────────────────────────────────
// 숨·박 차시(3·4차시) 시험 (설계서 5.4·5.6·5.7, 6.1, 원 설계서 15.3, N5-2). 네 가지 화면 크기 모두에서 돈다.
// 연습마다 기대하는 모양(막대 흐름·시작 표시·상태 글자)은 설계서 5.7의 설명과 곡 자료(content)에서 손으로 옮겨 적었다 —
// 판을 만드는 함수(boardModel)를 거울처럼 다시 쓰면 같이 틀리기 때문이다. 소리는 스피커로 듣지 않는다.
// ──────────────────────────────────────────────────────────────────────────────────────────────

type Flow = 'start' | 'continue' | 'none';
type Practice = {
  lesson: LessonId;
  id: string;
  label: string;
  /** 박 칸마다 소리 흐름 막대의 모양 */
  flows: Flow[];
  /** 소리 시작 표시(▲)가 있는 박 칸의 번호 */
  markers: number[];
  /** 상태 글자(왼쪽부터, 예비박 칸의 "준비"는 따로) */
  states: string[];
  /** 가만히 있을 때 음 정보 자리의 글 */
  idleInfo: string;
  instruction: string;
  /** 판 위에 적는 글(4차시 텅잉 연습만) */
  caption: string | null;
};

const BREATH_INSTRUCTION = '가볍게 준비한 뒤 일정한 숨을 보내세요. 불편하면 멈추고 쉬어요.';
/** 네 박 연습: 4박 내쉬고 4박 쉰다(두 마디) */
const LONG4: Flow[] = ['start', 'continue', 'continue', 'continue', 'none', 'none', 'none', 'none'];

const PRACTICES: Practice[] = [
  { lesson: 'L03', id: 'long2', label: '두 박', flows: ['start', 'continue', 'none', 'none'], markers: [0], states: ['내쉬기', '쉼'], idleInfo: '내쉬기 2박 · 쉼 2박', instruction: BREATH_INSTRUCTION, caption: null },
  { lesson: 'L03', id: 'long4', label: '네 박', flows: LONG4, markers: [0], states: ['내쉬기', '쉼'], idleInfo: '내쉬기 4박 · 쉼 4박', instruction: BREATH_INSTRUCTION, caption: null },
  {
    lesson: 'L04',
    id: 'tongue4',
    label: '네 번 텅잉',
    // 같은 도를 건반을 누른 채 네 번: 이어진 막대 하나 위에 ▲ 네 개, 상태 글자는 한 번
    flows: ['start', 'continue', 'continue', 'continue'],
    markers: [0, 1, 2, 3],
    states: ['내쉬기'],
    idleInfo: '내쉬기 4박',
    instruction: '도 건반을 유지한 채 부드러운 혀의 움직임으로 네 번 시작해요.',
    caption: '도 건반을 누른 채',
  },
  {
    lesson: 'L04',
    id: 'rest4',
    label: '소리 둘 쉼 둘',
    // 소리 둘은 따로 시작하는 두 막대(각각 상태 글자), 쉼 둘은 막대 없이 박 칸만
    flows: ['start', 'start', 'none', 'none'],
    markers: [0, 1],
    states: ['내쉬기', '내쉬기', '쉼'],
    idleInfo: '내쉬기 2박 · 쉼 2박',
    instruction: '소리 둘, 쉼 둘. 쉬는 박에도 마음속으로 박을 세요.',
    caption: null,
  },
  { lesson: 'L04', id: 'long4', label: '네 박', flows: LONG4, markers: [0], states: ['내쉬기', '쉼'], idleInfo: '내쉬기 4박 · 쉼 4박', instruction: '한 음을 네 박 동안 고르게 불고 멈춰요.', caption: null },
  {
    lesson: 'L04',
    id: 'tie-demo',
    label: '붙임줄',
    // 붙임줄: 이어진 막대 2칸에 시작 표시는 하나(둘째 음은 다시 시작하지 않는다)
    flows: ['start', 'continue', 'none', 'none'],
    markers: [0],
    states: ['내쉬기', '쉼'],
    idleInfo: '내쉬기 2박 · 쉼 2박',
    instruction: '같은 높이의 붙임줄은 소리를 다시 시작하지 않고 이어요.',
    caption: null,
  },
];
const practiceOf = (id: string, lesson: LessonId): Practice => {
  const found = PRACTICES.find((p) => p.id === id && p.lesson === lesson);
  if (!found) throw new Error(`연습 ${lesson} ${id} 를 표에서 못 찾았습니다`);
  return found;
};

const seedSettings = (state: Record<string, unknown>) => (page: Page) =>
  page.addInitScript((s) => localStorage.setItem('melodica.v2.settings', JSON.stringify({ state: s, version: 2 })), state);

const practiceChip = (page: Page, id: string) => page.getByTestId(`practice-${id}`);

/** 차시를 열고, 그 연습을 골라서 판이 자리 잡을 때까지 기다린다 */
async function openBreath(page: Page, practice: Practice) {
  await openLesson(page, practice.lesson);
  await expect(page.getByTestId('board')).toBeVisible();
  const chip = practiceChip(page, practice.id);
  if ((await chip.getAttribute('aria-pressed')) !== 'true') await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await settle(page);
}

/** 시범 듣기를 끝까지 재생하고, 그 동안의 화면 표본을 돌려준다 */
async function playThrough(page: Page): Promise<Snap[]> {
  await startSampling(page);
  const act = page.getByTestId('act-listen');
  await act.click();
  await expect(act).toHaveAttribute('data-state', 'running');
  await expect(act).toHaveAttribute('data-state', 'current', { timeout: 20_000 });
  return stopSampling(page);
}

// ── 판의 내용 ──────────────────────────────────────────────────────────────────────────────────

type BoardDom = {
  beats: string[];
  ready: string[];
  flows: string[];
  markers: boolean[];
  arrows: boolean[];
  states: string[];
  stateTexts: string[];
  caption: string | null;
  nameCells: number;
};

/** 판의 DOM 에서 읽은 값: 박 번호·예비박 칸·막대 흐름·▲·상태 글자·판 위 글·악보의 이름 칸 수 */
const readBoard = (page: Page): Promise<BoardDom> =>
  page.evaluate(() => {
    const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
    const cells = all('[data-testid^="board-cell-"]');
    return {
      beats: all('[data-testid^="board-beat-"]').map((el) => el.textContent?.trim() ?? ''),
      ready: all('[data-testid^="board-ready-"]').map((el) => el.textContent?.trim() ?? ''),
      flows: cells.map((el) => el.dataset.flow ?? ''),
      markers: cells.map((el) => el.dataset.marker === 'true'),
      arrows: cells.map((el) => el.querySelector('svg') !== null),
      states: all('[data-testid^="board-state-"]').map((el) => el.dataset.label ?? ''),
      stateTexts: all('[data-testid^="board-state-"]').map((el) => el.textContent?.trim() ?? ''),
      caption: document.querySelector('[data-testid="board-caption"]')?.textContent?.trim() ?? null,
      nameCells: all('[data-testid^="name-cell-"]').length,
    };
  });

test('판은 연습마다 박 칸·막대·시작 표시(▲)·상태 글자·판 위 글·수행 지시가 곡 그대로이고, 악보의 이름 칸과 칸 수가 같다 (5.7)', async ({ page }) => {
  for (const p of PRACTICES) {
    await openBreath(page, p);
    const where = `${p.lesson} ${p.label}`;
    const dom = await readBoard(page);
    expect(dom.flows, `${where}: 막대 흐름`).toEqual(p.flows);
    expect(dom.markers.flatMap((m, i) => (m ? [i] : [])), `${where}: ▲가 있는 칸`).toEqual(p.markers);
    expect(dom.arrows, `${where}: ▲ 그림은 시작 표시가 있는 칸에만`).toEqual(dom.markers);
    expect(dom.beats, `${where}: 박 번호(한 마디 4박, 마디마다 1부터)`).toEqual(p.flows.map((_, i) => String((i % 4) + 1)));
    expect(dom.ready, `${where}: 예비박 칸의 번호(거꾸로 센 수)`).toEqual(['4', '3', '2', '1']);
    expect(dom.states, `${where}: 상태 글자(예비박 칸은 "준비")`).toEqual(['준비', ...p.states]);
    expect(dom.stateTexts, `${where}: 상태 글자의 글`).toEqual(dom.states);
    expect(dom.caption, `${where}: 판 위의 글`).toBe(p.caption);
    expect(dom.nameCells, `${where}: 악보의 이름 칸 수 = 판의 박 칸 수`).toBe(p.flows.length);
    await expect(page.getByTestId('now-instruction'), `${where}: 수행 지시`).toHaveText(p.instruction);
  }
});

test('예비박 설정이 꺼져 있으면 판에서 "준비" 칸이 빠진다 (예비박 칸은 설정을 따른다)', async ({ page }) => {
  const p = practiceOf('long2', 'L03');
  await seedSettings({ countIn: false })(page);
  await openBreath(page, p);
  const dom = await readBoard(page);
  expect(dom.ready, '예비박 칸').toEqual([]);
  expect(dom.states, '상태 글자').toEqual(p.states);
  expect(dom.flows, '곡의 칸은 그대로').toEqual(p.flows);
});

// ── 판의 크기와 놓임 ───────────────────────────────────────────────────────────────────────────

type G = { x: number; y: number; width: number; height: number };
type Geometry = {
  board: G;
  header: G;
  title: G;
  legend: G;
  ready: G[];
  beats: G[];
  cells: G[];
  bars: Array<G | null>;
  marks: Array<G | null>;
  states: Array<{ text: string; box: G }>;
  caption: G | null;
};

/** 판의 요소들의 상자(무대 단위: 화면 px ÷ 배율) */
const readGeometry = (page: Page): Promise<Geometry> =>
  page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('[data-stage]');
    if (!stage) throw new Error('[data-stage]가 없습니다');
    const origin = stage.getBoundingClientRect();
    const scale = Number(stage.dataset.scale);
    const box = (el: Element): G => {
      const r = el.getBoundingClientRect();
      return { x: (r.x - origin.x) / scale, y: (r.y - origin.y) / scale, width: r.width / scale, height: r.height / scale };
    };
    const one = (id: string): G => {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (!el) throw new Error(`${id} 가 없습니다`);
      return box(el);
    };
    const all = (selector: string) => [...document.querySelectorAll(selector)];
    const maybe = (selector: string) => {
      const el = document.querySelector(selector);
      return el ? box(el) : null;
    };
    const cells = all('[data-testid^="board-cell-"]');
    return {
      board: one('board'),
      header: one('board-header'),
      title: one('board-title'),
      legend: one('board-legend'),
      ready: all('[data-testid^="board-ready-"]').map(box),
      beats: all('[data-testid^="board-beat-"]').map(box),
      cells: cells.map(box),
      bars: cells.map((_, i) => maybe(`[data-testid="board-bar-${i}"]`)),
      marks: cells.map((_, i) => maybe(`[data-testid="board-marker-${i}"]`)),
      states: all('[data-testid^="board-state-"]').map((el) => ({ text: el.textContent?.trim() ?? '', box: box(el) })),
      caption: maybe('[data-testid="board-caption"]'),
    };
  });

const TOL = 1.5;
const right = (b: G) => b.x + b.width;
const bottom = (b: G) => b.y + b.height;
const round = (n: number) => Math.round(n * 10) / 10;

/** 연습이 이어진 소리 묶음으로 나뉘는 자리: [처음 칸, 칸 수]. 소리는 "start" 에서 새로 시작해 "continue" 로 이어지고, 쉼은 이어서 한 묶음이다 */
function segmentSpans(flows: Flow[]): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  flows.forEach((flow, i) => {
    const last = spans[spans.length - 1];
    const joins = flow === 'continue' || (flow === 'none' && flows[i - 1] === 'none');
    if (last && joins) last[1] += 1;
    else spans.push([i, 1]);
  });
  return spans;
}

/** 판의 놓임: 칸·예비박 칸·막대·▲·상태 글자·판 위 글·머리말이 설계(5.7)대로 놓였는가 (무대 단위, 오차 1.5) */
function expectGeometry(g: Geometry, p: Practice, where: string): void {
  const near = (actual: number, expected: number, what: string, tol = TOL) =>
    expect(Math.abs(actual - expected), `${where}: ${what} (${round(actual)} ≠ ${round(expected)})`).toBeLessThanOrEqual(tol);
  const first = g.cells[0];

  // 곡의 칸: 같은 폭(200 이하)으로 빈틈없이 이어진다
  expect(first.width, `${where}: 칸 폭 상한 200`).toBeLessThanOrEqual(200 + TOL);
  g.cells.forEach((c, i) => {
    near(c.width, first.width, `칸 ${i} 폭`);
    near(c.y, first.y, `칸 ${i} 세로 자리`);
    if (i > 0) near(c.x, right(g.cells[i - 1]), `칸 ${i} 이 앞 칸에 맞붙음`);
  });
  // 예비박 칸: 곡의 칸의 0.6배 폭으로 앞에 놓이고, 곡의 칸과는 24 떨어져 있다
  g.ready.forEach((r, i) => {
    near(r.width, first.width * 0.6, `예비박 칸 ${i} 폭`);
    if (i > 0) near(r.x, right(g.ready[i - 1]), `예비박 칸 ${i} 이 앞 칸에 맞붙음`);
  });
  if (g.ready.length > 0) near(first.x - right(g.ready[g.ready.length - 1]), 24, '예비박 칸과 곡의 칸 사이');
  // 모두 판 상자 안
  const all = [...g.ready, ...g.cells];
  expect(Math.min(...all.map((b) => b.x)), `${where}: 판 왼쪽 안`).toBeGreaterThanOrEqual(g.board.x - TOL);
  expect(Math.max(...all.map(right)), `${where}: 판 오른쪽 안`).toBeLessThanOrEqual(right(g.board) + TOL);

  // 막대(두께 96, 칸 세로 가운데). 시작하는 칸은 왼쪽을 8 비우고 둥글게, 이어짐이 끝나는 칸은 오른쪽을 8 비운다. 이어진 칸끼리는 틈이 없다
  p.flows.forEach((flow, i) => {
    const bar = g.bars[i];
    const cell = g.cells[i];
    if (flow === 'none') {
      expect(bar, `${where}: 쉼 칸 ${i} 에는 막대가 없다`).toBeNull();
      expect(g.marks[i], `${where}: 쉼 칸 ${i} 에는 ▲가 없다`).toBeNull();
      return;
    }
    if (!bar) throw new Error(`${where}: 칸 ${i} 에 막대가 없습니다`);
    near(bar.height, 96, `막대 ${i} 두께`);
    near(bar.y + bar.height / 2, cell.y + cell.height / 2, `막대 ${i} 세로 가운데`);
    near(bar.x, flow === 'start' ? cell.x + 8 : cell.x, `막대 ${i} 왼쪽`);
    const ends = p.flows[i + 1] !== 'continue';
    near(right(bar), ends ? right(cell) - 8 : right(cell) + 1, `막대 ${i} 오른쪽`);
    // ▲ 는 막대 안에 있다
    const mark = g.marks[i];
    if (p.markers.includes(i)) {
      if (!mark) throw new Error(`${where}: 칸 ${i} 에 ▲가 없습니다`);
      near(mark.width, 32, `▲ ${i} 폭`);
      near(mark.height, 28, `▲ ${i} 높이`);
      expect(mark.x, `${where}: ▲ ${i} 이 막대 왼쪽 안`).toBeGreaterThanOrEqual(bar.x - 0.6);
      expect(right(mark), `${where}: ▲ ${i} 이 막대 오른쪽 안`).toBeLessThanOrEqual(right(bar) + 0.6);
      expect(mark.y, `${where}: ▲ ${i} 이 막대 위쪽 안`).toBeGreaterThanOrEqual(bar.y - 0.6);
      expect(bottom(mark), `${where}: ▲ ${i} 이 막대 아래쪽 안`).toBeLessThanOrEqual(bottom(bar) + 0.6);
    } else {
      expect(mark, `${where}: ▲ 는 소리가 시작하는 칸에만(${i})`).toBeNull();
    }
    // 따로 시작하는 두 소리는 막대 사이가 벌어져 두 소리로 보인다
    if (p.flows[i + 1] === 'start') {
      const next = g.bars[i + 1];
      expect(next && next.x - right(bar), `${where}: 막대 ${i} 과 ${i + 1} 사이의 틈`).toBeGreaterThanOrEqual(12);
    }
  });

  // 상태 글자: 이어진 묶음마다 하나, 묶음의 가운데, 막대 줄 아래, 서로 겹치지 않는다. 예비박 칸의 "준비" 가 맨 앞
  const spans = segmentSpans(p.flows);
  expect(g.states.map((s) => s.text), `${where}: 상태 글자`).toEqual(['준비', ...p.states]);
  const columns: G[][] = [g.ready, ...spans.map(([from, count]) => g.cells.slice(from, from + count))];
  g.states.forEach((state, i) => {
    const span = columns[i];
    const from = Math.min(...span.map((b) => b.x));
    const to = Math.max(...span.map(right));
    near(state.box.x + state.box.width / 2, (from + to) / 2, `상태 글자 "${state.text}"(${i}) 가운데`, 2);
    near(state.box.width, to - from, `상태 글자 "${state.text}"(${i}) 폭 = 묶음 폭`, 2);
    expect(state.box.y, `${where}: 상태 글자 ${i} 는 막대 줄 아래`).toBeGreaterThanOrEqual(bottom(first) - 0.6);
    if (i > 0) expect(state.box.x, `${where}: 상태 글자 ${i - 1} 과 ${i} 이 겹침`).toBeGreaterThanOrEqual(right(g.states[i - 1].box) - 0.6);
  });

  // 판 위의 글(4차시 텅잉): 곡의 칸들 위 가운데, 박 번호 줄과 머리말 사이에 있다
  if (p.caption === null) {
    expect(g.caption, `${where}: 판 위에 글이 없다`).toBeNull();
  } else {
    if (!g.caption) throw new Error(`${where}: 판 위의 글이 없습니다`);
    near(g.caption.x + g.caption.width / 2, first.x + (right(g.cells[g.cells.length - 1]) - first.x) / 2, '판 위의 글 가운데', 2);
    expect(bottom(g.caption), `${where}: 판 위의 글이 박 번호 줄보다 위`).toBeLessThanOrEqual(g.beats[0].y - 8);
    expect(g.caption.y, `${where}: 판 위의 글이 머리말 아래`).toBeGreaterThanOrEqual(bottom(g.header) + 4);
  }

  // 머리말: 제목과 범례가 겹치지 않고 머리말 안에 있다
  expect(right(g.title), `${where}: 제목과 범례 사이`).toBeLessThanOrEqual(g.legend.x - 8);
  for (const part of [g.title, g.legend]) {
    expect(part.x, `${where}: 머리말 왼쪽 안`).toBeGreaterThanOrEqual(g.header.x - 1);
    expect(right(part), `${where}: 머리말 오른쪽 안`).toBeLessThanOrEqual(right(g.header) + 1);
    expect(bottom(part), `${where}: 머리말 아래쪽 안`).toBeLessThanOrEqual(bottom(g.header) + 1);
  }
}

/** 요소들의 글자 크기(무대 단위: 계산된 글자 크기. 무대는 배율로 줄일 뿐 글자 크기 값은 그대로다) */
const fontSizes = (page: Page, selector: string): Promise<number[]> =>
  page.evaluate((sel) => [...document.querySelectorAll(sel)].map((el) => parseFloat(getComputedStyle(el).fontSize)), selector);

/** 악보 카드 머리말: 연습 고르기가 머리말 안에서 이름과 겹치지 않고, 버튼 글자가 넘치지 않으며 버튼끼리 겹치지 않는가 */
function pickerProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const header = get('score-header');
    const title = get('score-title');
    const picker = get('practice-picker');
    if (!header || !title || !picker) return ['score-header · score-title · practice-picker 중 없는 것이 있습니다'];
    const scale = Number(document.querySelector<HTMLElement>('[data-stage]')?.dataset.scale ?? 1);
    const h = header.getBoundingClientRect();
    const t = title.getBoundingClientRect();
    const p = picker.getBoundingClientRect();
    if (p.left < h.left - 1 || p.right > h.right + 1 || p.top < h.top - 1 || p.bottom > h.bottom + 1) out.push('연습 고르기가 머리말 밖으로 나감');
    if (t.right > p.left - 8 * scale) out.push('이름과 연습 고르기 사이가 8 미만이거나 겹침');
    if (title.scrollWidth > title.clientWidth + 1) out.push('이름 글자가 잘림');
    const chips = [...picker.querySelectorAll<HTMLElement>('button')];
    chips.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const name = el.textContent?.trim() ?? '';
      if (el.scrollWidth > el.clientWidth + 1) out.push(`"${name}" 글자가 버튼 밖으로 넘침`);
      if (r.width / scale < 88 - 1) out.push(`"${name}" 폭 ${Math.round(r.width / scale)} (88 이상이어야 함)`);
      if (r.top < h.top - 1 || r.bottom > h.bottom + 1) out.push(`"${name}" 이 머리말 위아래 밖으로 나감`);
      if (i > 0 && r.left < chips[i - 1].getBoundingClientRect().right - 1) out.push(`"${name}" 이 앞 버튼과 겹침`);
    });
    return out;
  });
}

test('모든 연습에서 판·머리말·연습 고르기가 잘리거나 겹치지 않고, 칸·막대·▲·상태 글자가 설계대로 놓이며 글자가 기준 이상이다 (4.4·5.4·5.7)', async ({ page }) => {
  for (const p of PRACTICES) {
    await openBreath(page, p);
    const where = `${p.lesson} ${p.label}`;
    const { layout: stageLayout } = await stageInfo(page);
    expect(await clipped(page), `${where}: 잘림`).toEqual([]);
    expect((await measureText(page)).violations, `${where}: 글자 크기`).toEqual([]);
    expect(await obscuredControls(page), `${where}: 가려진 조작`).toEqual([]);
    expect(await controlCount(page), `${where}: 조작 수`).toBeLessThanOrEqual(24);
    const board = await fitsInRegion(page, 'board');
    expect(board.ok, `${where}: ${board.why}`).toBe(true);
    expect(await pickerProblems(page), `${where}: 연습 고르기`).toEqual([]);
    expectGeometry(await readGeometry(page), p, where);

    // 글자 크기(4.4): 박 번호 30, 상태 글자·판 위의 글 34(좁은 배치 30), 지금 패널의 큰 숨 상태 96(좁은 배치의 정보 띠 72)
    const stateSize = stageLayout === 'wide' ? 34 : 30;
    for (const size of await fontSizes(page, '[data-testid^="board-beat-"], [data-testid^="board-ready-"]')) expect(size, `${where}: 박 번호`).toBe(30);
    for (const size of await fontSizes(page, '[data-testid^="board-state-"], [data-testid="board-caption"]')) expect(size, `${where}: 상태 글자`).toBe(stateSize);
    expect(await fontSizes(page, '[data-testid="now-note"]'), `${where}: 큰 숨 상태`).toEqual([stageLayout === 'wide' ? 96 : 72]);
  }
});

// ── 연습 고르기 ────────────────────────────────────────────────────────────────────────────────

test('연습 고르기: 3차시 두 개·4차시 네 개가 악보 카드 머리말에 놓이고, 처음에는 첫 연습이 골라져 있다 (5.4)', async ({ page }) => {
  const names: Record<string, string[]> = {
    L03: ['두 박', '네 박'],
    L04: ['네 번 텅잉', '소리 둘 쉼 둘', '네 박', '붙임줄'],
  };
  for (const [lesson, labels] of Object.entries(names)) {
    await openLesson(page, lesson as LessonId);
    await expect(page.getByTestId('board')).toBeVisible();
    const buttons = page.getByTestId('practice-picker').getByRole('button');
    await expect(buttons, `${lesson} 연습 글자`).toHaveText(labels);
    for (const [index, button] of (await buttons.all()).entries()) {
      await expect(button, `${lesson} ${labels[index]}`).toHaveAttribute('aria-pressed', index === 0 ? 'true' : 'false');
    }
    expect(await regionOf(page, 'practice-picker'), `${lesson} 연습 고르기가 놓인 영역`).toBe('score');
    // 판과 같은 곡 자료의 연습 목록이다: 모든 연습이 표에 있다
    const ids = await buttons.evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')?.replace('practice-', '') ?? ''));
    expect(ids, `${lesson} 연습 번호`).toEqual(PRACTICES.filter((p) => p.lesson === lesson).map((p) => p.id));
  }
});

test('연습을 고르면 소리가 나지 않는다 — 고르기는 가리키기일 뿐이다', async ({ page }) => {
  await countAudio(page);
  await openLesson(page, 'L04');
  await expect(page.getByTestId('board')).toBeVisible();
  await page.waitForTimeout(250);
  await resetOscillators(page);
  for (const id of ['rest4', 'long4', 'tie-demo', 'tongue4']) await practiceChip(page, id).click();
  await page.waitForTimeout(250);
  expect((await audioCounts(page)).oscillators, '연습을 네 번 고른 뒤 발음 수').toBe(0);
});

test('재생 중에 연습을 고르면 멈추고 그 연습으로 바뀐다 (6.1: 연습을 바꾸면 정지 후 적용)', async ({ page }) => {
  await openBreath(page, practiceOf('tongue4', 'L04'));
  const listen = page.getByTestId('act-listen');
  await listen.click();
  await expect(listen).toHaveAttribute('data-state', 'running');
  await practiceChip(page, 'rest4').click();
  await expect(listen).toHaveAttribute('data-state', 'current');
  await expect(page.getByTestId('now-note')).toHaveAttribute('data-kind', 'idle');
  await expect(practiceChip(page, 'rest4')).toHaveAttribute('aria-pressed', 'true');
  await expect(practiceChip(page, 'tongue4')).toHaveAttribute('aria-pressed', 'false');
  expect((await readBoard(page)).flows).toEqual(practiceOf('rest4', 'L04').flows);
  await expect(page.getByTestId('board').locator('[data-current="true"]'), '멈춘 뒤 판에는 지금 칸이 없다').toHaveCount(0);
});

test('고른 연습은 차시마다 저장돼서 새로 열어도 남고, 다른 차시에는 영향이 없다', async ({ page }) => {
  const tie = practiceOf('tie-demo', 'L04');
  await openBreath(page, tie);
  await page.reload();
  await expect(practiceChip(page, 'tie-demo')).toHaveAttribute('aria-pressed', 'true');
  expect((await readBoard(page)).flows).toEqual(tie.flows);
  await expect(page.getByTestId('now-instruction')).toHaveText(tie.instruction);
  await openLesson(page, 'L03');
  await expect(practiceChip(page, 'long2')).toHaveAttribute('aria-pressed', 'true'); // 3차시는 첫 연습 그대로
  await openLesson(page, 'L04');
  await expect(practiceChip(page, 'tie-demo')).toHaveAttribute('aria-pressed', 'true');
});

// ── 지금 패널 ──────────────────────────────────────────────────────────────────────────────────

test('지금 패널: 소제목 "지금 숨", 큰 자리는 숨 상태(가만히 있을 때 "준비"), 음 정보는 내쉬기·쉼 박 수 — 음 칩·가리기 토글·건반은 없다 (5.6·5.7)', async ({ page }) => {
  for (const [lesson, expected] of [['L03', 16], ['L04', 18]] as const) {
    await openLesson(page, lesson);
    await expect(page.getByTestId('board')).toBeVisible();
    const { layout } = await stageInfo(page);
    const note = page.getByTestId('now-note');
    await expect(note, `${lesson} 큰 자리`).toHaveText('준비');
    await expect(note).toHaveAttribute('data-kind', 'idle');
    await expect(page.getByTestId('now-info'), `${lesson} 음 정보`).toHaveText(PRACTICES.find((p) => p.lesson === lesson)?.idleInfo ?? '');
    // 소제목은 넓은 배치의 지금 패널에만 있다(정보 띠에는 소제목 자리가 없다)
    await expect(page.getByText('지금 숨', { exact: true }), `${lesson} 소제목`).toHaveCount(layout === 'wide' ? 1 : 0);
    await expect(page.getByText('지금 배우는 음', { exact: true })).toHaveCount(0);

    expect(await controlCount(page), `${lesson} 조작 수(5.7 표)`).toBe(expected);
    await expect(page.locator('[data-key]'), `${lesson} 건반`).toHaveCount(0);
    await expect(page.locator('[role="switch"]'), `${lesson} 가리기 토글`).toHaveCount(0);
    for (const id of ['note-chips', 'chip-row', 'keyboard-header', 'octave', 'position-toggle']) {
      await expect(page.getByTestId(id), `${lesson} ${id}`).toHaveCount(0);
    }
  }
});

test('계이름 가리기가 켜진 채 열어도 숨 차시에서는 악보의 이름 칸이 글자를 보인다 (풀 수 없는 상태를 막는다)', async ({ page }) => {
  await seedSettings({ showNames: false })(page);
  await openLesson(page, 'L03');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('name-cell-0')).toHaveText('도');
  await expect(page.getByTestId('name-cell-0')).not.toHaveAttribute('data-hidden', /.*/);
});

test('재생 중 큰 글자 "내쉬기"·"쉼"은 지금 패널(정보 띠) 안에 들어가 잘리지 않고, 크기는 96(좁은 배치 72)이다 (5.7)', async ({ page }) => {
  await seedSettings({ bpm: 120, countIn: false })(page);
  await openBreath(page, practiceOf('rest4', 'L04'));
  const { layout } = await stageInfo(page);
  const big = page.getByTestId('now-note');
  await page.getByTestId('act-listen').click();
  for (const word of ['내쉬기', '쉼']) {
    await expect(big).toHaveText(word, { timeout: 4_000 });
    expect(await clipped(page), `"${word}" 잘림`).toEqual([]);
    expect(await fontSizes(page, '[data-testid="now-note"]'), `"${word}" 크기`).toEqual([layout === 'wide' ? 96 : 72]);
    expect((await measureText(page)).violations, `"${word}" 글자 크기`).toEqual([]);
    await expect(big, `"${word}" 가 재는 사이에 바뀌지 않았다`).toHaveText(word);
  }
});

// ── 재생을 따라가는 판 ─────────────────────────────────────────────────────────────────────────

for (const p of PRACTICES) {
  test(`${p.lesson} ${p.label}: 재생하면 판의 지금 칸이 "준비" 4·3·2·1 → 박 1…${p.flows.length} 차례로 가고, 큰 글자·음 정보·악보 이름 칸이 같은 박을 말한다 (5.7, 6.8)`, async ({ page }) => {
    await seedSettings({ bpm: 120 })(page);
    await openBreath(page, p);
    const samples = await playThrough(page);
    expect(samples.length, '표본이 모였다').toBeGreaterThanOrEqual(10);

    // 지금 칸의 차례: 예비박 칸 0~3 → 곡의 칸 0…끝, 건너뛰지도 되돌아가지도 않는다
    const sequence = samples.flatMap((s) => (s.board ? [`${s.board.part}:${s.board.index}`] : [])).filter((id, i, all) => id !== all[i - 1]);
    expect(sequence, '지금 칸의 차례').toEqual([0, 1, 2, 3].map((i) => `ready:${i}`).concat(p.flows.map((_, i) => `piece:${i}`)));

    samples.forEach((s, i) => {
      const where = `표본 ${i}/${samples.length}: ${JSON.stringify(s)}`;
      expect(s.pressed, `${where} · 건반이 없다`).toEqual([]);
      expect(s.finger, `${where} · 손 그림이 없다`).toBeNull();
      if (s.count !== null) {
        // 예비박: 큰 자리는 숫자(4·3·2·1), 판은 예비박 칸이 지금 칸
        const index = s.board?.index ?? -1;
        expect(s.board?.part, where).toBe('ready');
        expect(s.dots, where).toEqual([index]);
        expect(s.count, where).toBe(String(4 - index));
        expect(s.info, where).toBe('예비박');
        expect(s.beatText, where).toBe(`예비박 · ${index + 1}박째`);
        return;
      }
      if (s.bigKind === 'idle') {
        // 처음과 끝난 뒤: 지금 칸이 없고 큰 자리는 "준비"
        expect(s.board, where).toBeNull();
        expect(s.big, where).toBe('준비');
        expect(s.info, where).toBe(p.idleInfo);
        return;
      }
      // 재생 중: 곡의 박 칸. 막대가 있는 칸은 "내쉬기", 쉼 칸은 "쉼"
      const index = s.board?.index ?? -1;
      const beat = (index % 4) + 1;
      expect(s.board?.part, where).toBe('piece');
      const resting = p.flows[index] === 'none';
      expect(s.bigKind, where).toBe(resting ? 'rest' : 'note');
      expect(s.big, where).toBe(resting ? '쉼' : '내쉬기');
      expect(s.info, where).toBe(`4박 중 ${beat}박째`);
      expect(s.beatText, where).toBe(`${Math.floor(index / 4) + 1}마디 · ${beat}박째`);
      expect(s.dots, where).toEqual([beat - 1]);
      expect(s.nameCells, `${where} · 악보의 지금 이름 칸 = 판의 지금 칸`).toEqual([index]);
      expect(s.cursor?.kind, `${where} · 악보 커서`).toBe(resting ? 'rest' : 'note');
    });
    expect(samples[0].bigKind, '처음은 가만히 있는 모습').toBe('idle');
    expect(samples[samples.length - 1].bigKind, '끝난 뒤에도 가만히 있는 모습').toBe('idle');
  });
}

test('예비박을 끄면 예비박 칸 없이 곡의 칸 0부터 지금 칸이 간다', async ({ page }) => {
  const p = practiceOf('long2', 'L03');
  await seedSettings({ bpm: 120, countIn: false })(page);
  await openBreath(page, p);
  const samples = await playThrough(page);
  expect(samples.filter((s) => s.count !== null), '예비박 숫자 없음').toEqual([]);
  const sequence = samples.flatMap((s) => (s.board ? [`${s.board.part}:${s.board.index}`] : [])).filter((id, i, all) => id !== all[i - 1]);
  expect(sequence).toEqual(p.flows.map((_, i) => `piece:${i}`));
});

test('일시정지하면 판의 지금 칸이 그 박에 머물고 정지하면 꺼진다 — 지금 칸(노란 띠) 위 박 번호는 대비 7:1 이상이다 (4.5)', async ({ page }) => {
  await seedSettings({ bpm: 120, countIn: false })(page);
  await openBreath(page, practiceOf('rest4', 'L04'));
  const act = page.getByTestId('act-listen');
  const board = page.getByTestId('board');
  await act.click();
  await expect(page.getByTestId('board-cell-1')).toHaveAttribute('data-current', 'true');
  await act.click();
  await expect(act).toHaveAttribute('data-state', 'paused');

  const currentIndex = () =>
    page.evaluate(() => [...document.querySelectorAll('[data-testid^="board-cell-"][data-current="true"]')].map((el) => el.getAttribute('data-testid')));
  const stopped = await currentIndex();
  expect(stopped, '멈춘 박의 지금 칸은 하나').toHaveLength(1);
  await page.waitForTimeout(900); // 두 박 가까이 지나도
  expect(await currentIndex(), '일시정지 동안 지금 칸이 그대로').toEqual(stopped);

  // 노란 띠(--key-now) 위의 박 번호: 띠는 글자의 조상이 아니라 옆 층이라 대비 점검 도구가 못 본다 — 색을 직접 읽어 잰다
  const colors = await page.evaluate(() => {
    const band = document.querySelector('.bb-col[data-current="true"]');
    const number = document.querySelector('[data-testid^="board-beat-"][data-current="true"]');
    if (!band || !number) return null;
    return { bg: getComputedStyle(band).backgroundColor, fg: getComputedStyle(number).color };
  });
  if (!colors) throw new Error('지금 칸의 띠와 박 번호를 못 찾았습니다');
  const rgb = (css: string): Rgb => {
    const [r, g, b] = css.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
    return [r, g, b];
  };
  expect(contrastRatio(rgb(colors.fg), rgb(colors.bg)), `노란 띠(${colors.bg}) 위 박 번호(${colors.fg}) 대비`).toBeGreaterThanOrEqual(7);

  await page.getByTestId('stop').click();
  await expect(board.locator('[data-current="true"]'), '정지하면 판에 지금 칸이 없다').toHaveCount(0);
});
