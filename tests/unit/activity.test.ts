// 활동 버튼 누름표 시험 (설계서 6.1의 두 표 전체, N4-2). 기대값은 설계서의 표를 손으로 옮겨 적었다.
import { describe, expect, test } from 'vitest';
import { INITIAL_TRANSPORT, type Activity, type TransportCommand, type TransportSnapshot, type TransportState } from '../../src/engine';
import { planChange, pressActivity, pressStop } from '../../src/state/activity';
import { activityButtons } from '../../src/state/activityState';

const ACTIVITIES: Activity[] = ['look', 'hands', 'listen', 'play', 'check'];
const PLAY: Activity[] = ['hands', 'listen', 'play'];

const snap = (state: TransportState, patch: Partial<TransportSnapshot> = {}): TransportSnapshot => ({ ...INITIAL_TRANSPORT, state, ...patch });
/** 재생 상태 다섯 갈래: 멈춤(정지) · 끝남 · 예비박 · 재생 · 일시정지 */
const TRANSPORTS: [string, TransportSnapshot][] = [
  ['멈춤', snap('READY')],
  ['끝남', snap('READY', { ended: true })],
  ['예비박', snap('COUNT_IN')],
  ['재생', snap('PLAYING')],
  ['일시정지', snap('PAUSED', { restartTick: 3840, pauseReason: 'user' })],
];

const stop = (reason: string): TransportCommand => ({ type: 'stop', reason });
const start = (from: 'range-start' | 'restart-point'): TransportCommand => ({ type: 'start', from });

describe('누르면 일어나는 일 (6.1의 첫 표)', () => {
  // ① 아무 활동 · 다른 연주 활동 → 멈추고, 그 활동으로 바꾸고, 바로 시작
  describe.each(ACTIVITIES)('지금 활동이 %s', (current) => {
    describe.each(TRANSPORTS)('재생 상태: %s', (_label, transport) => {
      test.each(PLAY.filter((a) => a !== current))('%s 를 누르면 지금 재생을 멈추고 그 활동으로 바꿔 구간 처음부터 시작', (pressed) => {
        expect(pressActivity(current, transport, pressed)).toEqual({ commands: [stop('activity'), start('range-start')], next: pressed });
      });
      // ⑤ 아무 활동 · 보기 → 멈추고 보기 / ⑥ 아무 활동 · 확인 → 멈추고 확인 화면
      test.each(['look', 'check'] as const)('%s 를 누르면 멈추고 그 화면으로', (pressed) => {
        expect(pressActivity(current, transport, pressed)).toEqual({ commands: [stop(pressed)], next: pressed });
      });
    });
  });

  // ② 같은 연주 버튼: 예비박·재생 중 → 일시정지 / ③ 일시정지 → 저장한 마디에서 다시 시작 / ④ 멈춤·끝 → 구간 처음부터
  describe.each(PLAY)('같은 연주 버튼 %s', (name) => {
    test.each([
      ['멈춤', snap('READY'), [start('range-start')]],
      ['끝남(한 번 더)', snap('READY', { ended: true }), [start('range-start')]],
      ['예비박', snap('COUNT_IN'), [{ type: 'pause' }]],
      ['재생', snap('PLAYING'), [{ type: 'pause' }]],
      ['일시정지', snap('PAUSED', { restartTick: 960 }), [start('restart-point')]],
      ['일시정지(다시 시작 지점이 없음)', snap('PAUSED'), [start('restart-point')]],
    ] as [string, TransportSnapshot, TransportCommand[]][])('%s', (_label, transport, commands) => {
      expect(pressActivity(name, transport, name)).toEqual({ commands, next: name });
    });
  });

  test('한 버튼은 언제나 자기 활동의 시작·일시정지·다시 시작만 한다 (원 설계서 11.5)', () => {
    for (const name of PLAY) {
      for (const [, transport] of TRANSPORTS) {
        const { commands, next } = pressActivity(name, transport, name);
        expect(next).toBe(name);
        expect(commands).toHaveLength(1);
        expect(['start', 'pause']).toContain(commands[0].type);
      }
    }
  });

  test('보기·확인 버튼은 재생을 시작하지 않는다', () => {
    for (const current of ACTIVITIES) {
      for (const [, transport] of TRANSPORTS) {
        for (const pressed of ['look', 'check'] as const) {
          expect(pressActivity(current, transport, pressed).commands.some((c) => c.type === 'start')).toBe(false);
        }
      }
    }
  });
});

