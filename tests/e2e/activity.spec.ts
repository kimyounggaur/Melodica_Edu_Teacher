import { expect, test, type Page } from '@playwright/test';
import { itemTest } from '../support/pending';
import { openLesson } from '../support/screens';

// 인수 테스트(설계서 N0-3): B2. N4-2가 tests/pending.json에서 번호를 지웠다(위 줄·아래 줄이 생겨서).
// B2 아래의 확인들은 N4-2가 더한 것이다: 정지·키보드·빠르기 펼침·끝까지 연주·차시 옮기기.

type State = 'idle' | 'current' | 'running' | 'paused';
const ACTIVITIES = ['look', 'hands', 'listen', 'play', 'check'] as const;

/** 설계서 6.1의 "상태 줄 문구" 표 (확인의 "문제 n개"는 숫자를 가리지 않고 본다) */
const STATUS: Record<(typeof ACTIVITIES)[number], Partial<Record<State, RegExp>>> = {
  look: { idle: /멈추고 보기/, current: /지금 보는 중/ },
  hands: { idle: /소리 없이/, current: /누르면 시작|한 번 더/, running: /누르면 일시정지/, paused: /이 마디 다시 시작/ },
  listen: { idle: /누르면 시작/, current: /누르면 시작|한 번 더/, running: /누르면 일시정지/, paused: /이 마디 다시 시작/ },
  play: { idle: /누르면 시작/, current: /누르면 시작|한 번 더/, running: /누르면 일시정지/, paused: /이 마디 다시 시작/ },
  check: { idle: /문제 \d+개/, current: /지금 확인 중/ },
};

async function expectStates(page: Page, expected: Record<(typeof ACTIVITIES)[number], State>) {
  for (const name of ACTIVITIES) {
    const button = page.getByTestId(`act-${name}`);
    await expect(button, `${name}의 data-state`).toHaveAttribute('data-state', expected[name]);
    const text = STATUS[name][expected[name]];
    if (!text) throw new Error(`표에 없는 상태입니다: ${name} ${expected[name]}`);
    await expect(button, `${name}의 상태 줄`).toContainText(text);
  }
}

itemTest('B2', '시범 듣기 한 번 → running(예비박), 다시 → paused, 다시 → running. 활동마다 상태 줄 문구가 6.1의 표와 같음', async ({ page }) => {
  await openLesson(page, 'L05');
  const idle = { look: 'idle', hands: 'idle', listen: 'idle', play: 'idle', check: 'idle' } as const;

  // 차시를 열면 활동은 '보기'
  await expectStates(page, { ...idle, look: 'current' });

  // 시범 듣기 한 번 → 바로 시작(예비박부터)
  await page.getByTestId('act-listen').click();
  await expectStates(page, { ...idle, listen: 'running' });

  // 같은 버튼 → 일시정지
  await page.getByTestId('act-listen').click();
  await expectStates(page, { ...idle, listen: 'paused' });

  // 같은 버튼 → 다시 시작
  await page.getByTestId('act-listen').click();
  await expectStates(page, { ...idle, listen: 'running' });

  // 다른 연주 활동 → 지금 재생을 멈추고 그 활동으로 바꿔 바로 시작
  await page.getByTestId('act-hands').click();
  await expectStates(page, { ...idle, hands: 'running' });

  // 정지: 재생을 멈추고 구간 처음으로. 활동은 그대로
  await page.getByTestId('stop').click();
  await expectStates(page, { ...idle, hands: 'current' });

  // 보기: 재생을 멈추고 보기
  await page.getByTestId('act-play').click();
  await expectStates(page, { ...idle, play: 'running' });
  await page.getByTestId('act-look').click();
  await expectStates(page, { ...idle, look: 'current' });
});

// ---- 아래는 N4-2가 더한 확인 (B2 밖) ----

const IDLE = { look: 'idle', hands: 'idle', listen: 'idle', play: 'idle', check: 'idle' } as const;

test('정지: 일시정지한 뒤에도 눌러 구간 처음으로 돌아가고, 활동은 그대로다. 다시 누르면 처음부터 (6.1)', async ({ page }) => {
  await openLesson(page, 'L05');
  await page.getByTestId('act-listen').click();
  await page.getByTestId('act-listen').click();
  await expectStates(page, { ...IDLE, listen: 'paused' });
  await page.getByTestId('stop').click();
  await expectStates(page, { ...IDLE, listen: 'current' });
  await page.getByTestId('act-listen').click();
  await expectStates(page, { ...IDLE, listen: 'running' });
});

test('키보드: Space는 지금 활동의 버튼(보기였다면 시범 듣기), 0과 Esc는 정지 (6.4)', async ({ page }) => {
  await openLesson(page, 'L05');
  await page.keyboard.press('Space');
  await expectStates(page, { ...IDLE, listen: 'running' });
  await page.keyboard.press('Space');
  await expectStates(page, { ...IDLE, listen: 'paused' });
  await page.keyboard.press('0');
  await expectStates(page, { ...IDLE, listen: 'current' });
  await page.keyboard.press('Space');
  await expectStates(page, { ...IDLE, listen: 'running' });
  await page.keyboard.press('Escape');
  await expectStates(page, { ...IDLE, listen: 'current' });
});

