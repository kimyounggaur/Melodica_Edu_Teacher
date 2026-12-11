// 시계·예약기 시험 (설계서 N2-2, 원 설계서 22.5~22.6). 소리 장치 없이 계산만 확인한다.
import { describe, expect, test } from 'vitest';
import { PPQ } from '../../src/music/domain';
import { START_LEAD, openClock, type ClockEnv } from '../../src/engine/clocks';
import { beatClicks, countInClicks } from '../../src/engine/metronome';
import {
  LOOKAHEAD, NOTE_GAP, TOO_LATE, Scheduler, buildSchedule, checkRun, restartPoint,
  type RunRequest, type ScheduleItem, type SoundParts,
} from '../../src/engine/scheduler';
import { moved, note, steps, tieAcrossBar, tied, tongue4 } from '../support/pieces';

type FakeContext = { currentTime: number; getOutputTimestamp?: () => { contextTime?: number; performanceTime?: number } };
const env = (context: FakeContext | null, perf = { ms: 0 }, latencyMs = 0): ClockEnv => ({
  context: context as unknown as AudioContext | null, perfNow: () => perf.ms, latencyMs: () => latencyMs,
});
const audioClock = (spec: { bpm: number; fromTick?: number; countInBeats?: number; generation?: number }, now = 0) =>
  openClock('audio', env({ currentTime: now }), { fromTick: spec.fromTick ?? 0, bpm: spec.bpm, generation: spec.generation ?? 1, countInBeats: spec.countInBeats ?? 0 });
const ALL: SoundParts = { guide: true, countIn: true, beat: true };
const only = (part: keyof SoundParts): SoundParts => ({ guide: false, countIn: false, beat: false, [part]: true });

describe('시계: 예약 시각 = anchorTime + (tick − anchorTick) / PPQ × 60 / bpm', () => {
  test.each([[60, 1], [120, 0.5], [90, 60 / 90], [40, 1.5]])('%i BPM 에서 한 박 = %f 초', (bpm, seconds) => {
    const { clock } = audioClock({ bpm }, 3);
    expect(clock.timeOf(PPQ) - clock.timeOf(0)).toBeCloseTo(seconds, 10);
    expect(clock.timeOf(0)).toBeCloseTo(3 + START_LEAD, 10);
    expect(clock.timeOf(5 * PPQ)).toBeCloseTo(3 + START_LEAD + 5 * seconds, 10);
  });
  test('tickAt 은 timeOf 의 거꾸로', () => {
    const { clock } = audioClock({ bpm: 80, fromTick: 3840 }, 1.25);
    for (const tick of [3840, 4000, 5000, 7680]) expect(clock.tickAt(clock.timeOf(tick))).toBeCloseTo(tick, 6);
  });
  test('앵커 tick 이 0 이 아니어도 앵커 시각에 그 tick 이 울린다', () => {
    const { clock } = audioClock({ bpm: 60, fromTick: 3840 }, 2);
    expect(clock.timeOf(3840)).toBeCloseTo(2 + START_LEAD, 10);
    expect(clock.timeOf(3840 + PPQ)).toBeCloseTo(3 + START_LEAD, 10);
  });
  test('예비박이 있으면 첫 박은 시작 여유 뒤, 앵커는 한 마디 뒤', () => {
    const { clock, countInStart } = audioClock({ bpm: 120, countInBeats: 4 }, 10);
    expect(countInStart).toBeCloseTo(10 + START_LEAD, 10);
    expect(clock.anchorTime).toBeCloseTo(10 + START_LEAD + 4 * 0.5, 10);
  });
  test('예비박이 없으면 countInStart 는 null', () => {
    expect(audioClock({ bpm: 120 }).countInStart).toBeNull();
  });
  test('기록: bpm·세대·앵커 tick', () => {
    const { clock } = audioClock({ bpm: 72, fromTick: 960, generation: 9 });
    expect([clock.kind, clock.bpm, clock.generation, clock.anchorTick]).toEqual(['audio', 72, 9, 960]);
  });
});

