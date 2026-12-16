// 화면 열기 (설계서 부록 C의 data-testid, N4-2의 주소 매개변수 ?lesson=L05만 쓴다)
import { expect, test, type Page } from '@playwright/test';
import { KIND_LESSONS, SETTINGS_TABS, type LessonId, type ScreenName } from './screenNames';

/** 무대가 보일 때까지 기다린다. 대기 목록(실패해야 정상) 항목은 빨리 실패하게 짧게 기다린다. */
export async function waitForStage(page: Page) {
  const quick = test.info().expectedStatus === 'failed';
  await page.locator('[data-stage]').first().waitFor({ state: 'visible', timeout: quick ? 1_000 : 10_000 });
}

export async function openStart(page: Page) {
  await page.goto('/');
  await waitForStage(page);
  await expect(page.getByTestId('start-lesson')).toBeVisible();
}

/** 시작 화면에서 '다른 차시 고르기' 시트를 열고 차시 타일을 눌러 그 차시로 들어간다(시트를 여는 단추 → 타일) */
export async function pickLesson(page: Page, id: LessonId) {
  await page.getByTestId('start-pick').click();
  await expect(page.getByTestId('lesson-sheet')).toBeVisible();
  await page.getByTestId('lesson-sheet').getByTestId(`lesson-${id}`).click();
}

/** 차시를 바로 연다. 활동은 '보기'(12차시만 '확인') */
export async function openLesson(page: Page, id: LessonId) {
  await page.goto(`/?lesson=${id}`);
  await waitForStage(page);
  await expect(page.getByTestId('lesson-title')).toBeVisible();
}

/** 차시의 확인 화면을 연다 */
export async function openCheck(page: Page, id: LessonId) {
  await openLesson(page, id);
  if (!(await page.getByTestId('check-question').isVisible())) await page.getByTestId('act-check').click();
  await expect(page.getByTestId('check-question')).toBeVisible();
}

/** 확인 화면의 문제 수("확인 2 / 3 · 7차시"의 3) */
export async function questionCount(page: Page): Promise<number> {
  const text = (await page.getByTestId('check-progress').textContent()) ?? '';
  const m = /(\d+)\s*\/\s*(\d+)/.exec(text);
  if (!m) throw new Error(`check-progress에서 "n / m"을 읽지 못했습니다: ${text}`);
  return Number(m[2]);
}

/** 확인 화면의 문제 글 (진행 표시까지 함께) */
export async function questionText(page: Page): Promise<string> {
  return ((await page.getByTestId('check-question').textContent()) ?? '').replace(/\s+/g, ' ').trim();
}

/** 확인 화면에서 문제를 처음부터 끝까지 지나며 글을 모은다 */
export async function walkQuestions(page: Page): Promise<string[]> {
  const total = await questionCount(page);
  const out: string[] = [];
  for (let i = 0; i < total; i++) {
    out.push(await questionText(page));
    if (i < total - 1) await page.getByTestId('check-next').click();
  }
  return out;
}

/** 건반을 마우스로 한 번 누른다(누르고 뗀다). 숨은 손 그림이 가로채면 클릭이 실패해 문제를 알려 준다. */
export async function pressKey(page: Page, midi: number) {
  await page.getByTestId(`key-${midi}`).click();
}

/** 화면 하나를 이루는 상태들. run이 화면을 열고 상태가 바뀔 때마다 visit(이름)을 부른다. */
export type View = { label: string; run: (page: Page, visit: (state: string) => Promise<void>) => Promise<void> };

const lessonView = (id: LessonId): View => ({
  label: id,
  run: async (page, visit) => {
    await openLesson(page, id);
    await visit('보기');
  },
});

/** 12차시는 열면 확인이 기본이라, 복습 화면(발표할 연습)을 보려면 '보기'를 누른다 */
const reviewView: View = {
  label: 'L12 복습',
  run: async (page, visit) => {
    await openLesson(page, 'L12');
    await page.getByTestId('act-look').click();
    await expect(page.getByTestId('check-question')).toBeHidden();
    await visit('복습');
  },
};

/** 확인 화면은 문제 종류가 다양한 차시를 골라, 문제마다 공개 전·후를 모두 본다 */
const checkView = (id: LessonId): View => ({
  label: `${id} 확인`,
  run: async (page, visit) => {
    await openCheck(page, id);
    const total = await questionCount(page);
    for (let i = 0; i < total; i++) {
      await visit(`문제 ${i + 1} 공개 전`);
      await page.getByTestId('reveal').click();
      await visit(`문제 ${i + 1} 공개 뒤`);
      if (i < total - 1) await page.getByTestId('check-next').click();
    }
  },
});

/** 대화상자·메모는 5차시 수업 화면 위에 연다 */
const dialogView = (label: string, opener: string, panel: string): View => ({
  label,
  run: async (page, visit) => {
    await openLesson(page, 'L05');
    await page.getByTestId(opener).click();
    await expect(page.getByTestId(panel)).toBeVisible();
    await visit(label);
  },
});

const startViews: View[] = [
  {
    label: '시작',
    run: async (page, visit) => {
      await openStart(page);
      await visit('시작');
    },
  },
  {
    label: '사용 안내',
    run: async (page, visit) => {
      await openStart(page);
      await page.getByTestId('help').click();
      await expect(page.getByTestId('help-dialog')).toBeVisible();
      await visit('사용 안내');
    },
  },
  {
    label: '차시 고르기',
    run: async (page, visit) => {
      await openStart(page);
      await page.getByTestId('start-pick').click();
      await expect(page.getByTestId('lesson-sheet')).toBeVisible();
      await visit('차시 고르기');
    },
  },
];

const settingsViews: View[] = SETTINGS_TABS.map((tab) => ({
  label: `설정 ${tab}`,
  run: async (page, visit) => {
    await openLesson(page, 'L05');
    await page.getByTestId('settings').click();
    await expect(page.getByTestId('settings-dialog')).toBeVisible();
    await page.getByTestId(tab).click();
    await visit(tab);
  },
}));

/** 화면 이름 → 그 화면에서 재야 하는 모든 상태 (설계서 5.7, N5-1·N6-1 테스트 목록) */
export const SCREEN_VIEWS: Record<ScreenName, View[]> = {
  start: startViews,
  explore: KIND_LESSONS.explore.map(lessonView),
  breath: KIND_LESSONS.breath.map(lessonView),
  pairs: KIND_LESSONS.pairs.map(lessonView),
  shift: KIND_LESSONS.shift.map(lessonView),
  piece: KIND_LESSONS.piece.map(lessonView),
  review: [reviewView],
  check: (['L01', 'L02', 'L03', 'L05', 'L07', 'L12'] as const).map(checkView),
  contents: [dialogView('목차', 'contents', 'contents-dialog')],
  settings: settingsViews,
  memo: [dialogView('메모', 'memo', 'memo-panel')],
};
