import { expect, type Page } from '@playwright/test';
import { itemTest } from '../support/pending';
import { openLesson } from '../support/screens';

// 인수 테스트(설계서 N0-3): B2. 완성한 PR(N4-2)이 tests/pending.json에서 번호를 지운다.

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