describe('정지 (또는 숫자 0)', () => {
  test.each(ACTIVITIES)('지금 활동 %s 는 그대로 두고 재생만 멈춘다', (current) => {
    expect(pressStop(current)).toEqual({ commands: [stop('user')], next: current });
  });
});

describe('재생을 멈추게 하는 다른 일 (6.1의 둘째 표)', () => {
  test('차시 바꾸기 · 연습/음 쌍/구간/손자리/옥타브 바꾸기는 정지', () => {
    expect(planChange('lesson')).toEqual([stop('lesson')]);
    expect(planChange('choice')).toEqual([stop('choice')]);
  });
  test('빠르기 · 반복 · 예비박 · 박자 소리 · 시범음 바꾸기는 재생 중이면 일시정지(다음 시작부터 적용)', () => {
    expect(planChange('setting')).toEqual([{ type: 'configChanged' }]);
  });
  test('대화상자 · 메모 열기는 일시정지', () => {
    expect(planChange('overlay')).toEqual([{ type: 'pause' }]);
  });
});

describe('버튼 상태와 누름표가 같은 흐름을 만든다 (B2 의 단위판: 상태 줄은 6.1 표)', () => {
  /** 누른 결과를 재생 상태에 반영하는 아주 작은 흉내: 엔진 상태 기계는 transport.test.ts 가 시험한다 */
  function follow(transport: TransportSnapshot, commands: TransportCommand[]): TransportSnapshot {
    let next = transport;
    for (const c of commands) {
      if (c.type === 'stop') next = snap('READY');
      else if (c.type === 'pause') next = snap('PAUSED', { restartTick: 0 });
      else if (c.type === 'start') next = snap('COUNT_IN'); // 예비박이 켜져 있다
    }
    return next;
  }
  const texts = (current: Activity, transport: TransportSnapshot) => Object.fromEntries(activityButtons(current, transport, 2).map((b) => [b.activity, `${b.state}|${b.statusLine}`]));

  test('시범 듣기 → 일시정지 → 다시 시작 → 손연습 → 정지 → 함께 연주 → 보기', () => {
    let current: Activity = 'look';
    let transport = snap('READY');
    const press = (name: Activity) => {
      const plan = pressActivity(current, transport, name);
      current = plan.next;
      transport = follow(transport, plan.commands);
    };
    const IDLE = { look: 'idle|멈추고 보기', hands: 'idle|소리 없이', listen: 'idle|누르면 시작', play: 'idle|누르면 시작', check: 'idle|문제 2개' };

    expect(texts(current, transport)).toEqual({ ...IDLE, look: 'current|지금 보는 중' });
    press('listen');
    expect(texts(current, transport)).toEqual({ ...IDLE, listen: 'running|누르면 일시정지' });
    press('listen');
    expect(texts(current, transport)).toEqual({ ...IDLE, listen: 'paused|이 마디 다시 시작' });
    press('listen');
    expect(texts(current, transport)).toEqual({ ...IDLE, listen: 'running|누르면 일시정지' });
    press('hands');
    expect(texts(current, transport)).toEqual({ ...IDLE, hands: 'running|누르면 일시정지' });
    const plan = pressStop(current);
    current = plan.next;
    transport = follow(transport, plan.commands);
    expect(texts(current, transport)).toEqual({ ...IDLE, hands: 'current|누르면 시작' });
    press('play');
    expect(texts(current, transport)).toEqual({ ...IDLE, play: 'running|누르면 일시정지' });
    press('look');
    expect(texts(current, transport)).toEqual({ ...IDLE, look: 'current|지금 보는 중' });
  });
});
