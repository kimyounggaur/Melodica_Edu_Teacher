// 재생 상태 기계 시험 (설계서 N2-2, 6.2). 6.2 표의 모든 줄을 표 그대로 확인한다.
import { describe, expect, test } from 'vitest';
import {
  INITIAL_TRANSPORT, isRunning, transition,
  type TransportAction, type TransportInput, type TransportSnapshot, type TransportState,
} from '../../src/engine/transport';

const restart = { tick: 3840, reason: null } as const;
const snap = (state: TransportState, patch: Partial<TransportSnapshot> = {}): TransportSnapshot => ({ ...INITIAL_TRANSPORT, generation: 5, state, ...patch });
const paused = (patch: Partial<TransportSnapshot> = {}) => snap('PAUSED', { restartTick: 3840, restartReason: null, pauseReason: 'user', ...patch });
const run = (before: TransportSnapshot, input: TransportInput) => {
  const result = transition(before, input);
  if (!result) throw new Error('입력이 무시되었어요');
  return result;
};

// 6.2 표: 지금 | 명령·사건 | 다음 | 꼭 할 일
type Row = { name: string; before: TransportSnapshot; input: TransportInput; state: TransportState; actions: TransportAction[] };
const TABLE: Row[] = [
  { name: 'READY + 시작(예비박 켬) → COUNT_IN', before: snap('READY'), input: { type: 'start', from: 'range-start', countIn: true }, state: 'COUNT_IN', actions: ['cleanManual', 'checkRange'] },
  { name: 'READY + 시작(예비박 끔) → PLAYING', before: snap('READY'), input: { type: 'start', from: 'range-start', countIn: false }, state: 'PLAYING', actions: ['cleanManual', 'checkRange'] },
  { name: 'COUNT_IN + 예비박 끝 → PLAYING', before: snap('COUNT_IN'), input: { type: 'countInEnd' }, state: 'PLAYING', actions: [] },
  { name: 'COUNT_IN + 일시정지 → PAUSED', before: snap('COUNT_IN'), input: { type: 'pause', restart }, state: 'PAUSED', actions: ['cancelSchedules', 'voicesOff'] },
  { name: 'PLAYING + 일시정지 → PAUSED', before: snap('PLAYING'), input: { type: 'pause', restart }, state: 'PAUSED', actions: ['cancelSchedules', 'voicesOff'] },
  { name: 'PAUSED + 다시 시작 → COUNT_IN', before: paused(), input: { type: 'start', from: 'restart-point', countIn: false }, state: 'COUNT_IN', actions: ['cleanManual', 'checkRange', 'rewind'] },
  { name: 'PLAYING + 구간 끝(반복 끔) → READY', before: snap('PLAYING'), input: { type: 'rangeEnd', repeat: false }, state: 'READY', actions: ['cancelSchedules', 'voicesOff', 'rewind'] },
  { name: 'PLAYING + 구간 끝(반복 켬) → COUNT_IN', before: snap('PLAYING'), input: { type: 'rangeEnd', repeat: true }, state: 'COUNT_IN', actions: ['cancelSchedules', 'voicesOff', 'rewind'] },
  { name: 'READY + 정지 → READY', before: snap('READY'), input: { type: 'stop' }, state: 'READY', actions: ['cancelSchedules', 'voicesOff', 'releaseAll'] },
  { name: 'COUNT_IN + 정지 → READY', before: snap('COUNT_IN'), input: { type: 'stop' }, state: 'READY', actions: ['cancelSchedules', 'voicesOff', 'releaseAll'] },
  { name: 'PLAYING + 정지 → READY', before: snap('PLAYING'), input: { type: 'stop', reason: '차시 바꾸기' }, state: 'READY', actions: ['cancelSchedules', 'voicesOff', 'releaseAll'] },
  { name: 'PAUSED + 정지 → READY', before: paused(), input: { type: 'stop' }, state: 'READY', actions: ['cancelSchedules', 'voicesOff', 'releaseAll'] },
  { name: 'COUNT_IN + 탭 숨김 → PAUSED (이유를 알림)', before: snap('COUNT_IN'), input: { type: 'interrupted', reason: 'hidden', restart }, state: 'PAUSED', actions: ['cancelSchedules', 'voicesOff', 'notify'] },
  { name: 'PLAYING + 소리 장치 오류 → PAUSED (이유를 알림)', before: snap('PLAYING'), input: { type: 'interrupted', reason: 'error', restart }, state: 'PAUSED', actions: ['cancelSchedules', 'voicesOff', 'notify'] },
];

describe('6.2 표의 모든 줄', () => {
  test.each(TABLE)('$name', ({ before, input, state, actions }) => {
    const result = run(before, input);
    expect(result.snapshot.state).toBe(state);
    expect(result.actions).toEqual(actions);
  });
});

