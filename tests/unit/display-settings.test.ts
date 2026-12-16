// 화면 설정 반영 시험 (설계서 5.10, N5-1 이 먼저 만든 N7-3 의 반영 부분): 설정의 대비·움직임이 <html> 의 속성으로 나타나는지.
// 진짜 브라우저의 <html>·matchMedia 가 아니라 같은 모양의 흉내로 시험한다 — 고대비 색이 실제로 바뀌는 것은 브라우저 시험(A2)이 맡는다.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { MemoryStorage } from './support/storeLab';

type World = {
  apply: typeof import('../../src/app/applyDisplaySettings');
  settings: typeof import('../../src/state/settingsStore');
  root: HTMLElement;
  /** 운영체제의 "움직임 줄이기"를 바꾸고 변경 알림을 보낸다 */
  setSystemReduces(on: boolean): void;
  listeners: number;
};

const fakeRoot = (): HTMLElement => ({ dataset: {} }) as unknown as HTMLElement;

async function boot(systemReduces = false): Promise<World> {
  vi.resetModules();
  vi.stubGlobal('localStorage', new MemoryStorage());
  let matches = systemReduces;
  const listeners = new Set<() => void>();
  vi.stubGlobal('window', {
    matchMedia: () => ({
      get matches() {
        return matches;
      },
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    }),
  });
  const [apply, settings] = await Promise.all([import('../../src/app/applyDisplaySettings'), import('../../src/state/settingsStore')]);
  return {
    apply,
    settings,
    root: fakeRoot(),
    setSystemReduces(on) {
      matches = on;
      for (const listener of [...listeners]) listener();
    },
    get listeners() {
      return listeners.size;
    },
  };
}

beforeEach(() => {
  vi.unstubAllGlobals();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('displayAttributes: 설정 → 속성 값', () => {
  test.each([
    // [대비, 움직임, 운영체제가 줄이기를 요구하는가, 기대 대비, 기대 움직임]
    ['normal', 'system', false, 'normal', null],
    ['normal', 'system', true, 'normal', 'reduce'],
    ['normal', 'reduce', false, 'normal', 'reduce'],
    ['normal', 'full', true, 'normal', null], // 직접 "그대로"를 고르면 운영체제 설정과 상관없이 움직인다
    ['high', 'system', false, 'high', null],
    ['high', 'reduce', true, 'high', 'reduce'],
  ] as const)('대비 %s · 움직임 %s · 운영체제 %s → data-contrast %s, data-motion %s', async (contrast, motion, system, wantContrast, wantMotion) => {
    const { apply } = await boot();
    expect(apply.displayAttributes({ contrast, motion }, system)).toEqual({ contrast: wantContrast, motion: wantMotion });
  });
});

describe('applyDisplaySettings: <html> 에 적기', () => {
  test('처음 설정을 바로 적는다: 기본은 대비 normal, 움직임 속성 없음', async () => {
    const w = await boot();
    w.apply.applyDisplaySettings(w.root);
    expect(w.root.dataset).toEqual({ contrast: 'normal' });
  });

  test('고대비로 바꾸면 data-contrast 가 high, 되돌리면 normal (속성을 지우지 않고 값으로 둔다)', async () => {
    const w = await boot();
    w.apply.applyDisplaySettings(w.root);
    w.settings.useSettings.getState().update({ contrast: 'high' });
    expect(w.root.dataset.contrast).toBe('high');
    w.settings.useSettings.getState().update({ contrast: 'normal' });
    expect(w.root.dataset.contrast).toBe('normal');
  });

  test('움직임 줄이기를 고르면 data-motion=reduce, 그대로를 고르면 속성이 없어진다', async () => {
    const w = await boot();
    w.apply.applyDisplaySettings(w.root);
    w.settings.useSettings.getState().update({ motion: 'reduce' });
    expect(w.root.dataset.motion).toBe('reduce');
    w.settings.useSettings.getState().update({ motion: 'full' });
    expect('motion' in w.root.dataset).toBe(false);
  });

  test('저장돼 있던 설정을 읽자마자 적는다(새로고침해도 고대비가 이어진다)', async () => {
    vi.resetModules();
    vi.stubGlobal(
      'localStorage',
      new MemoryStorage({ 'melodica.v2.settings': JSON.stringify({ state: { contrast: 'high', motion: 'reduce' }, version: 2 }) }),
    );
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
    const apply = await import('../../src/app/applyDisplaySettings');
    const root = fakeRoot();
    apply.applyDisplaySettings(root);
    expect(root.dataset).toEqual({ contrast: 'high', motion: 'reduce' });
  });

  test('"기기 설정 따름"(system)이면 운영체제 설정이 바뀔 때 따라 바뀐다', async () => {
    const w = await boot(false);
    w.apply.applyDisplaySettings(w.root);
    expect('motion' in w.root.dataset).toBe(false);
    w.setSystemReduces(true);
    expect(w.root.dataset.motion).toBe('reduce');
    w.setSystemReduces(false);
    expect('motion' in w.root.dataset).toBe(false);
  });

  test('"그대로"(full)를 고른 사람은 운영체제 설정이 바뀌어도 움직임이 줄지 않는다', async () => {
    const w = await boot(false);
    w.settings.useSettings.getState().update({ motion: 'full' });
    w.apply.applyDisplaySettings(w.root);
    w.setSystemReduces(true);
    expect('motion' in w.root.dataset).toBe(false);
  });

  test('돌려준 함수를 부르면 구독을 끊는다: 그 뒤 설정이 바뀌어도 적지 않는다', async () => {
    const w = await boot();
    const stop = w.apply.applyDisplaySettings(w.root);
    expect(w.listeners).toBe(1);
    stop();
    expect(w.listeners).toBe(0);
    w.settings.useSettings.getState().update({ contrast: 'high' });
    expect(w.root.dataset.contrast).toBe('normal');
  });

  test('matchMedia 가 없는 환경에서도 죽지 않는다(운영체제 설정은 줄이지 않음으로 본다)', async () => {
    vi.resetModules();
    vi.stubGlobal('localStorage', new MemoryStorage());
    vi.stubGlobal('window', {});
    const apply = await import('../../src/app/applyDisplaySettings');
    const root = fakeRoot();
    expect(() => apply.applyDisplaySettings(root)).not.toThrow();
    expect(root.dataset).toEqual({ contrast: 'normal' });
  });
});
