// 재생 창구 시험 (설계서 N2-2, 6.2·6.6·6.7·6.8). 소리 장치는 흉내를 쓰고, 시간은 시험이 직접 흘린다.
// 스피커로 듣는 것·실제 소리 장치의 시각은 확인하지 않는다(브라우저 시각 시험은 e2e/engine-timing.spec.ts).
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { PPQ, frequency } from '../../src/music/domain';
import { closeAudio, currentAudio, ensureAudio } from '../../src/engine/audioContext';
import { IDLE_FRAME, cueAt, frameAt, sameFrame, type PlaybackFrame } from '../../src/engine/frame';
import { createEngine, type Engine } from '../../src/engine/playback';
import type { RunRequest, SoundParts } from '../../src/engine/scheduler';
import { Synth } from '../../src/engine/synth';
import { moved, steps, tieAcrossBar, tied } from '../support/pieces';
import { FakeContext, FakeTarget, installFakeAudio } from './support/fakeAudio';

const GUIDE: SoundParts = { guide: true, countIn: false, beat: false };
const SILENT: SoundParts = { guide: false, countIn: false, beat: false };
const request = (patch: Partial<RunRequest> = {}): RunRequest => ({ piece: steps(), bpm: 60, countIn: false, repeat: false, sound: GUIDE, ...patch });

let fake: { restore(): void };
let engine: Engine;
let ms = 0;
const ctx = () => FakeContext.last as FakeContext;
const create = (deps: Parameters<typeof createEngine>[0] = {}) => (engine = createEngine({ perfNow: () => ms, win: null, doc: null, ...deps }));
const setTime = (seconds: number) => { ctx().currentTime = seconds; };

beforeEach(() => { fake = installFakeAudio(); ms = 0; });
afterEach(() => { engine?.dispose(); closeAudio(); fake.restore(); });

describe('프레임 (6.8): 예비박 → 재생 → 끝', () => {
  test('예비박 4박, 재생, 구간 끝에서 READY(ended)', async () => {
    create();
    await ensureAudio();
    setTime(10);
    expect(engine.start(request({ countIn: true, sound: { guide: true, countIn: true, beat: false } }))).toEqual({ ok: true });
    expect(engine.getTransport()).toMatchObject({ state: 'COUNT_IN', generation: 1, ended: false });
    expect(engine.getSnapshot()).toMatchObject({ tick: 0, countInBeat: 1, breath: 'ready', soundingMidi: [] });
    expect(engine.clockKind()).toBe('audio');
    expect(ctx().oscillators).toHaveLength(1); // 예비박 첫 박이 앞서 예약됨
    expect(ctx().oscillators[0].type).toBe('sine');

    setTime(12.5); engine.frame(); // 예비박 시작 10.04 에서 2.46초 → 3박째
    expect(engine.getSnapshot()).toMatchObject({ tick: 0, countInBeat: 3, breath: 'ready' });

    setTime(14.1); engine.frame(); // 앵커 14.04 를 지났다 → PLAYING
    expect(engine.getTransport().state).toBe('PLAYING');
    expect(engine.getTransport().generation).toBe(1); // 같은 재생(세대 그대로)
    expect(engine.getSnapshot()).toMatchObject({ bar: 1, beat: 1, eventIndex: 0, soundingMidi: [60], breath: 'exhale', countInBeat: null });
    expect(engine.getSnapshot().tick).toBeCloseTo(57.6, 6);

    setTime(16.5); engine.frame();
    expect(engine.getSnapshot()).toMatchObject({ beat: 3, eventIndex: 2, soundingMidi: [64] });
    setTime(18.5); engine.frame();
    expect(engine.getSnapshot()).toMatchObject({ bar: 2, beat: 1, eventIndex: 4, soundingMidi: [67] });

    setTime(22.05); engine.frame(); // 14.04 + 8초
    expect(engine.getTransport()).toMatchObject({ state: 'READY', ended: true, restartTick: null });
    expect(engine.getSnapshot()).toMatchObject({ tick: 0, breath: 'ready', soundingMidi: [], countInBeat: null });
    expect(engine.clockKind()).toBeNull();
  });

  test('예비박 끔: 바로 PLAYING', async () => {
    create();
    await ensureAudio();
    engine.start(request());
    expect(engine.getTransport().state).toBe('PLAYING');
    expect(engine.getSnapshot()).toMatchObject({ countInBeat: null, eventIndex: 0, breath: 'exhale', soundingMidi: [60] });
  });

  test('구간 끝(반복 켬): 같은 세대로 COUNT_IN, 구간 처음에서 예비박 한 마디 뒤', async () => {
    create();
    await ensureAudio();
    engine.start(request({ repeat: true }));
    expect(engine.getTransport().generation).toBe(1);
    setTime(8.05); engine.frame(); // 앵커 0.04 + 8초 = 8.04
    expect(engine.getTransport()).toMatchObject({ state: 'COUNT_IN', generation: 1, ended: false });
    expect(engine.getSnapshot()).toMatchObject({ tick: 0, countInBeat: 1, breath: 'ready' });
    setTime(12.2); engine.frame(); // 새 앵커 = 8.05 + 0.04 + 4박
    expect(engine.getTransport().state).toBe('PLAYING');
    expect(engine.getSnapshot().tick).toBeCloseTo((12.2 - 12.09) * 960, 4);
  });

  test('반복은 마지막 바퀴가 아니라 구간 처음으로 돌아간다 (다시 시작한 바퀴 뒤에도)', async () => {
    create();
    await ensureAudio();
    engine.start(request({ repeat: true }));
    setTime(5); engine.pause(); // 마디 2 에서 멈춤 → 3840
    engine.start(request({ repeat: true }), 'restart-point');
    expect(engine.getSnapshot().tick).toBe(3840);
    setTime(5 + 0.04 + 4 + 4.01); engine.frame(); // 4마디 예비박 + 남은 4박이 지남
    expect(engine.getTransport().state).toBe('COUNT_IN');
    expect(engine.getSnapshot().tick).toBe(0);
  });

  test('범위 안에서 시작·끝: 구간 3840~7680 은 두 번째 마디만', async () => {
    create();
    await ensureAudio();
    engine.start(request({ fromTick: 3840 }));
    expect(engine.getSnapshot()).toMatchObject({ tick: 3840, bar: 2, eventIndex: 4 });
    setTime(4.05); engine.frame();
    expect(engine.getTransport()).toMatchObject({ state: 'READY', ended: true });
    expect(engine.getSnapshot().tick).toBe(3840); // 끝나면 구간 처음으로
  });
});