describe('표에 없는 조합은 무시한다', () => {
  const ignored: [string, TransportSnapshot, TransportInput][] = [
    ['COUNT_IN 중 시작', snap('COUNT_IN'), { type: 'start', from: 'range-start', countIn: true }],
    ['PLAYING 중 시작', snap('PLAYING'), { type: 'start', from: 'restart-point', countIn: false }],
    ['READY 에서 일시정지', snap('READY'), { type: 'pause', restart }],
    ['PAUSED 에서 일시정지', paused(), { type: 'pause', restart }],
    ['READY 에서 예비박 끝', snap('READY'), { type: 'countInEnd' }],
    ['PLAYING 에서 예비박 끝', snap('PLAYING'), { type: 'countInEnd' }],
    ['COUNT_IN 에서 구간 끝', snap('COUNT_IN'), { type: 'rangeEnd', repeat: false }],
    ['PAUSED 에서 구간 끝', paused(), { type: 'rangeEnd', repeat: true }],
    ['READY 에서 탭 숨김', snap('READY'), { type: 'interrupted', reason: 'hidden', restart }],
    ['PAUSED 에서 창 전환', paused(), { type: 'interrupted', reason: 'blur', restart }],
    ['READY 에서 설정 바꿈', snap('READY'), { type: 'configChanged', restart }],
    ['PAUSED 에서 설정 바꿈', paused(), { type: 'configChanged', restart }],
  ];
  test.each(ignored)('%s', (_name, before, input) => {
    expect(transition(before, input)).toBeNull();
  });
});

describe('다시 시작 (6.2, 6.6-7)', () => {
  test('예비박은 언제나 한 마디: 예비박 끔 설정이어도 COUNT_IN', () => {
    expect(run(paused(), { type: 'start', from: 'restart-point', countIn: false }).snapshot.state).toBe('COUNT_IN');
    expect(run(paused(), { type: 'start', from: 'restart-point', countIn: true }).snapshot.state).toBe('COUNT_IN');
  });
  test('예비박 끔은 READY 에서 새로 시작할 때만 적용된다', () => {
    expect(run(snap('READY'), { type: 'start', from: 'range-start', countIn: false }).snapshot.state).toBe('PLAYING');
    // 일시정지 뒤에도 구간 처음에서 새로 시작하면(range-start) 설정을 따른다
    expect(run(paused(), { type: 'start', from: 'range-start', countIn: false }).snapshot.state).toBe('PLAYING');
  });
  test('저장한 지점이 없으면 다시 시작이 아니라 새 시작으로 본다', () => {
    const noPoint = snap('PAUSED', { restartTick: null });
    const result = run(noPoint, { type: 'start', from: 'restart-point', countIn: false });
    expect(result.snapshot.state).toBe('PLAYING');
    expect(result.actions).not.toContain('rewind');
  });
  test('READY 에서 restart-point 는 구간 처음으로 본다', () => {
    const result = run(snap('READY'), { type: 'start', from: 'restart-point', countIn: false });
    expect(result.snapshot.state).toBe('PLAYING');
    expect(result.actions).not.toContain('rewind');
  });
  test('비정상 상태: READY 에 저장한 지점이 남아 있어도 다시 시작으로 보지 않는다', () => {
    // 정지·끝에서 저장한 지점을 지우므로 만들어지지 않는 상태지만, 상태 기계가 스스로 방어한다
    const stray = snap('READY', { restartTick: 960 });
    const result = run(stray, { type: 'start', from: 'restart-point', countIn: false });
    expect(result.snapshot.state).toBe('PLAYING');
    expect(result.actions).not.toContain('rewind');
  });
  test('시작하면 저장한 지점을 쓴 것으로 치우고, 일시정지 이유도 지운다', () => {
    const after = run(paused({ restartReason: 'tie', pauseReason: 'hidden' }), { type: 'start', from: 'restart-point', countIn: true }).snapshot;
    expect(after.restartTick).toBeNull();
    expect(after.restartReason).toBeNull();
    expect(after.pauseReason).toBeNull();
  });
});

