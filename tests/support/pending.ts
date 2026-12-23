// 대기 목록 (설계서 9.2 — 검증됨)
// tests/pending.json의 open 목록에 있는 번호의 테스트는 "실패해야 정상"으로 돈다.
// 항목을 완성한 PR이 목록에서 번호를 지운다. 지우지 않으면 "Expected to fail, but passed"로 빨개진다.
import { readFileSync } from 'node:fs';
import { test as pwTest, type BrowserContext, type Page, type TestInfo } from '@playwright/test';

/** tests/pending.json의 open 목록: 아직 만들지 않았거나 고치지 않은 항목 번호 */
const open: string[] = JSON.parse(readFileSync(new URL('../pending.json', import.meta.url), 'utf8')).open;
export const isPending = (id: string) => open.includes(id);

type Body = (fixtures: { page: Page; context: BrowserContext }, testInfo: TestInfo) => Promise<void>;
/** `timeout`(밀리초)은 3D 장면을 띄우는 시험에만 준다: 그래픽 장치가 없는 컴퓨터에서는 3D 가 뜨는 데만 10초가 넘기도 한다 */
export function itemTest(id: string, title: string, body: Body, { timeout }: { timeout?: number } = {}) {
  // Playwright는 첫 인자를 { page, context }처럼 풀어 써야 준비물을 알아본다.
  pwTest(`[${id}] ${title}`, async ({ page, context }, testInfo) => {
    if (timeout) testInfo.setTimeout(timeout);
    if (isPending(id)) {
      pwTest.skip(testInfo.project.name !== '1920x1080', '대기 항목은 1920×1080에서만');
      pwTest.fail(true, `대기 목록의 ${id}`);
      if (!timeout) testInfo.setTimeout(10_000);
      // 아직 없는 요소를 기다리다 시험 시간(10초)이 다 되면 "실패"가 아니라 "시간 초과"로 끝나서 실패해야 정상으로 세어지지 않는다.
      // 요소를 기다리는 시간을 줄여서, 없으면 바로 실패로 끝나게 한다.
      context.setDefaultTimeout(3_000);
    }
    await body({ page, context }, testInfo);
  });
}