describe('시계: 무음 시계(performance.now) 와 화면 시각', () => {
  test('SilentClock 은 perfNow 를 초로 쓰고, 출력 지연이 없다', () => {
    const perf = { ms: 5000 };
    const { clock } = openClock('silent', env(null, perf, 250), { fromTick: 0, bpm: 60, generation: 1, countInBeats: 0 });
    expect(clock.kind).toBe('silent');
    expect(clock.now()).toBe(5);
    expect(clock.displayNow()).toBe(5);
    expect(clock.timeOf(0)).toBeCloseTo(5 + START_LEAD, 10);
    perf.ms = 6000;
    expect(clock.now()).toBe(6);
  });
  test('audio 로 열라 해도 장치가 없으면 무음 시계가 된다', () => {
    expect(openClock('audio', env(null), { fromTick: 0, bpm: 60, generation: 1, countInBeats: 0 }).clock.kind).toBe('silent');
  });
  test('AudioClock 화면 시각 = currentTime − 늦추기(설정)', () => {
    const context: FakeContext = { currentTime: 4 };
    const { clock } = openClock('audio', env(context, { ms: 0 }, 200), { fromTick: 0, bpm: 60, generation: 1, countInBeats: 0 });
    expect(clock.displayNow()).toBeCloseTo(3.8, 10);
    expect(clock.now()).toBe(4);
  });
  test('브라우저가 출력 시각을 알려 주면 그것을 쓴다 (소리가 실제로 나가는 시각)', () => {
    const perf = { ms: 1000 };
    const context: FakeContext = { currentTime: 4, getOutputTimestamp: () => ({ contextTime: 3.9, performanceTime: 900 }) };
    const { clock } = openClock('audio', env(context, perf, 0), { fromTick: 0, bpm: 60, generation: 1, countInBeats: 0 });
    // 3.9 + (1000 − 900) / 1000 = 4.0 → currentTime 과 같다
    expect(clock.displayNow()).toBeCloseTo(4, 10);
    perf.ms = 950; // 출력이 currentTime 보다 늦다: 3.9 + 0.05 = 3.95
    expect(clock.displayNow()).toBeCloseTo(3.95, 10);
  });
  test('출력 시각이 currentTime 보다 앞서 보여도 currentTime 을 넘지 않는다', () => {
    const context: FakeContext = { currentTime: 4, getOutputTimestamp: () => ({ contextTime: 3.9, performanceTime: 100 }) };
    const { clock } = openClock('audio', env(context, { ms: 1000 }), { fromTick: 0, bpm: 60, generation: 1, countInBeats: 0 });
    expect(clock.displayNow()).toBe(4);
  });
  test('출력 시각이 0 이거나 숫자가 아니면(아직 모름) currentTime 으로 돌아간다', () => {
    const zero: FakeContext = { currentTime: 4, getOutputTimestamp: () => ({ contextTime: 0, performanceTime: 0 }) };
    const none: FakeContext = { currentTime: 4, getOutputTimestamp: () => ({}) };
    for (const context of [zero, none])
      expect(openClock('audio', env(context), { fromTick: 0, bpm: 60, generation: 1, countInBeats: 0 }).clock.displayNow()).toBe(4);
  });
});

