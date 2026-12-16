// 엔진 연결 시험 (설계서 6.2·6.6·6.7): 재생 상태를 화면 상태로 옮기고, 알림을 띄우고, 설정(음량·화면 늦추기)을 엔진에 알린다.
// 엔진은 흉내(FakeEngine)다. 진짜 엔진이 이유를 정확히 정하는지는 transport.test.ts·playback.test.ts 가 시험한다.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { INITIAL_TRANSPORT, type TransportSnapshot } from '../../src/engine';
import { FakeEngine } from './support/fakeEngine';
import { MemoryStorage } from './support/storeLab';

const snap = (patch: Partial<TransportSnapshot>): TransportSnapshot => ({ ...INITIAL_TRANSPORT, ...patch });

type Host = typeof import('../../src/state/engineHost');

async function boot() {
  vi.resetModules();
  vi.stubGlobal('localStorage', new MemoryStorage());
  const [host, lesson, settings] = await Promise.all([
    import('../../src/state/engineHost') as Promise<Host>,
    import('../../src/state/lessonStore'),
    import('../../src/state/settingsStore'),
  ]);
  return { host, lesson: lesson.useLesson, settings: settings.useSettings };
}
afterEach(() => vi.unstubAllGlobals());

describe('noticeFor: 일시정지 이유 → 알림', () => {
  test.each([
    // [이유, 앞 마디로 옮긴 이유, 기대]
    ['late', null, 'late'],
    ['error', null, 'error'],
    ['late', 'tie', 'late'], // 소리 문제가 더 중요하다
    ['user', 'tie', 'tie'],
    ['user', 'cue', 'cue'],
    ['blur', 'tie', 'tie'],
    ['hidden', 'cue', 'cue'],
    ['config', 'tie', 'tie'],
    ['user', null, null],
    ['config', null, null],
    ['blur', null, null],
    ['hidden', null, null],
  ] as const)('PAUSED(%s, 옮김 %s) → %s', async (pauseReason, restartReason, expected) => {
    const { host } = await boot();
    const text = host.noticeFor(snap({ state: 'PLAYING' }), snap({ state: 'PAUSED', pauseReason, restartReason }));
    const table = { late: host.PAUSE_NOTICE.late, error: host.PAUSE_NOTICE.error, tie: host.RESTART_NOTICE.tie, cue: host.RESTART_NOTICE.cue };
    expect(text).toBe(expected === null ? null : table[expected]);
  });

  test('이미 일시정지였던 것·일시정지가 아닌 것은 알리지 않는다(같은 알림이 되풀이되지 않게)', async () => {
    const { host } = await boot();
    const paused = snap({ state: 'PAUSED', pauseReason: 'late' });
    expect(host.noticeFor(paused, paused)).toBeNull();
    for (const state of ['READY', 'COUNT_IN', 'PLAYING'] as const) {
      expect(host.noticeFor(snap({ state: 'PLAYING' }), snap({ state, pauseReason: 'late', restartReason: 'tie' })), state).toBeNull();
    }
  });

  test('알림 문장 네 개의 글: 6.6·6.7 표의 문장', async () => {
    const { host } = await boot();
    expect(host.RESTART_NOTICE.tie).toBe('붙임줄 시작부터 다시 해요');
    expect(host.RESTART_NOTICE.cue).toBe('손자리 옮기기 전부터 다시 해요');
    // 가장 긴 알림(41자)이 위 줄에 두 줄로 들어가는 것을 실제 화면에서 쟀다(넓은 배치 75/80, 좁은 배치 62/80). 더 길면 다시 잰다
    for (const text of Object.values(host.PAUSE_NOTICE)) expect(text.length).toBeLessThanOrEqual(45);
  });
});

describe('엔진 연결', () => {
  test('연결하자마자 음량·박자 소리 음량·화면 늦추기를 엔진에 알리고, 설정이 바뀔 때마다 다시 알린다', async () => {
    const { host, settings } = await boot();
    const engine = new FakeEngine();
    host.setEngineForTests(engine);
    expect(engine.calls).toEqual([['setVolume', 0.25, 0.5], ['setLatency', 0]]);
    settings.getState().update({ volume: 0.4 });
    expect(engine.calls.slice(-2)).toEqual([['setVolume', 0.4, 0.5], ['setLatency', 0]]);
    settings.getState().update({ latencyMs: 80 });
    expect(engine.calls.slice(-2)).toEqual([['setVolume', 0.4, 0.5], ['setLatency', 80]]);
    // 음량을 바꾸는 것은 재생을 멈추지 않는다(엔진에 pause·stop·configChanged 를 보내지 않는다)
    expect(engine.names().filter((name) => name !== 'setVolume' && name !== 'setLatency')).toEqual([]);
  });

  test('재생 상태가 바뀌면 화면 상태(lessonStore.transport)가 그대로 따라간다', async () => {
    const { host, lesson } = await boot();
    const engine = new FakeEngine();
    host.setEngineForTests(engine);
    expect(lesson.getState().transport.state).toBe('READY');
    engine.set({ state: 'COUNT_IN', generation: 3 });
    expect(lesson.getState().transport).toMatchObject({ state: 'COUNT_IN', generation: 3 });
    engine.set({ state: 'PLAYING' });
    expect(lesson.getState().transport.state).toBe('PLAYING');
  });

  test('소리가 늦어 멈추면 위 줄에 알림을 띄우고, 사용자가 멈춘 것은 알리지 않는다', async () => {
    const { host, lesson } = await boot();
    const engine = new FakeEngine();
    host.setEngineForTests(engine);
    engine.set({ state: 'PLAYING' });
    engine.set({ state: 'PAUSED', pauseReason: 'user', restartReason: null });
    expect(lesson.getState().notice).toBeNull();
    engine.set({ state: 'PLAYING', pauseReason: null });
    engine.set({ state: 'PAUSED', pauseReason: 'late' });
    expect(lesson.getState().notice?.text).toBe(host.PAUSE_NOTICE.late);
  });

  test('붙임줄 때문에 앞 마디로 옮겨 다시 시작하면 알린다', async () => {
    const { host, lesson } = await boot();
    const engine = new FakeEngine();
    host.setEngineForTests(engine);
    engine.set({ state: 'PLAYING' });
    engine.set({ state: 'PAUSED', pauseReason: 'user', restartReason: 'tie', restartTick: 0 });
    expect(lesson.getState().notice?.text).toBe(host.RESTART_NOTICE.tie);
  });

  test('엔진을 바꾸면 쓰던 엔진은 정리되고, 더는 설정·상태를 따라가지 않는다', async () => {
    const { host, settings, lesson } = await boot();
    const first = new FakeEngine();
    const second = new FakeEngine();
    host.setEngineForTests(first);
    host.setEngineForTests(second);
    expect(first.disposed).toBe(true);
    const callsBefore = first.calls.length;
    settings.getState().update({ volume: 0.6 });
    first.set({ state: 'PLAYING' });
    expect(first.calls.length).toBe(callsBefore);
    expect(lesson.getState().transport.state).toBe('READY');
    expect(second.calls.at(-2)).toEqual(['setVolume', 0.6, 0.5]);
    host.setEngineForTests(null);
    expect(second.disposed).toBe(true);
  });
});