describe('일시정지와 다시 시작 (6.1, 6.6)', () => {
  test('재생 중 일시정지: 모든 음 끄기, 지금 마디 처음 저장, 프레임은 멈춘 자리', async () => {
    create();
    await ensureAudio();
    engine.start(request());
    setTime(5); // tick 4761.6
    engine.pause();
    expect(engine.getTransport()).toMatchObject({ state: 'PAUSED', generation: 2, restartTick: 3840, restartReason: null, pauseReason: 'user', ended: false });
    expect(engine.getSnapshot().tick).toBeCloseTo(4761.6, 4);
    expect(engine.getSnapshot()).toMatchObject({ breath: 'ready', soundingMidi: [] });
    expect(ctx().oscillators.every(o => o.stops.length === 2)).toBe(true);
    expect(engine.clockKind()).toBeNull();
  });

  test('다시 시작: 저장한 마디 처음에서 예비박 한 마디 뒤 (예비박 끔 설정이어도)', async () => {
    create();
    await ensureAudio();
    engine.start(request({ countIn: false }));
    setTime(5);
    engine.pause();
    setTime(7);
    expect(engine.start(request({ countIn: false }), 'restart-point')).toEqual({ ok: true });
    expect(engine.getTransport()).toMatchObject({ state: 'COUNT_IN', generation: 3, restartTick: null, pauseReason: null });
    expect(engine.getSnapshot()).toMatchObject({ tick: 3840, bar: 2, countInBeat: 1 });
    // 첫 음(67)은 예비박 4박 뒤: 7.04 + 4 = 11.04
    const before = ctx().oscillators.length;
    setTime(11.0); engine.pump(); // 0.1초 앞 예약: 11.04 의 음이 자기 시각에 울리도록 나간다
    expect(ctx().oscillators).toHaveLength(before + 1);
    expect(ctx().oscillators.at(-1)?.frequency.value).toBeCloseTo(frequency(67), 6);
    expect(ctx().oscillators.at(-1)?.starts[0]).toBeCloseTo(11.04, 6);
  });

  test('예비박 중 일시정지: 저장하는 것은 시작하려던 마디', async () => {
    create();
    await ensureAudio();
    engine.start(request({ countIn: true, fromTick: 3840 }));
    expect(engine.getTransport().state).toBe('COUNT_IN');
    engine.pause();
    expect(engine.getTransport()).toMatchObject({ state: 'PAUSED', restartTick: 3840 });
  });

  test('붙임줄 한가운데 마디선: 묶음 첫 음의 마디 처음으로 되돌리고 이유는 tie', async () => {
    create();
    await ensureAudio();
    engine.start(request({ piece: tieAcrossBar() }));
    setTime(0.04 + 4000 / 960);
    engine.pause();
    expect(engine.getTransport()).toMatchObject({ restartTick: 0, restartReason: 'tie' });
  });

  test('손자리 이동 cue 한가운데 마디선: cue 시작 마디로, 이유는 cue', async () => {
    create();
    await ensureAudio();
    engine.start(request({ piece: moved() }));
    setTime(0.04 + 4500 / 960);
    engine.pause();
    expect(engine.getTransport()).toMatchObject({ restartTick: 0, restartReason: 'cue' });
  });

  test('다시 시작하면 이유(restartReason)는 지워진다', async () => {
    create();
    await ensureAudio();
    engine.start(request({ piece: tieAcrossBar() }));
    setTime(0.04 + 4000 / 960);
    engine.pause();
    engine.start(request({ piece: tieAcrossBar() }), 'restart-point');
    expect(engine.getTransport()).toMatchObject({ restartTick: null, restartReason: null });
  });

  test('일시정지 중 range-start 로 시작하면 구간 처음에서 새로 시작한다 (설정을 따름)', async () => {
    create();
    await ensureAudio();
    engine.start(request());
    setTime(5); engine.pause();
    engine.start(request({ countIn: false }), 'range-start');
    expect(engine.getTransport().state).toBe('PLAYING');
    expect(engine.getSnapshot().tick).toBe(0);
  });

  test('정지: 구간 처음으로, 저장한 지점·ended 없음, 세대가 오른다', async () => {
    create();
    await ensureAudio();
    engine.start(request());
    setTime(5); engine.pause();
    engine.stop('차시 바꾸기');
    expect(engine.getTransport()).toMatchObject({ state: 'READY', restartTick: null, ended: false, generation: 3 });
    expect(engine.getSnapshot()).toMatchObject({ tick: 0, breath: 'ready' });
  });

  test('정지한 뒤 늦게 도착한 예약·프레임은 아무것도 바꾸지 않는다 (세대)', async () => {
    create();
    await ensureAudio();
    engine.start(request());
    engine.stop();
    const count = ctx().oscillators.length;
    const snapshot = engine.getSnapshot();
    setTime(3); engine.pump(); engine.frame();
    expect(ctx().oscillators).toHaveLength(count);
    expect(engine.getSnapshot()).toBe(snapshot);
    expect(engine.getTransport().state).toBe('READY');
  });

  test('정지는 아직 울리지 않은 앞선 예약도 취소한다 (22.6-8)', async () => {
    create();
    await ensureAudio();
    engine.start(request({ piece: tied() }));
    const first = ctx().oscillators[0];
    expect(first.stops).toHaveLength(1);
    engine.stop();
    expect(first.stops).toHaveLength(2);
    expect(first.stops[1]).toBeLessThan(first.starts[0]); // 시작하기 전에 끊는다
  });

  test('설정을 바꾸면 재생 중에만 일시정지(config), 멈춰 있으면 아무 일도 없다', async () => {
    create();
    await ensureAudio();
    engine.configChanged();
    expect(engine.getTransport()).toBe(engine.getTransport());
    expect(engine.getTransport().state).toBe('READY');
    engine.start(request());
    engine.configChanged();
    expect(engine.getTransport()).toMatchObject({ state: 'PAUSED', pauseReason: 'config' });
    const same = engine.getTransport();
    engine.configChanged();
    expect(engine.getTransport()).toBe(same); // 일시정지 중에는 그대로
  });

  test('재생 중에 시작을 또 누르면 거절(running)하고 상태를 건드리지 않는다', async () => {
    create();
    await ensureAudio();
    engine.start(request());
    const state = engine.getTransport();
    expect(engine.start(request())).toEqual({ ok: false, reason: 'running' });
    expect(engine.getTransport()).toBe(state);
  });
});