describe('박자 소리 · 예비박 계산', () => {
  test('예비박: 한 마디의 박 수만큼, 첫 박만 강세, 박 간격은 60/bpm', () => {
    const items = countInClicks(3, 90, 2);
    expect(items.map(i => i.accent)).toEqual([true, false, false]);
    expect(items.map(i => Number(i.at.toFixed(6)))).toEqual([2, Number((2 + 60 / 90).toFixed(6)), Number((2 + 120 / 90).toFixed(6))]);
    expect(items.every(i => i.role === 'count-in' && i.duration === 0.045)).toBe(true);
  });
  test('박자 소리: 구간 안의 매 박, 마디 첫 박이 강세', () => {
    const { clock } = audioClock({ bpm: 120 });
    const items = beatClicks(4, 0, 8 * PPQ, tick => clock.timeOf(tick));
    expect(items).toHaveLength(8);
    expect(items.map(i => i.accent)).toEqual([true, false, false, false, true, false, false, false]);
    expect(items.every(i => i.role === 'beat' && i.duration === 0.035)).toBe(true);
  });
  test('3박자는 세 박마다 강세', () => {
    const { clock } = audioClock({ bpm: 60 });
    expect(beatClicks(3, 0, 6 * PPQ, tick => clock.timeOf(tick)).map(i => i.accent)).toEqual([true, false, false, true, false, false]);
  });
  test('구간이 마디 중간에서 시작해도 강세는 곡 안의 박 번호로 센다', () => {
    const { clock } = audioClock({ bpm: 60, fromTick: 2 * PPQ });
    expect(beatClicks(4, 2 * PPQ, 6 * PPQ, tick => clock.timeOf(tick)).map(i => i.accent)).toEqual([false, false, true, false]);
  });
});

