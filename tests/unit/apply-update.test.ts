import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyUpdate, TAKEOVER_WAIT_MS } from '../../src/offline/applyUpdate';

// '지금 적용'은 어떤 경우에도 새로고침으로 끝나야 한다(단추가 먹통이 되지 않게).
function container(registration: () => Promise<unknown>) {
  const target = Object.assign(new EventTarget(), { getRegistration: registration });
  return { target, sw: target as unknown as ServiceWorkerContainer };
}

describe('applyUpdate', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('기다리는 서비스 워커가 없으면(이미 넘어감) 바로 새로고침한다', async () => {
    const reload = vi.fn();
    await applyUpdate(container(async () => ({ waiting: null })).sw, reload);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('기다리는 서비스 워커에게 알리고, 넘겨받는 순간 한 번만 새로고침한다', async () => {
    const reload = vi.fn();
    const postMessage = vi.fn();
    const { target, sw } = container(async () => ({ waiting: { postMessage } }));
    await applyUpdate(sw, reload);
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(reload).not.toHaveBeenCalled();
    target.dispatchEvent(new Event('controllerchange'));
    vi.advanceTimersByTime(TAKEOVER_WAIT_MS * 2);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('넘겨받는 신호가 오지 않아도 정해 둔 시간이 지나면 새로고침한다', async () => {
    const reload = vi.fn();
    await applyUpdate(container(async () => ({ waiting: { postMessage: vi.fn() } })).sw, reload);
    vi.advanceTimersByTime(TAKEOVER_WAIT_MS - 1);
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('등록 정보를 읽지 못해도 새로고침한다', async () => {
    const reload = vi.fn();
    await applyUpdate(container(async () => Promise.reject(new Error('blocked'))).sw, reload);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