describe('시작 거절 (음역·빠르기·구간·붙임줄)', () => {
  test.each([
    ['빠르기', { bpm: 200 }, 'bpm'],
    ['빈 구간', { fromTick: 960, toTick: 960 }, 'range'],
    ['붙임줄 중간 시작', { piece: tied(), fromTick: PPQ }, 'tie-boundary'],
    ['악기 음역 밖', { instrumentRange: { low: 62, high: 72 } }, 'instrument-range'],
  ] as const)('%s → 시작하지 않고 상태·소리를 그대로 둔다', async (_name, patch, reason) => {
    create();
    await ensureAudio();
    const before = engine.getTransport();
    expect(engine.start(request(patch))).toMatchObject({ ok: false, reason });
    expect(engine.getTransport()).toBe(before);
    expect(ctx().oscillators).toHaveLength(0);
    expect(engine.clockKind()).toBeNull();
  });
});

describe('무음 시계 (6.7, 원 설계서 18.7)', () => {
  test('손연습(모든 소리 꺼짐): 장치가 깨어 있어도 오실레이터 0개, 화면은 performance.now 로 진행', async () => {
    create();
    await ensureAudio();
    engine.start(request({ sound: SILENT, countIn: true }));
    expect(engine.clockKind()).toBe('silent');
    expect(engine.getTransport().state).toBe('COUNT_IN');
    expect(engine.getSnapshot()).toMatchObject({ countInBeat: 1, tick: 0 });
    ms = 2600; engine.frame(); // 시작 0.04 에서 2.56초 → 3박째
    expect(engine.getSnapshot().countInBeat).toBe(3);
    ms = 4100; engine.frame(); // 앵커 4.04 지남
    expect(engine.getTransport().state).toBe('PLAYING');
    expect(engine.getSnapshot().tick).toBeCloseTo(0.06 * 960, 4);
    expect(ctx().oscillators).toHaveLength(0);
    engine.pump();
    expect(ctx().oscillators).toHaveLength(0);
  });

  test('소리 장치를 못 깨웠으면(없음) 소리를 요청해도 무음 시계로 이어 가고, 장치를 만들지 않는다', () => {
    create();
    engine.start(request({ sound: { guide: true, countIn: true, beat: true } }));
    expect(engine.clockKind()).toBe('silent');
    expect(FakeContext.last).toBeNull();
    ms = 1040; engine.frame();
    expect(engine.getSnapshot().tick).toBeCloseTo(960, 4);
  });

  test('장치가 멈춰 있어도(suspended) 무음 시계로 시작한다', async () => {
    create();
    await ensureAudio();
    ctx().state = 'suspended';
    engine.start(request());
    expect(engine.clockKind()).toBe('silent');
    expect(ctx().oscillators).toHaveLength(0);
  });

  test('무음 시계로 끝까지 가면 READY(ended)', () => {
    create();
    engine.start(request({ sound: SILENT }));
    ms = 8100; engine.frame();
    expect(engine.getTransport()).toMatchObject({ state: 'READY', ended: true });
  });
});

