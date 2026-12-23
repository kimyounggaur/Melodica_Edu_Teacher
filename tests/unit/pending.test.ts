import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { C1_SCREENS, SCREEN_NAMES } from '../support/screenNames';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const open: string[] = JSON.parse(read('../pending.json')).open;
/** 3D 손 모션 설계서(H2) 2장의 기준 가운데 화면 시험으로 재는 것. H2-0-1 이 대기 목록에 올렸고, 통과시키는 PR 이 하나씩 지운다 */
const HAND3D_ITEMS = ['V1', 'M5', 'E3'];

/** tests/e2e/*.spec.ts에 적힌 itemTest('번호', …)와 screenAcceptance('화면')가 만드는 번호를 모두 모은다 */
function registeredIds(): Set<string> {
  const ids = new Set<string>();
  const dir = new URL('../e2e/', import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.spec.ts'))) {
    const src = readFileSync(new URL(file, dir), 'utf8');
    for (const m of src.matchAll(/itemTest\(\s*'([^']+)'/g)) ids.add(m[1]);
    for (const m of src.matchAll(/screenAcceptance\(\s*'([a-z]+)'/g)) {
      ids.add(`A1:${m[1]}`);
      ids.add(`A2:${m[1]}`);
      if ((C1_SCREENS as readonly string[]).includes(m[1])) ids.add(`C1:${m[1]}`);
    }
  }
  return ids;
}

test('대기 목록: 번호가 겹치지 않고, 2.0 의 번호 모양(항목[:화면])이거나 3D 손의 번호다', () => {
  expect(new Set(open).size).toBe(open.length);
  for (const id of open) {
    if (!HAND3D_ITEMS.includes(id)) expect(id, id).toMatch(/^[ABC]\d+(:[a-z]+)?$/);
    const screen = id.split(':')[1];
    if (screen && /^(A1|A2|C1)$/.test(id.split(':')[0])) expect(SCREEN_NAMES as readonly string[], id).toContain(screen);
  }
});

test('대기 목록의 번호마다 그 번호의 인수 테스트가 있다 (없으면 확인 없이 지워지는 항목이 생긴다)', () => {
  const registered = registeredIds();
  expect(open.filter((id) => !registered.has(id))).toEqual([]);
});

test('설계서 N0-3 직후의 대기 목록은 48개이고 화면별 번호가 모두 들어 있다', () => {
  // 이 테스트는 N0-3 시점의 사실을 적어 둔 것이다. 이후 PR이 번호를 지우면 아래 합계만 줄어든다.
  const all = [
    ...SCREEN_NAMES.flatMap((s) => [`A1:${s}`, `A2:${s}`]),
    'B1:keys', 'B1:first', ...Array.from({ length: 14 }, (_, i) => `B${i + 2}`),
    ...C1_SCREENS.map((s) => `C1:${s}`),
    'C2', 'C3', 'C4',
  ];
  expect(all).toHaveLength(48);
  for (const id of open) expect([...all, ...HAND3D_ITEMS], id).toContain(id);
});