describe('예약 목록 buildSchedule', () => {
  const plan = (piece = steps(), sound = ALL, withCountIn = false, to = piece.totalTicks) => ({ piece, sound, to, withCountIn });
  const times = (items: ScheduleItem[]) => items.map(i => Number(i.at.toFixed(6)));

  test('60 BPM 작은 계단: 음 시작은 1초 간격', () => {
    const { clock, countInStart } = audioClock({ bpm: 60 });
    const items = buildSchedule(plan(steps(), only('guide')), clock, countInStart);
    expect(items.every(i => i.kind === 'note')).toBe(true);
    expect(times(items)).toEqual(Array.from({ length: 8 }, (_, i) => Number((START_LEAD + i).toFixed(6))));
    expect(items.map(i => (i.kind === 'note' ? i.midi : 0))).toEqual([60, 62, 64, 65, 67, 65, 64, 62]);
  });
  test('붙임줄 묶음은 한 음으로 합쳐 한 번만 시작하고 두 박 길이를 가진다', () => {
    const { clock } = audioClock({ bpm: 120 });
    const items = buildSchedule(plan(tied(), only('guide')), clock, null);
    expect(items).toHaveLength(2);
    const [first, second] = items;
    expect(first).toMatchObject({ kind: 'note', midi: 60 });
    expect(first.kind === 'note' && first.duration).toBeCloseTo(1, 10); // 2박 × 0.5초, 붙임줄이라 94%로 줄이지 않는다
    expect(second.kind === 'note' && second.duration).toBeCloseTo(0.5 * NOTE_GAP, 10);
  });
  test('텅잉(keyHoldGroupId)은 어택 네 번: 음마다 따로 시작한다', () => {
    const { clock } = audioClock({ bpm: 60 });
    const items = buildSchedule(plan(tongue4(), only('guide')), clock, null);
    expect(items).toHaveLength(4);
    expect(times(items)).toEqual([0, 1, 2, 3].map(i => Number((START_LEAD + i).toFixed(6))));
  });
  test('붙임줄이 아닌 음은 길이의 94%만 울린다 (음 사이 분리)', () => {
    const { clock } = audioClock({ bpm: 60 });
    const [first] = buildSchedule(plan(steps(), only('guide')), clock, null);
    expect(first.kind === 'note' && first.duration).toBeCloseTo(NOTE_GAP, 10);
  });
  test('쉼에는 음이 없다', () => {
    const { clock } = audioClock({ bpm: 60 });
    expect(buildSchedule(plan(tied(), only('guide')), clock, null).some(i => i.kind === 'note' && i.midi === 0)).toBe(false);
    expect(buildSchedule(plan(tied(), only('guide')), clock, null)).toHaveLength(2); // 합친 도 + 레, 쉼은 없음
  });
  test('소리 계획에 따라 시범음·예비박·박자 소리만 담는다', () => {
    const { clock, countInStart } = audioClock({ bpm: 60, countInBeats: 4 });
    const kinds = (sound: SoundParts) => {
      const items = buildSchedule(plan(steps(), sound, true), clock, countInStart);
      return { notes: items.filter(i => i.kind === 'note').length, countIn: items.filter(i => i.kind === 'click' && i.role === 'count-in').length, beats: items.filter(i => i.kind === 'click' && i.role === 'beat').length };
    };
    expect(kinds(ALL)).toEqual({ notes: 8, countIn: 4, beats: 8 });
    expect(kinds(only('guide'))).toEqual({ notes: 8, countIn: 0, beats: 0 });
    expect(kinds(only('countIn'))).toEqual({ notes: 0, countIn: 4, beats: 0 });
    expect(kinds(only('beat'))).toEqual({ notes: 0, countIn: 0, beats: 8 });
    expect(kinds({ guide: false, countIn: false, beat: false })).toEqual({ notes: 0, countIn: 0, beats: 0 });
  });
  test('예비박이 없는 시작에는 예비박 소리를 넣지 않는다 (소리 계획이 켜져 있어도)', () => {
    const { clock } = audioClock({ bpm: 60 });
    const items = buildSchedule(plan(steps(), ALL, false), clock, null);
    expect(items.some(i => i.kind === 'click' && i.role === 'count-in')).toBe(false);
    // withCountIn 이 꺼져 있으면 첫 박 시각이 넘어와도 넣지 않는다 (두 값이 어긋나도 withCountIn 이 정한다)
    const stray = buildSchedule(plan(steps(), ALL, false), clock, START_LEAD);
    expect(stray.some(i => i.kind === 'click' && i.role === 'count-in')).toBe(false);
  });
  test('예비박 소리는 음보다 먼저, 시각 순으로 정렬된다', () => {
    const { clock, countInStart } = audioClock({ bpm: 60, countInBeats: 4 });
    const items = buildSchedule(plan(steps(), ALL, true), clock, countInStart);
    expect(items.map(i => i.at)).toEqual([...items.map(i => i.at)].sort((a, b) => a - b));
    expect(items[0]).toMatchObject({ kind: 'click', role: 'count-in', accent: true });
    // 음 첫 소리는 예비박이 끝난 시각(앵커)에 울린다
    expect(items.find(i => i.kind === 'note')?.at).toBeCloseTo(clock.anchorTime, 10);
  });
  test('같은 시각의 박자 소리와 음은 박자 소리가 먼저 (1.x 와 같은 순서)', () => {
    const { clock } = audioClock({ bpm: 60 });
    const items = buildSchedule(plan(steps(), ALL, false), clock, null);
    expect(items[0].kind).toBe('click');
    expect(items[1].kind).toBe('note');
  });
  test('시작 tick(다시 시작 지점) 이전의 음은 넣지 않고, 구간 끝(to) 이후도 넣지 않는다', () => {
    const { clock } = audioClock({ bpm: 60, fromTick: 4 * PPQ });
    const items = buildSchedule(plan(steps(), only('guide'), false, 6 * PPQ), clock, null);
    expect(items.map(i => (i.kind === 'note' ? i.midi : 0))).toEqual([67, 65]);
    expect(items[0].at).toBeCloseTo(START_LEAD, 10);
  });
  test('박자 소리도 시작 tick 부터 to 까지만', () => {
    const { clock } = audioClock({ bpm: 60, fromTick: 4 * PPQ });
    const items = buildSchedule(plan(steps(), only('beat'), false, 7 * PPQ), clock, null);
    expect(items).toHaveLength(3);
    expect(items.map(i => i.kind === 'click' && i.accent)).toEqual([true, false, false]); // 5박째(마디 첫 박)부터
  });
  test('모든 예약에 세대 번호가 붙는다 (22.6-9)', () => {
    const { clock, countInStart } = audioClock({ bpm: 60, countInBeats: 4, generation: 42 });
    expect(buildSchedule(plan(steps(), ALL, true), clock, countInStart).every(i => i.generation === 42)).toBe(true);
  });
  test('붙임줄 묶음이 시작 tick 앞에서 시작하면 넣지 않는다 (마디 중간 시작은 시작 전에 막힌다)', () => {
    const { clock } = audioClock({ bpm: 60, fromTick: 4 * PPQ });
    expect(buildSchedule(plan(tieAcrossBar(), only('guide')), clock, null)).toHaveLength(0);
  });
  test('음 기준 한 곡 전체는 120 BPM 에서 두 배 빠르다', () => {
    const a = buildSchedule(plan(steps(), only('guide')), audioClock({ bpm: 60 }).clock, null);
    const b = buildSchedule(plan(steps(), only('guide')), audioClock({ bpm: 120 }).clock, null);
    expect((a[7].at - START_LEAD) / (b[7].at - START_LEAD)).toBeCloseTo(2, 10);
  });
});

