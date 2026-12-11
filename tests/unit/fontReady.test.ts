import { describe, expect, test, vi } from 'vitest';
import { APP_FONT_LOADS, FONT_WAIT_MS, waitForAppFont } from '../../src/styles/fontReady';

// 설계서 N1-1: "첫 화면은 document.fonts.ready 를 기다린 뒤(최대 3초) 보여 준다".

describe('waitForAppFont', () => {
  test('내장 글꼴을 모두 불러오면 loaded', async () => {
    const load = vi.fn((_font: string) => Promise.resolve([]));
    await expect(waitForAppFont({ load }, 50)).resolves.toBe('loaded');
    expect(load.mock.calls.map((c) => c[0])).toEqual([...APP_FONT_LOADS]);
  });

  test('글꼴이 오지 않아도 정해진 시간 뒤에는 timeout 으로 넘어간다(화면은 보여 준다)', async () => {
    const never = { load: () => new Promise<never>(() => undefined) };
    const started = Date.now();
    await expect(waitForAppFont(never, 30)).resolves.toBe('timeout');
    expect(Date.now() - started).toBeLessThan(500);
  });

  test('불러오기가 실패해도 오류를 내지 않고 failed', async () => {
    const broken = { load: () => Promise.reject(new Error('network')) };
    await expect(waitForAppFont(broken, 50)).resolves.toBe('failed');
  });

  test('기다리는 시간의 기본값은 3초', () => {
    expect(FONT_WAIT_MS).toBe(3000);
  });

  test('시간이 되기 전에 끝나면 타이머를 남기지 않는다', async () => {
    vi.useFakeTimers();
    try {
      const promise = waitForAppFont({ load: () => Promise.resolve([]) }, 10_000);
      await expect(promise).resolves.toBe('loaded');
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
