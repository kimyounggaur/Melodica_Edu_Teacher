import { expect } from '@playwright/test';
import { screenAcceptance } from '../support/acceptance';
import { QUESTION_PROMPT as Q } from '../support/hooks';
import { itemTest } from '../support/pending';
import type { LessonId } from '../support/screenNames';
import { openCheck, walkQuestions } from '../support/screens';

// 인수 테스트(설계서 N0-3): A1·A2·C1:review · B3. 완성한 PR(N6-2)이 tests/pending.json에서 번호를 지운다.
screenAcceptance('review');

/** 설계서 7.3의 표: 차시마다 확인 문제가 어떤 순서로 나오는가 */
const ORDERED: Partial<Record<LessonId, RegExp[]>> = {
  L01: [Q.Q01, Q.Q04],
  L02: [Q.Q02],
  L04: [Q.Q07, Q.NQ04],
  L07: [Q.Q05, Q.Q06, Q.NQ01, Q.Q03],
  L09: [Q.Q08],
  L10: [Q.NQ02],
  L11: [Q.NQ03],
  L12: [Q.Q01, Q.Q02, Q.Q03, Q.Q04, Q.Q05, Q.Q06, Q.Q07, Q.Q08, Q.NQ01, Q.NQ02, Q.NQ03, Q.NQ04],
};

/** 자동으로 만드는 문제(3·5·6·8차시)는 차시의 음에서 만들어서 순서 대신 종류와 개수만 본다 */
const AUTOMATIC: Partial<Record<LessonId, Array<[RegExp, number]>>> = {
  L05: [[Q.CONCEAL_NAME, 3], [Q.CONCEAL_FINGER, 3]], // 도·레·미 계이름 3 + 손 번호 3
  L06: [[Q.CONCEAL_NAME, 2], [Q.CONCEAL_FINGER, 2]], // 파·솔 계이름 2 + 손 번호 2
  L08: [[Q.CONCEAL_NAME, 2]], // 지금 음 쌍의 계이름 2
};

itemTest('B3', '5차시 확인은 가리고 묻기, 7차시 확인은 Q05·Q06·NQ01·Q03 순서 (7.3의 표 전체)', async ({ page }) => {
  for (const [lesson, prompts] of Object.entries(ORDERED) as Array<[LessonId, RegExp[]]>) {
    await openCheck(page, lesson);
    const texts = await walkQuestions(page);
    expect(texts, `${lesson}의 문제 수`).toHaveLength(prompts.length);
    prompts.forEach((prompt, i) => expect(texts[i], `${lesson}의 ${i + 1}번째 문제`).toMatch(prompt));
  }

  for (const [lesson, kinds] of Object.entries(AUTOMATIC) as Array<[LessonId, Array<[RegExp, number]>]>) {
    await openCheck(page, lesson);
    const texts = await walkQuestions(page);
    expect(texts, `${lesson}의 문제 수`).toHaveLength(kinds.reduce((sum, [, n]) => sum + n, 0));
    for (const [prompt, n] of kinds) expect(texts.filter((t) => prompt.test(t)), `${lesson}의 ${prompt} 문제`).toHaveLength(n);
  }

  // 3차시: 박 세기 — 연습마다 한 문제 (두 박·네 박)
  await openCheck(page, 'L03');
  const counts = await walkQuestions(page);
  expect(counts.length).toBeGreaterThanOrEqual(1);
  for (const text of counts) expect(text).toMatch(Q.COUNT);
});