describe('끼어들기: 예약이 크게 늦음 · 소리 장치 문제 · 창 전환 · 탭 숨김', () => {
  test('예약 시각이 크게 지났으면 지난 음을 몰아 내지 않고 일시정지한다(late) — 다시 시작 지점 저장', async () => {
    create();
    await ensureAudio();
    engine.start(request());
    expect(ctx().oscillators).toHaveLength(1);
    setTime(10); // 탭이 오래 숨었다 돌아옴
    engine.pump();
    expect(engine.getTransport()).toMatchObject({ state: 'PAUSED', pauseReason: 'late', restartTick: 3840 });
    expect(ctx().oscillators).toHaveLength(1); // 지난 음 일곱 개를 한꺼번에 내지 않았다
  });

  test('재생 중 소리 장치가 멈추면(suspended) 일시정지한다(error)', async () => {
    create();
    await ensureAudio();
    engine.start(request());
    ctx().state = 'suspended';
    engine.pump();
    expect(engine.getTransport()).toMatchObject({ state: 'PAUSED', pauseReason: 'error' });
  });

  test('창 전환(blur): 일시정지 + 손으로 누르던 음 모두 놓기, 돌아와도 저절로 다시 시작하지 않는다', async () => {
    const win = new FakeTarget();
    create({ win });
    await ensureAudio();
    engine.start(request());
    engine.audition(64, 'keyboard:Digit3');
    const held = ctx().oscillators.at(-1);
    expect(held?.stops).toHaveLength(0);
    win.dispatch('blur');
    expect(engine.getTransport()).toMatchObject({ state: 'PAUSED', pauseReason: 'blur' });
    expect(held?.stops).toHaveLength(1);
    win.dispatch('focus');
    setTime(3); engine.pump(); engine.frame();
    expect(engine.getTransport().state).toBe('PAUSED');
  });

  test('탭 숨김: hidden 일 때만 일시정지한다', async () => {
    const doc = new FakeTarget();
    create({ doc });
    await ensureAudio();
    engine.start(request());
    doc.dispatch('visibilitychange'); // 다시 보이게 된 사건
    expect(engine.getTransport().state).toBe('PLAYING');
    doc.hidden = true;
    doc.dispatch('visibilitychange');
    expect(engine.getTransport()).toMatchObject({ state: 'PAUSED', pauseReason: 'hidden' });
  });

  test('멈춰 있을 때 창 전환도 누르던 음은 놓는다', async () => {
    const win = new FakeTarget();
    create({ win });
    await ensureAudio();
    engine.audition(60, 'pointer:1');
    const held = ctx().oscillators[0];
    win.dispatch('blur');
    expect(held.stops).toHaveLength(1);
    expect(engine.getTransport().state).toBe('READY');
  });

  test('엔진을 치우면 소리 장치도 닫는다 (다음 ensureAudio 가 새로 만든다)', async () => {
    create();
    const context = await ensureAudio() as unknown as FakeContext;
    engine.dispose();
    expect(context.state).toBe('closed');
    expect(currentAudio()).toBeNull();
  });

  test('소리 장치가 새로 열리면 합성기도 새 장치에 다시 만든다', async () => {
    create();
    const first = await ensureAudio() as unknown as FakeContext;
    engine.audition(60, 'a');
    expect(first.oscillators).toHaveLength(1);
    closeAudio();
    const second = await ensureAudio() as unknown as FakeContext;
    expect(second).not.toBe(first);
    engine.audition(62, 'b');
    expect(second.oscillators, '새 장치에서 소리가 난다').toHaveLength(1);
    expect(first.oscillators).toHaveLength(1);
  });

  test('엔진을 치우면 창·문서 이벤트 연결도 끊는다', () => {
    const win = new FakeTarget();
    const doc = new FakeTarget();
    create({ win, doc });
    expect([win.count('blur'), doc.count('visibilitychange')]).toEqual([1, 1]);
    engine.dispose();
    expect([win.count('blur'), doc.count('visibilitychange')]).toEqual([0, 0]);
  });
});