describe('예약기 Scheduler', () => {
  const make = (items: ScheduleItem[], at: { now: number; generation: number }) => {
    const emitted: { item: ScheduleItem; at: number }[] = [];
    const scheduler = new Scheduler(items, { now: () => at.now, generation: () => at.generation, emit: (item, when) => emitted.push({ item, at: when }) });
    return { scheduler, emitted };
  };
  const clickAt = (at: number, generation = 1): ScheduleItem => ({ kind: 'click', role: 'beat', at, duration: 0.035, accent: false, generation });

  test('0.1초 앞까지만 예약한다', () => {
    const state = { now: 0, generation: 1 };
    const { scheduler, emitted } = make([clickAt(0.05), clickAt(0.1), clickAt(0.101), clickAt(1)], state);
    expect(scheduler.pump()).toBe('ok');
    expect(emitted.map(e => e.item.at)).toEqual([0.05, 0.1]);
    expect(scheduler.remaining).toBe(2);
    state.now = 0.2;
    scheduler.pump();
    expect(emitted).toHaveLength(3); // 0.101 이 나옴 (1 은 아직 아님)
    state.now = 0.95;
    scheduler.pump();
    expect(emitted).toHaveLength(4);
    expect(scheduler.remaining).toBe(0);
  });
  test('한 번 낸 예약은 다시 내지 않는다', () => {
    const state = { now: 0, generation: 1 };
    const { scheduler, emitted } = make([clickAt(0.05)], state);
    scheduler.pump(); scheduler.pump(); scheduler.pump();
    expect(emitted).toHaveLength(1);
  });
  test('예약 시각이 이미 지났어도 지금(now)부터 울리게 내보낸다', () => {
    const state = { now: 1, generation: 1 };
    const { scheduler, emitted } = make([clickAt(0.95)], state);
    scheduler.pump();
    expect(emitted[0].at).toBe(1);
  });
  test('앞으로의 예약은 자기 시각에 울리게 내보낸다', () => {
    const state = { now: 1, generation: 1 };
    const { scheduler, emitted } = make([clickAt(1.04)], state);
    scheduler.pump();
    expect(emitted[0].at).toBe(1.04);
  });
  test('세대가 바뀌면 늦게 온 예약을 하나도 내지 않고 stale 을 돌려준다', () => {
    const state = { now: 0, generation: 1 };
    const { scheduler, emitted } = make([clickAt(0.05), clickAt(0.08)], state);
    state.generation = 2; // 정지·일시정지·다른 차시
    expect(scheduler.pump()).toBe('stale');
    expect(emitted).toHaveLength(0);
  });
  test('중간에 세대가 바뀌면 그 뒤 예약은 내지 않는다', () => {
    const state = { now: 0, generation: 1 };
    const { scheduler, emitted } = make([clickAt(0.05), clickAt(0.5), clickAt(0.6)], state);
    scheduler.pump();
    expect(emitted).toHaveLength(1);
    state.generation = 2;
    state.now = 0.55;
    expect(scheduler.pump()).toBe('stale');
    expect(emitted).toHaveLength(1);
  });
  test('예약 시각이 0.15초보다 더 지났으면 몰아 내지 않고 late 를 돌려준다 (22.6-10)', () => {
    const state = { now: 0, generation: 1 };
    const { scheduler, emitted } = make([clickAt(0.05), clickAt(0.5), clickAt(0.55), clickAt(0.6)], state);
    scheduler.pump();
    state.now = 5; // 탭이 오래 숨었다 돌아옴
    expect(scheduler.pump()).toBe('late');
    expect(emitted).toHaveLength(1); // 지난 음들을 한꺼번에 내지 않는다
  });
  test('0.15초 이내로 늦은 것은 아직 낸다', () => {
    const state = { now: 0.5, generation: 1 };
    const { scheduler, emitted } = make([clickAt(0.5 - TOO_LATE + 0.001)], state);
    expect(scheduler.pump()).toBe('ok');
    expect(emitted).toHaveLength(1);
  });
  test('상수: 25ms 마다 0.1초 앞', () => {
    expect(LOOKAHEAD).toBe(0.1);
    expect(TOO_LATE).toBe(0.15);
  });
});