describe('일시정지가 저장하는 것', () => {
  test('다시 시작 지점·이유·일시정지 이유', () => {
    const tie = run(snap('PLAYING'), { type: 'pause', restart: { tick: 0, reason: 'tie' } }).snapshot;
    expect([tie.restartTick, tie.restartReason, tie.pauseReason]).toEqual([0, 'tie', 'user']);
    const cue = run(snap('COUNT_IN'), { type: 'pause', restart: { tick: 3840, reason: 'cue' } }).snapshot;
    expect([cue.restartTick, cue.restartReason, cue.pauseReason]).toEqual([3840, 'cue', 'user']);
  });
  test('설정을 바꾸면 재생 중에만 일시정지하고, 이유는 config', () => {
    for (const state of ['COUNT_IN', 'PLAYING'] as const) {
      const after = run(snap(state), { type: 'configChanged', restart }).snapshot;
      expect([after.state, after.pauseReason, after.restartTick]).toEqual(['PAUSED', 'config', 3840]);
    }
  });
  test.each(['hidden', 'blur', 'late', 'error'] as const)('끼어들기 이유 %s 를 그대로 남긴다', reason => {
    expect(run(snap('PLAYING'), { type: 'interrupted', reason, restart }).snapshot.pauseReason).toBe(reason);
  });
});

describe('끝까지 연주함(ended)', () => {
  test('구간 끝(반복 끔)은 READY 에서 ended=true, 저장한 지점은 없다', () => {
    const after = run(snap('PLAYING', { restartTick: 7 }), { type: 'rangeEnd', repeat: false }).snapshot;
    expect([after.state, after.ended, after.restartTick]).toEqual(['READY', true, null]);
  });
  test('정지는 저장한 다시 시작 지점·이유·일시정지 이유를 모두 지운다', () => {
    const after = run(paused({ restartTick: 0, restartReason: 'tie', pauseReason: 'blur' }), { type: 'stop' }).snapshot;
    expect([after.state, after.restartTick, after.restartReason, after.pauseReason, after.ended]).toEqual(['READY', null, null, null, false]);
  });
  test('정지 버튼으로 멈추면 ended=false ("누르면 시작")', () => {
    expect(run(snap('READY', { ended: true }), { type: 'stop' }).snapshot.ended).toBe(false);
  });
  test('다시 시작하면 ended 가 꺼진다', () => {
    expect(run(snap('READY', { ended: true }), { type: 'start', from: 'range-start', countIn: false }).snapshot.ended).toBe(false);
  });
  test('반복은 끝난 것이 아니다 (ended=false 유지)', () => {
    expect(run(snap('PLAYING'), { type: 'rangeEnd', repeat: true }).snapshot.ended).toBe(false);
  });
  test('일시정지는 끝난 것이 아니다', () => {
    expect(run(snap('PLAYING'), { type: 'pause', restart }).snapshot.ended).toBe(false);
  });
});

describe('재생 세대 번호 (늦게 도착한 예약을 무시하는 근거)', () => {
  const gen = 5;
  test.each([
    ['시작', snap('READY'), { type: 'start', from: 'range-start', countIn: true } as TransportInput],
    ['다시 시작', paused(), { type: 'start', from: 'restart-point', countIn: true } as TransportInput],
    ['일시정지', snap('PLAYING'), { type: 'pause', restart } as TransportInput],
    ['설정 바꿈', snap('PLAYING'), { type: 'configChanged', restart } as TransportInput],
    ['끼어들기', snap('PLAYING'), { type: 'interrupted', reason: 'late', restart } as TransportInput],
    ['구간 끝(반복 끔)', snap('PLAYING'), { type: 'rangeEnd', repeat: false } as TransportInput],
    ['정지(READY 에서도)', snap('READY'), { type: 'stop' } as TransportInput],
    ['정지(PLAYING)', snap('PLAYING'), { type: 'stop' } as TransportInput],
  ])('%s 은 세대를 올린다', (_name, before, input) => {
    expect(run(before, input).snapshot.generation).toBe(gen + 1);
  });
  test.each([
    ['예비박 끝', snap('COUNT_IN'), { type: 'countInEnd' } as TransportInput],
    ['구간 끝(반복 켬)', snap('PLAYING'), { type: 'rangeEnd', repeat: true } as TransportInput],
  ])('%s 은 같은 재생이므로 세대를 그대로 둔다', (_name, before, input) => {
    expect(run(before, input).snapshot.generation).toBe(gen);
  });
  test('입력을 받아도 원래 상태 객체는 바뀌지 않는다(불변)', () => {
    const before = snap('PLAYING');
    const copy = { ...before };
    run(before, { type: 'pause', restart });
    expect(before).toEqual(copy);
  });
});

test('isRunning: 예비박·재생 중만 재생 중이다', () => {
  expect((['READY', 'COUNT_IN', 'PLAYING', 'PAUSED'] as const).map(isRunning)).toEqual([false, true, true, false]);
});

test('처음 상태는 READY, 세대 0, 저장한 것 없음', () => {
  expect(INITIAL_TRANSPORT).toEqual({ state: 'READY', generation: 0, restartTick: null, restartReason: null, ended: false, pauseReason: null });
});