describe('손으로 누른 음 (6.5)', () => {
  test('재생 중에도 건반을 누르면 소리가 난다, 일시정지해도 누르고 있는 음은 이어진다, 떼면 끝', async () => {
    create();
    await ensureAudio();
    engine.start(request());
    engine.audition(64, 'pointer:1');
    const held = ctx().oscillators.at(-1);
    expect(held?.type).toBe('triangle');
    expect(held?.frequency.value).toBeCloseTo(frequency(64), 6);
    engine.pause();
    expect(held?.stops).toHaveLength(0);
    engine.release('pointer:1');
    expect(held?.stops).toHaveLength(1);
  });

  test('정지는 손으로 누른 음까지 모두 끈다', async () => {
    create();
    await ensureAudio();
    engine.audition(60, 'keyboard:Digit1');
    const held = ctx().oscillators[0];
    engine.stop();
    expect(held.stops).toHaveLength(1);
  });

  test('시작할 때 손으로 누르던 음을 정리한다', async () => {
    create();
    await ensureAudio();
    engine.audition(60, 'keyboard:Digit1');
    const held = ctx().oscillators[0];
    engine.start(request());
    expect(held.stops).toHaveLength(1);
  });

  test('마지막에 누른 입력이 음을 가진다: 앞 입력을 놓아도 새 음은 이어진다', async () => {
    create();
    await ensureAudio();
    engine.audition(60, 'keyboard:Digit1');
    engine.audition(62, 'pointer:7');
    expect(ctx().oscillators[0].stops, '새 음을 누르면 앞 음은 끊긴다(한 번에 하나)').toHaveLength(1);
    engine.release('keyboard:Digit1');
    expect(ctx().oscillators[1].stops).toHaveLength(0);
    engine.release('pointer:7');
    expect(ctx().oscillators[1].stops).toHaveLength(1);
  });

  test('범위 밖 번호나 정수가 아닌 값은 소리 내지 않는다', async () => {
    create();
    await ensureAudio();
    for (const midi of [-1, 128, 60.5, Number.NaN]) engine.audition(midi, 'x');
    expect(ctx().oscillators).toHaveLength(0);
  });

  test('소리 장치가 깨어 있지 않으면 소리 내지 않고, 장치를 만들지도 않는다', () => {
    create();
    engine.audition(60, 'keyboard:Digit1');
    expect(FakeContext.last).toBeNull();
  });
});

describe('음량 (6.7)', () => {
  test('두 갈래: 시범음 = volume, 박자 소리 = volume × beatVolume (처음 값 0.25 / 0.125)', async () => {
    create();
    await ensureAudio();
    engine.audition(60, 'a'); // 합성기가 만들어진다
    expect([ctx().gains[0].gain.value, ctx().gains[1].gain.value]).toEqual([0.25, 0.125]);
  });
  test('합성기를 만들기 전에 바꾼 값도 기억했다가 적용한다', async () => {
    create();
    engine.setVolume(0.3, 1);
    await ensureAudio();
    engine.audition(60, 'a');
    expect([ctx().gains[0].gain.value, ctx().gains[1].gain.value]).toEqual([0.3, 0.3]);
  });
  test('재생 중 바꾸면 바로 적용한다(멈추지 않음)', async () => {
    create();
    await ensureAudio();
    engine.start(request());
    engine.setVolume(0.4, 0.5);
    expect(ctx().gains[0].gain.targets).toEqual([0.4]);
    expect(ctx().gains[1].gain.targets).toEqual([0.2]);
    expect(engine.getTransport().state).toBe('PLAYING');
  });
  test('0~1 로 자른다', async () => {
    create();
    await ensureAudio();
    engine.audition(60, 'a');
    const levels = () => ctx().gains.slice(0, 2).map(gain => gain.gain.targets.at(-1)); // 0번 시범음선, 1번 박자 소리선
    engine.setVolume(5, 5);
    expect(levels()).toEqual([1, 1]);
    engine.setVolume(-1, -1);
    expect(levels()).toEqual([0, 0]);
    engine.setVolume(0.5, 5); // 박자 소리 비율도 1 을 넘지 않는다: 0.5 × 1
    expect(levels()).toEqual([0.5, 0.5]);
    engine.setVolume(0.5, -2);
    expect(levels()).toEqual([0.5, 0]);
  });
  test('화면 늦추기는 음수를 0 으로 본다', async () => {
    create();
    await ensureAudio();
    engine.setLatency(-50);
    engine.start(request());
    setTime(1.04); engine.frame();
    expect(engine.getSnapshot().tick).toBeCloseTo(960, 4);
  });
  test('화면 늦추기: 보이는 tick 이 설정만큼 늦다', async () => {
    create();
    await ensureAudio();
    engine.setLatency(500);
    engine.start(request());
    setTime(1.54); engine.frame(); // 1.54 − 0.04 − 0.5 = 1.0초 → 960 tick
    expect(engine.getSnapshot().tick).toBeCloseTo(960, 4);
  });
});