describe('일시정지 → 다시 시작 지점 (6.6, safeRestartTick)', () => {
  test('마디 중간에서 멈추면 그 마디 처음', () => {
    expect(restartPoint(steps(), 5000)).toEqual({ tick: 3840, reason: null });
    expect(restartPoint(steps(), 3839)).toEqual({ tick: 0, reason: null });
    expect(restartPoint(steps(), 3840)).toEqual({ tick: 3840, reason: null });
  });
  test('붙임줄 한가운데 마디선이면 묶음 첫 음의 마디 처음으로, 이유는 tie', () => {
    expect(restartPoint(tieAcrossBar(), 4000)).toEqual({ tick: 0, reason: 'tie' });
  });
  test('손자리 이동 cue 한가운데 마디선이면 cue 시작 마디로, 이유는 cue (계약 테스트와 같은 값)', () => {
    expect(restartPoint(moved(), 4500)).toEqual({ tick: 0, reason: 'cue' });
  });
  test('곡 끝을 넘은 tick 도 마지막 마디로', () => {
    expect(restartPoint(steps(), 99999)).toEqual({ tick: 3840, reason: null });
  });
  test('구간 처음(fromTick)보다 앞으로는 가지 않는다', () => {
    expect(restartPoint(steps(), 5000, 4000).tick).toBe(4000);
    expect(restartPoint(steps(), 5000, 0).tick).toBe(3840);
  });
  test('음수 tick 은 0', () => {
    expect(restartPoint(steps(), -5)).toEqual({ tick: 0, reason: null });
  });
});

