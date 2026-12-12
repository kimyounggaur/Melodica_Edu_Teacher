// 재생 구독 시험 (설계서 6.8, N4-4): 화면이 엔진을 읽는 창구(readPlayback·subscribePlayback)가
//  · 엔진의 상태·프레임이 바뀔 때 알려 주고,
//  · 음·박·예비박 숫자가 그대로면 같은 객체를 돌려줘서(tick 만 바뀌어도) 카드가 다시 그려지지 않으며,
//  · 구독을 풀면 더는 알리지 않는지 진짜 엔진으로 본다. 훅(usePlayback)은 이 두 함수를 useSyncExternalStore 에 넘길 뿐이다.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createEngine, type Engine } from '../../src/engine';
import { PPQ } from '../../src/music/domain';
import { steps } from '../support/pieces';
import { FakeEngine } from './support/fakeEngine';
import { MemoryStorage } from './support/storeLab';

const SILENT = { guide: false, countIn: false, beat: false };
let ms = 0;

type Host = typeof import('../../src/state/engineHost');
type Playback = typeof import('../../src/state/usePlayback');

async function boot(): Promise<{ host: Host; playback: Playback; engine: Engine }> {
  vi.resetModules();
  vi.stubGlobal('localStorage', new MemoryStorage());
  ms = 0;
  const [host, playback] = await Promise.all([import('../../src/state/engineHost') as Promise<Host>, import('../../src/state/usePlayback') as Promise<Playback>]);
  const engine = createEngine({ perfNow: () => ms, win: null, doc: null });
  host.setEngineForTests(engine);
  return { host, playback, engine };
}
afterEach(() => vi.unstubAllGlobals());

const startRequest = { piece: steps(), bpm: 120, countIn: true, repeat: false, sound: SILENT };

describe('readPlayback: 엔진의 지금을 화면 값으로', () => {
  test('시작 전에는 가만히 있는 값이고, 같은 객체를 되풀이해 돌려준다', async () => {
    const { host, playback } = await boot();
    const first = playback.readPlayback();
    expect(first).toMatchObject({ state: 'READY', eventIndex: -1, soundingMidi: [], countInBeat: null });
    expect(playback.readPlayback()).toBe(first);
    host.setEngineForTests(null);
  });

  test('예비박 → 재생: 박·음이 바뀔 때만 새 값이고, 그 사이 tick 이 흘러도 같은 객체', async () => {
    const { host, playback, engine } = await boot();
    engine.start(startRequest);
    const count1 = playback.readPlayback();
    expect(count1).toMatchObject({ state: 'COUNT_IN', countInBeat: 1 });

    ms = 100; engine.frame(); // 같은 예비박 1박째 안
    expect(playback.readPlayback()).toBe(count1);

    ms = 600; engine.frame(); // 2박째
    const count2 = playback.readPlayback();
    expect(count2).not.toBe(count1);
    expect(count2.countInBeat).toBe(2);

    ms = 2100; engine.frame(); // 앵커(2040ms) 지남 → PLAYING, 첫 음
    const first = playback.readPlayback();
    expect(first).toMatchObject({ state: 'PLAYING', eventIndex: 0, soundingMidi: [60], bar: 1, beat: 1, countInBeat: null });

    ms = 2300; engine.frame(); // 같은 음·같은 박 안에서 tick 만 흐른다(프레임은 새로 만들어지지만 화면 값은 그대로)
    const frameBefore = engine.getSnapshot().tick;
    expect(frameBefore).toBeGreaterThan(0);
    expect(playback.readPlayback()).toBe(first);

    ms = 2600; engine.frame(); // 다음 박·다음 음
    expect(playback.readPlayback()).toMatchObject({ eventIndex: 1, soundingMidi: [62], beat: 2 });
    host.setEngineForTests(null);
  });

  test('일시정지: 소리 나는 음이 비고 상태가 PAUSED, 정지하면 가만히 있는 값으로 돌아간다', async () => {
    const { host, playback, engine } = await boot();
    engine.start({ ...startRequest, countIn: false });
    ms = 800; engine.frame(); // 시작 0.04초 뒤부터 0.76초 = 1.5박 → 둘째 음
    expect(playback.readPlayback()).toMatchObject({ state: 'PLAYING', soundingMidi: [62], eventIndex: 1 });
    engine.pause();
    expect(playback.readPlayback()).toMatchObject({ state: 'PAUSED', soundingMidi: [], eventIndex: 1 });
    engine.stop('user');
    expect(playback.readPlayback()).toMatchObject({ state: 'READY', soundingMidi: [], countInBeat: null });
    host.setEngineForTests(null);
  });
});

describe('subscribePlayback: 엔진이 알릴 때 알린다', () => {
  test('상태·프레임이 바뀔 때마다 알리고, 구독을 풀면 더는 알리지 않는다', async () => {
    const { host, playback, engine } = await boot();
    const listener = vi.fn();
    const off = playback.subscribePlayback(listener);
    engine.start({ ...startRequest, countIn: false });
    expect(listener).toHaveBeenCalled(); // 상태 READY → PLAYING
    listener.mockClear();

    ms = 600; engine.frame(); // 다음 박(프레임이 바뀜)
    expect(listener).toHaveBeenCalled();

    off();
    listener.mockClear();
    ms = 1600; engine.frame();
    engine.pause();
    expect(listener).not.toHaveBeenCalled();
    host.setEngineForTests(null);
  });

  test('재생 상태만 바뀌어도(프레임은 그대로) 알리고, 구독을 풀면 알리지 않는다', async () => {
    const { host, playback } = await boot();
    const fake = new FakeEngine(); // 프레임은 알리지 않고 재생 상태만 바꿀 수 있는 엔진
    host.setEngineForTests(fake);
    const listener = vi.fn();
    const off = playback.subscribePlayback(listener);
    fake.set({ state: 'PAUSED' });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(playback.readPlayback().state).toBe('PAUSED');
    off();
    fake.set({ state: 'READY' });
    expect(listener).toHaveBeenCalledTimes(1);
    host.setEngineForTests(null);
  });

  test('구독자가 읽는 값은 알림 안에서 이미 새 값이다(같은 순간의 상태와 프레임)', async () => {
    const { host, playback, engine } = await boot();
    const seen: Array<[string, number]> = [];
    const off = playback.subscribePlayback(() => {
      const view = playback.readPlayback();
      seen.push([view.state, view.eventIndex]);
    });
    engine.start({ ...startRequest, countIn: false });
    ms = steps().totalTicks / PPQ * 500 + 200; engine.frame(); // 끝까지
    off();
    // PLAYING 인 채로 READY(ended)가 되는 순간에 상태와 프레임이 따로 보이지 않는다: PLAYING + 처음 이전 사건 같은 섞임이 없다
    for (const [state, index] of seen) {
      if (state === 'READY') expect(index).toBeLessThanOrEqual(0);
    }
    expect(seen.at(-1)?.[0]).toBe('READY');
    host.setEngineForTests(null);
  });
});