describe('구독 (useSyncExternalStore 용)', () => {
  test('프레임이 바뀔 때만 알리고, 같은 프레임이면 알리지 않는다', async () => {
    create();
    await ensureAudio();
    let notified = 0;
    engine.subscribe(() => { notified++; });
    engine.start(request({ countIn: true }));
    const afterStart = notified;
    expect(afterStart).toBeGreaterThan(0);
    setTime(0.5); engine.frame(); // 예비박 1박째 그대로
    expect(notified).toBe(afterStart);
    setTime(1.2); engine.frame(); // 2박째
    expect(notified).toBe(afterStart + 1);
  });
  test('getSnapshot 은 바뀌기 전까지 같은 객체를 돌려준다', async () => {
    create();
    await ensureAudio();
    engine.start(request({ countIn: true }));
    const a = engine.getSnapshot();
    setTime(0.2); engine.frame();
    expect(engine.getSnapshot()).toBe(a);
  });
  test('상태 구독은 상태가 바뀔 때만 알린다 (재생 중 프레임 변화는 알리지 않음)', async () => {
    create();
    await ensureAudio();
    const states: string[] = [];
    engine.subscribeTransport(() => states.push(engine.getTransport().state));
    engine.start(request());
    setTime(0.5); engine.frame();
    setTime(1.5); engine.frame();
    engine.pause();
    engine.stop();
    expect(states).toEqual(['PLAYING', 'PAUSED', 'READY']);
  });
  test('구독을 풀면 더 알리지 않는다', async () => {
    create();
    await ensureAudio();
    let notified = 0;
    const off = engine.subscribe(() => { notified++; });
    off();
    engine.start(request());
    expect(notified).toBe(0);
  });
  test('상태가 바뀌면 일반 구독도 함께 깨운다 (화면은 하나만 구독해도 된다)', async () => {
    create();
    await ensureAudio();
    let notified = 0;
    engine.subscribe(() => { notified++; });
    engine.start(request({ sound: SILENT }));
    engine.pause();
    expect(notified).toBeGreaterThanOrEqual(2);
  });
});

describe('합성음: 음량선 · 1.x 음색 값 (결정 2.5 e)', () => {
  test('시범음은 시범음선(0번), 예비박·박자 소리는 박자 소리선(1번)에 이어진다', async () => {
    create();
    await ensureAudio();
    engine.start(request({ countIn: true, sound: { guide: true, countIn: true, beat: false } }));
    const [guideBus, beatBus] = ctx().gains;
    expect(ctx().oscillators[0].bus, '예비박 첫 박').toBe(beatBus);
    for (const seconds of [1, 2, 3, 4]) { setTime(seconds); engine.pump(); } // 시간을 한 박씩 흘린다(건너뛰면 '늦음'으로 멈춘다). 첫 음은 4.04
    const note = ctx().oscillators.find(o => o.type === 'triangle');
    expect(note?.bus, '시범음').toBe(guideBus);
    engine.audition(64, 'pointer:1');
    expect(ctx().oscillators.at(-1)?.bus, '손으로 누른 음').toBe(guideBus);
  });

  test('시범음: 삼각파, 최대 0.4, 어택 8ms, 끝 12ms 전부터 해제, 길이의 94%', async () => {
    create();
    await ensureAudio();
    engine.start(request());
    const voice = ctx().oscillators[0];
    expect(voice.type).toBe('triangle');
    expect(voice.frequency.value).toBeCloseTo(frequency(60), 6);
    const { sets, ramps } = voice.voiceGain.gain;
    expect(sets[0]).toEqual([0, 0.04]);
    expect(ramps[0][0]).toBe(0.4);
    expect(ramps[0][1]).toBeCloseTo(0.048, 9);
    expect(sets[1][0]).toBe(0.4);
    expect(sets[1][1]).toBeCloseTo(0.04 + 0.94 - 0.012, 9);
    expect(ramps[1][0]).toBe(0);
    expect(ramps[1][1]).toBeCloseTo(0.04 + 0.94, 9);
    expect(voice.stops[0]).toBeCloseTo(0.04 + 0.94 + 0.01, 9);
  });

  test('예비박 클릭: 사인파, 최대 0.3, 첫 박 1500Hz · 나머지 1000Hz, 0.045초', async () => {
    create();
    await ensureAudio();
    engine.start(request({ countIn: true, bpm: 120, sound: { guide: false, countIn: true, beat: false } }));
    for (const seconds of [0.5, 1.0]) { setTime(seconds); engine.pump(); }
    const [first, second] = ctx().oscillators;
    expect([first.type, first.frequency.value, second.frequency.value]).toEqual(['sine', 1500, 1000]);
    expect(first.voiceGain.gain.ramps[0][0]).toBe(0.3);
    expect(first.voiceGain.gain.ramps[1][1]).toBeCloseTo(0.04 + 0.045, 9);
  });

  test('손으로 누른 음: 삼각파, 최대 0.4, 해제 시간이 없다(떼면 12ms 로 끈다)', async () => {
    create();
    await ensureAudio();
    engine.audition(64, 'pointer:1');
    const voice = ctx().oscillators[0];
    expect(voice.type).toBe('triangle');
    expect(voice.voiceGain.gain.ramps).toEqual([[0.4, 0.008]]);
    expect(voice.stops).toEqual([]);
    engine.release('pointer:1');
    expect(voice.voiceGain.gain.ramps.at(-1)).toEqual([0, 0.012]);
    expect(voice.stops).toEqual([0.015]);
  });
});

describe('합성기 단독', () => {
  test('소리 장치가 깨어 있지 않으면 음을 만들지 않는다', async () => {
    const context = await ensureAudio() as unknown as FakeContext;
    const synth = new Synth(context as unknown as AudioContext, 0.25, 0.5);
    context.state = 'suspended';
    synth.hold(60, 'a');
    synth.note({ kind: 'note', at: 0, duration: 1, midi: 60 }, 0);
    synth.click({ kind: 'click', role: 'beat', at: 0, duration: 0.035, accent: true }, 0);
    expect(context.oscillators).toHaveLength(0);
  });
});