describe('시작 전 점검 checkRun', () => {
  const request = (patch: Partial<RunRequest> = {}): RunRequest => ({ piece: steps(), bpm: 90, countIn: false, repeat: false, sound: ALL, ...patch });
  test('정상: 구간 전체', () => {
    expect(checkRun(request())).toEqual({ ok: true, from: 0, to: 8 * PPQ });
  });
  test('구간은 곡 안으로 자른다', () => {
    expect(checkRun(request({ fromTick: -50, toTick: 99999 }))).toEqual({ ok: true, from: 0, to: 8 * PPQ });
    expect(checkRun(request({ fromTick: 3840, toTick: 7680 }))).toEqual({ ok: true, from: 3840, to: 7680 });
  });
  test.each([39, 121, Number.NaN, Number.POSITIVE_INFINITY])('빠르기 %s 는 거절(bpm)', bpm => {
    expect(checkRun(request({ bpm }))).toMatchObject({ ok: false, reason: 'bpm' });
  });
  test.each([40, 120])('빠르기 %i 는 허용(경계)', bpm => {
    expect(checkRun(request({ bpm })).ok).toBe(true);
  });
  test('빈 구간은 거절(range)', () => {
    expect(checkRun(request({ fromTick: 960, toTick: 960 }))).toMatchObject({ ok: false, reason: 'range' });
    expect(checkRun(request({ fromTick: 2000, toTick: 1000 }))).toMatchObject({ ok: false, reason: 'range' });
    expect(checkRun(request({ fromTick: 8 * PPQ + 1 }))).toMatchObject({ ok: false, reason: 'range' });
  });
  test('잘못된 곡은 거절(piece)하고 첫 오류를 담는다', () => {
    const bad = steps();
    bad.events[2].midi = 62; // 손 번호와 안 맞음
    const result = checkRun(request({ piece: bad }));
    expect(result).toMatchObject({ ok: false, reason: 'piece' });
    expect(result.ok ? '' : result.detail).toBeTruthy();
  });
  test('붙임줄 한가운데에서 시작하거나 끝나는 구간은 거절(tie-boundary)', () => {
    expect(checkRun(request({ piece: tied(), fromTick: PPQ }))).toMatchObject({ ok: false, reason: 'tie-boundary' });
    expect(checkRun(request({ piece: tied(), toTick: PPQ + 100 }))).toMatchObject({ ok: false, reason: 'tie-boundary' });
    expect(checkRun(request({ piece: tied(), fromTick: 2 * PPQ })).ok).toBe(true); // 묶음이 끝난 뒤
    expect(checkRun(request({ piece: tied(), toTick: 2 * PPQ })).ok).toBe(true);
  });
  test('붙임줄이 시작하는 자리에서 구간이 끝나는 것은 괜찮다 (아직 시작 전)', () => {
    // tieAcrossBar: 3박째(tick 2880)~5박째 끝(4800)이 붙임줄
    expect(checkRun(request({ piece: tieAcrossBar(), toTick: 3 * PPQ })).ok).toBe(true);
    expect(checkRun(request({ piece: tieAcrossBar(), toTick: 3 * PPQ + 1 })).ok).toBe(false);
    expect(checkRun(request({ piece: tieAcrossBar(), fromTick: 5 * PPQ })).ok).toBe(true);
    expect(checkRun(request({ piece: tieAcrossBar(), fromTick: 5 * PPQ - 1 })).ok).toBe(false);
  });
  test('악기 음역 밖의 음이 구간에 있으면 거절(instrument-range), 음역 안이면 통과', () => {
    const narrow = { low: 62, high: 67 }; // 도(60)가 밖
    expect(checkRun(request({ instrumentRange: narrow }))).toEqual({ ok: false, reason: 'instrument-range', detail: '60' });
    expect(checkRun(request({ instrumentRange: { low: 60, high: 67 } })).ok).toBe(true);
    expect(checkRun(request({ instrumentRange: null })).ok).toBe(true);
  });
  test('음역은 구간 안의 음만 본다', () => {
    const range = { low: 62, high: 67 };
    expect(checkRun(request({ instrumentRange: range, fromTick: PPQ, toTick: 5 * PPQ })).ok).toBe(true); // 60 은 구간 밖
  });
  test('음역은 구간 끝(to) 뒤의 음은 보지 않는다', () => {
    // 67 은 4박째(tick 3840)에 있다. 구간이 거기서 끝나면 시작하는 음이 아니다.
    expect(checkRun(request({ instrumentRange: { low: 60, high: 65 }, toTick: 4 * PPQ })).ok).toBe(true);
    expect(checkRun(request({ instrumentRange: { low: 60, high: 65 }, toTick: 5 * PPQ })).ok).toBe(false);
  });
  test('쉼은 음역과 상관없다', () => {
    const piece = steps();
    piece.events = [note('only', 0, 60, 8 * PPQ)];
    expect(checkRun(request({ piece, instrumentRange: { low: 60, high: 72 } })).ok).toBe(true);
  });
});