test('Esc: 빠르기 펼침이 열려 있으면 펼침만 닫고 재생은 그대로, 한 번 더 누르면 정지 (6.4)', async ({ page }) => {
  await openLesson(page, 'L05');
  await page.getByTestId('act-listen').click();
  await page.getByTestId('tempo').click();
  await expect(page.getByTestId('tempo-popover')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tempo-popover')).toBeHidden();
  await expectStates(page, { ...IDLE, listen: 'running' });
  await page.keyboard.press('Escape');
  await expectStates(page, { ...IDLE, listen: 'current' });
});

test('빠르기를 바꾸면 재생 중이던 것은 일시정지하고, 같은 값을 다시 고르면 멈추지 않는다 (5.3, 6.1)', async ({ page }) => {
  await openLesson(page, 'L05');
  await page.getByTestId('act-listen').click();
  await page.getByTestId('tempo').click();
  await page.getByTestId('tempo-60').click(); // 이미 60
  await expectStates(page, { ...IDLE, listen: 'running' });
  await page.getByTestId('tempo-70').click();
  await expectStates(page, { ...IDLE, listen: 'paused' });
  await expect(page.getByTestId('tempo')).toContainText('빠르기 70');
  await page.getByTestId('tempo-up').click();
  await expect(page.getByTestId('tempo')).toContainText('빠르기 75');
  await page.getByTestId('tempo-down').click();
  await page.getByTestId('tempo-down').click();
  await expect(page.getByTestId('tempo')).toContainText('빠르기 65');
  await page.keyboard.press('Escape');
  // 같은 활동 버튼으로 다시 시작: 바뀐 빠르기로 예비박부터
  await page.getByTestId('act-listen').click();
  await expectStates(page, { ...IDLE, listen: 'running' });
});

test('빠르기 펼침의 반복·예비박은 아래 줄 빠르기 단추의 상태 줄에 나타난다 (5.3)', async ({ page }) => {
  await openLesson(page, 'L05');
  await expect(page.getByTestId('tempo')).toContainText('반복 끔 · 예비박 켬');
  await page.getByTestId('tempo').click();
  await page.getByTestId('opt-repeat').click();
  await page.getByTestId('opt-count-in').click();
  await expect(page.getByTestId('opt-repeat')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('opt-count-in')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('tempo')).toContainText('반복 켬 · 예비박 끔');
});

test('끝까지 연주하면 멈추고 "한 번 더"가 된다 (6.2: 구간 끝 → READY)', async ({ page }) => {
  // 빠르기 120·예비박 끔이면 2초(4박)에 끝난다
  await page.addInitScript(() => {
    localStorage.setItem('melodica.v2.settings', JSON.stringify({ state: { bpm: 120, countIn: false }, version: 2 }));
  });
  await openLesson(page, 'L05');
  await page.getByTestId('act-listen').click();
  await expectStates(page, { ...IDLE, listen: 'running' });
  await expect(page.getByTestId('act-listen')).toHaveAttribute('data-state', 'current', { timeout: 10_000 });
  await expect(page.getByTestId('act-listen')).toContainText('한 번 더');
  // 다시 누르면 처음부터 다시
  await page.getByTestId('act-listen').click();
  await expectStates(page, { ...IDLE, listen: 'running' });
});

test('차시를 옮기면 재생이 멈추고 그 차시의 보기로 열린다. 12차시는 확인으로 열린다 (5.2)', async ({ page }) => {
  await openLesson(page, 'L05');
  await page.getByTestId('act-play').click();
  await expectStates(page, { ...IDLE, play: 'running' });
  await page.getByTestId('next-lesson').click();
  await expect(page.getByTestId('lesson-title')).toContainText('6차시');
  await expectStates(page, { ...IDLE, look: 'current' });
  await page.getByTestId('prev-lesson').click();
  await expect(page.getByTestId('lesson-title')).toContainText('5차시');
  await openLesson(page, 'L12');
  await expectStates(page, { ...IDLE, check: 'current' });
});

test('메모 단추는 "메모"와 "메모 닫기"로 바뀌고, 활동 버튼을 누르면 메모가 닫힌다 (5.2, 5.11)', async ({ page }) => {
  await openLesson(page, 'L05');
  const memo = page.getByTestId('memo');
  await expect(memo).toHaveText('메모');
  await memo.click();
  await expect(memo).toHaveText('메모 닫기');
  await expect(memo).toHaveAttribute('aria-expanded', 'true');
  await page.getByTestId('act-hands').click();
  await expect(memo).toHaveText('메모');
  await expectStates(page, { ...IDLE, hands: 'running' });
});