describe('타이머와 정지 (22.6-8)', () => {
  test('25ms 타이머가 예약기를 돌린다: 시간이 흐르면 다음 음이 소리 장치로 간다', async () => {
    vi.useFakeTimers();
    try {
      create();
      await ensureAudio();
      engine.start(request()); // 60 BPM: 음은 0.04, 1.04 …
      expect(ctx().oscillators).toHaveLength(1);
      setTime(0.95); // 다음 음(1.04)이 0.1초 앞 안으로 들어온다
      vi.advanceTimersByTime(25);
      expect(ctx().oscillators).toHaveLength(2);
      expect(ctx().oscillators[1].starts[0]).toBeCloseTo(1.04, 9);
    } finally { vi.useRealTimers(); }
  });

  test('정지·일시정지·엔진 치우기는 타이머를 모두 끈다', async () => {
    vi.useFakeTimers();
    try {
      create();
      await ensureAudio();
      engine.start(request());
      expect(vi.getTimerCount()).toBeGreaterThan(0);
      engine.pause();
      expect(vi.getTimerCount(), '일시정지').toBe(0);
      engine.start(request(), 'restart-point');
      expect(vi.getTimerCount()).toBeGreaterThan(0);
      engine.stop();
      expect(vi.getTimerCount(), '정지').toBe(0);
      engine.start(request());
      engine.dispose();
      expect(vi.getTimerCount(), '치우기').toBe(0);
    } finally { vi.useRealTimers(); }
  });

  test('반복 바퀴를 돌아도 앞 바퀴의 타이머가 남지 않는다', async () => {
    vi.useFakeTimers();
    try {
      create();
      await ensureAudio();
      engine.start(request({ repeat: true }));
      const first = vi.getTimerCount();
      setTime(8.05); engine.frame(); // 첫 바퀴 끝 → 같은 재생의 다음 바퀴
      expect(engine.getTransport()).toMatchObject({ state: 'COUNT_IN', generation: 1 });
      expect(vi.getTimerCount(), '앞 바퀴의 타이머는 꺼졌다').toBe(first);
      engine.stop();
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  test('정지하면 화면은 구간 처음(fromTick)으로 돌아간다', async () => {
    create();
    await ensureAudio();
    engine.start(request({ fromTick: 3840 }));
    setTime(1.5); engine.frame();
    expect(engine.getSnapshot().tick).toBeGreaterThan(3840);
    engine.stop();
    expect(engine.getSnapshot()).toMatchObject({ tick: 3840, bar: 2, breath: 'ready', soundingMidi: [] });
  });

  test('일시정지 중에 정지해도 화면은 구간 처음', async () => {
    create();
    await ensureAudio();
    engine.start(request({ fromTick: 3840 }));
    setTime(1.5);
    engine.pause();
    engine.stop();
    expect(engine.getSnapshot().tick).toBe(3840);
  });
});

describe('소리 장치 하나 (ensureAudio)', () => {
  test('앱에 하나: 여러 번 불러도 같은 장치, 보기만 할 때는 만들지 않는다', async () => {
    expect(currentAudio()).toBeNull();
    expect(FakeContext.last).toBeNull();
    const first = await ensureAudio();
    expect(await ensureAudio()).toBe(first);
    expect(currentAudio()).toBe(first);
    expect(first.state).toBe('running');
  });
  test('밖에서 닫힌 장치는 쓰지 않고 새로 만든다 (보기에서도 없는 것으로 본다)', async () => {
    const first = await ensureAudio() as unknown as FakeContext;
    first.state = 'closed';
    expect(currentAudio()).toBeNull();
    const second = await ensureAudio();
    expect(second).not.toBe(first);
    expect((second as unknown as FakeContext).state).toBe('running');
  });
  test('closeAudio 는 장치를 실제로 닫는다', async () => {
    const context = await ensureAudio() as unknown as FakeContext;
    closeAudio();
    await Promise.resolve();
    expect(context.state).toBe('closed');
  });
  test('멈춰 있으면 깨운다', async () => {
    const context = await ensureAudio() as unknown as FakeContext;
    context.state = 'suspended';
    await ensureAudio();
    expect(context.state).toBe('running');
  });
  test('닫으면 보기에서도 사라지고, 다음에 새 장치를 만든다', async () => {
    const first = await ensureAudio();
    closeAudio();
    expect(currentAudio()).toBeNull();
    expect(await ensureAudio()).not.toBe(first);
  });
  test('깨우지 못하면 예외를 그대로 던진다 (부른 쪽이 무음으로 이어 간다)', async () => {
    const context = await ensureAudio() as unknown as FakeContext;
    context.state = 'suspended';
    const original = FakeContext.prototype.resume;
    FakeContext.prototype.resume = async () => { throw new Error('막힘'); };
    try {
      await expect(ensureAudio()).rejects.toThrow('막힘');
    } finally { FakeContext.prototype.resume = original; }
  });
});

describe('프레임 계산 frameAt · cueAt (6.8)', () => {
  const live = { countInBeat: null, live: true } as const;
  test('bar·beat 는 1부터', () => {
    expect(frameAt(steps(), 0, live)).toMatchObject({ bar: 1, beat: 1 });
    expect(frameAt(steps(), 5 * PPQ, live)).toMatchObject({ bar: 2, beat: 2 });
    expect(frameAt(steps(), 4 * PPQ - 1, live)).toMatchObject({ bar: 1, beat: 4 });
  });
  test('숨 상태: 음이면 exhale, 쉼이면 rest, 멈춤·예비박이면 ready', () => {
    const piece = moved();
    expect(frameAt(piece, 100, live).breath).toBe('exhale');
    expect(frameAt(piece, 3000, live).breath).toBe('rest');
    expect(frameAt(piece, 100, { countInBeat: null, live: false }).breath).toBe('ready');
    expect(frameAt(piece, 100, { countInBeat: 2, live: true }).breath).toBe('ready');
  });
  test('소리 나는 음: 재생 중인 음만, 쉼·멈춤·예비박에는 비어 있다', () => {
    const piece = moved();
    expect(frameAt(piece, 100, live).soundingMidi).toEqual([60]);
    expect(frameAt(piece, 3000, live).soundingMidi).toEqual([]);
    expect(frameAt(piece, 100, { countInBeat: null, live: false }).soundingMidi).toEqual([]);
    expect(frameAt(piece, 100, { countInBeat: 1, live: true }).soundingMidi).toEqual([]);
  });
  test('eventIndex: 곡 끝(마지막 tick 이후)이면 -1', () => {
    expect(frameAt(steps(), 8 * PPQ, live).eventIndex).toBe(-1);
    expect(frameAt(steps(), 8 * PPQ - 1, live).eventIndex).toBe(7);
  });
  test('손자리는 cue 가 끝난 뒤에 바뀐다', () => {
    expect(frameAt(moved(), 4199, live).position).toBe('c-position');
    expect(frameAt(moved(), 4200, live).position).toBe('f-position');
  });
  test('cue: 떼기 10% · 들기 20% · 이동 50% · 준비 20% (4.7)', () => {
    const piece = moved(); // cue 3500~4200 (700 tick): 단계 경계는 3570 · 3710 · 4060
    const at = (tick: number) => cueAt(piece, tick);
    expect(at(3499)).toBeNull();
    expect(at(4200)).toBeNull();
    expect(at(3500)).toEqual({ step: 0, progress: 0 });
    expect(at(3569)?.step).toBe(0);
    expect(at(3570)).toEqual({ step: 1, progress: 0 }); // 10%
    expect(at(3640)?.step).toBe(1);
    expect(at(3640)?.progress).toBeCloseTo(0.5, 6);
    expect(at(3709)?.step).toBe(1);
    expect(at(3710)?.step).toBe(2); // 30%
    expect(at(3885)?.step).toBe(2);
    expect(at(3885)?.progress).toBeCloseTo(0.5, 6);
    expect(at(4025)?.step).toBe(2); // 75%: 이동이 아직 끝나지 않았다
    expect(at(4059)?.step).toBe(2);
    expect(at(4060)?.step).toBe(3); // 80%
    expect(at(4199)?.step).toBe(3);
    expect(at(4199)?.progress).toBeGreaterThan(0.99);
  });
  test('cue 가 없는 곡은 항상 null', () => {
    expect(cueAt(steps(), 100)).toBeNull();
  });
  test.each<[string, Partial<PlaybackFrame>]>([
    ['tick', { tick: 101 }], ['bar', { bar: 2 }], ['beat', { beat: 2 }], ['eventIndex', { eventIndex: 3 }],
    ['position', { position: 'f-position' }], ['breath', { breath: 'rest' }], ['countInBeat', { countInBeat: 2 }],
    ['소리 나는 음 개수', { soundingMidi: [60, 62] }], ['소리 나는 음 값', { soundingMidi: [62] }],
    ['cue 없음', { cue: null }], ['cue 단계', { cue: { step: 2, progress: 0.5 } }], ['cue 진행', { cue: { step: 1, progress: 0.9 } }],
  ])('프레임이 %s 만 달라도 다른 프레임이다', (_name, patch) => {
    const base: PlaybackFrame = { ...frameAt(moved(), 100, live), cue: { step: 1, progress: 0.5 } };
    expect(base.soundingMidi).toEqual([60]);
    expect(sameFrame(base, { ...base })).toBe(true);
    expect(sameFrame(base, { ...base, ...patch })).toBe(false);
  });
  test('같은 프레임 비교', () => {
    const a = frameAt(steps(), 100, live);
    expect(sameFrame(a, frameAt(steps(), 100, live))).toBe(true);
    expect(sameFrame(a, frameAt(steps(), 101, live))).toBe(false);
    expect(sameFrame(a, frameAt(steps(), 100, { countInBeat: null, live: false }))).toBe(false);
    expect(sameFrame(frameAt(moved(), 3600, live), frameAt(moved(), 3640, live))).toBe(false); // cue 진행값이 다르다
    expect(sameFrame(IDLE_FRAME, IDLE_FRAME)).toBe(true);
  });
  test('처음(재생 전) 프레임: 도 자리, 숨 준비, 소리 없음', () => {
    expect(IDLE_FRAME).toMatchObject({ tick: 0, bar: 1, beat: 1, eventIndex: -1, soundingMidi: [], position: 'c-position', cue: null, breath: 'ready', countInBeat: null });
    create();
    expect(engine.getSnapshot()).toBe(IDLE_FRAME);
  });
});
