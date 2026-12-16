// 지금 수업 저장소와 활동 버튼의 상태 (설계서 3.6·6.1, N4-1).
// 6.1의 '상태 줄 문구' 표를 한 줄씩 적어 두고, 엔진의 재생 상태(TransportSnapshot)에서 버튼 상태(data-state)를 계산하는 선택자를 확인한다.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { INITIAL_TRANSPORT, type Activity, type TransportSnapshot, type TransportState } from '../../src/engine';
import { ACTIVITIES, ACTIVITY_LABEL, activityButtons, buttonState, isPlayActivity, statusLine, type ButtonState } from '../../src/state/activityState';
import type { ActivityState } from '../../src/ui/ActivityButton';
import { bootStores } from './support/storeLab';

afterEach(() => {
  vi.unstubAllGlobals();
});

const snap = (state: TransportState, patch: Partial<TransportSnapshot> = {}): TransportSnapshot => ({ ...INITIAL_TRANSPORT, state, ...patch });
const PLAY_ACTIVITIES: Activity[] = ['hands', 'listen', 'play'];
const NOT_PLAY: Activity[] = ['look', 'check'];

describe('활동 버튼의 상태 (6.1)', () => {
  test('활동은 다섯 가지이고 이름이 표와 같다', () => {
    expect([...ACTIVITIES]).toEqual(['look', 'hands', 'listen', 'play', 'check']);
    expect(ACTIVITY_LABEL).toEqual({ look: '보기', hands: '손연습', listen: '시범 듣기', play: '함께 연주', check: '확인' });
    expect(ACTIVITIES.filter(isPlayActivity)).toEqual(PLAY_ACTIVITIES);
  });

  test.each(PLAY_ACTIVITIES)('%s: 지금 활동일 때 재생 상태에 따라 current · running · paused', (button) => {
    expect(buttonState(button, button, snap('READY'))).toBe('current');
    expect(buttonState(button, button, snap('READY', { ended: true }))).toBe('current'); // 끝난 뒤도 current ('한 번 더')
    expect(buttonState(button, button, snap('COUNT_IN'))).toBe('running'); // 예비박도 running
    expect(buttonState(button, button, snap('PLAYING'))).toBe('running');
    expect(buttonState(button, button, snap('PAUSED'))).toBe('paused');
  });

  test.each(ACTIVITIES)('%s: 지금 활동이 아니면 재생 상태와 상관없이 idle', (button) => {
    for (const current of ACTIVITIES.filter((a) => a !== button)) {
      for (const state of ['READY', 'COUNT_IN', 'PLAYING', 'PAUSED'] as const) {
        expect(buttonState(button, current, snap(state)), `${button} / 지금 ${current} / ${state}`).toBe('idle');
      }
    }
  });

  test.each(NOT_PLAY)('%s: 재생하지 않는 활동은 지금 활동이면 언제나 current', (button) => {
    for (const state of ['READY', 'PLAYING', 'PAUSED'] as const) expect(buttonState(button, button, snap(state))).toBe('current');
  });

  test('ActivityButton 의 data-state 와 같은 이름이다', () => {
    const states: ButtonState[] = ['idle', 'current', 'running', 'paused'];
    const asUi: ActivityState[] = states; // 모양이 다르면 여기서 타입 오류
    expect(asUi).toEqual(['idle', 'current', 'running', 'paused']);
  });
});

describe('상태 줄 문구 (6.1의 표)', () => {
  const ctx = { ended: false, questionCount: 12 };
  const ended = { ended: true, questionCount: 12 };

  test.each<[Activity, ButtonState, typeof ctx, string]>([
    // 보기
    ['look', 'idle', ctx, '멈추고 보기'],
    ['look', 'current', ctx, '지금 보는 중'],
    // 손연습
    ['hands', 'idle', ctx, '소리 없이'],
    ['hands', 'current', ctx, '누르면 시작'],
    ['hands', 'current', ended, '한 번 더'],
    ['hands', 'running', ctx, '누르면 일시정지'],
    ['hands', 'paused', ctx, '이 마디 다시 시작'],
    // 시범 듣기
    ['listen', 'idle', ctx, '누르면 시작'],
    ['listen', 'current', ctx, '누르면 시작'],
    ['listen', 'current', ended, '한 번 더'],
    ['listen', 'running', ctx, '누르면 일시정지'],
    ['listen', 'paused', ctx, '이 마디 다시 시작'],
    // 함께 연주
    ['play', 'idle', ctx, '누르면 시작'],
    ['play', 'current', ctx, '누르면 시작'],
    ['play', 'current', ended, '한 번 더'],
    ['play', 'running', ctx, '누르면 일시정지'],
    ['play', 'paused', ctx, '이 마디 다시 시작'],
    // 확인
    ['check', 'idle', ctx, '문제 12개'],
    ['check', 'idle', { ended: false, questionCount: 3 }, '문제 3개'],
    ['check', 'current', ctx, '지금 확인 중'],
  ])('%s · %s · %j → %s', (button, state, context, expected) => {
    expect(statusLine(button, state, context)).toBe(expected);
  });

  test('"한 번 더"는 끝까지 연주하고 멈춘 뒤에만, 정지 버튼으로 멈추면 "누르면 시작"', () => {
    const stopped = snap('READY', { ended: false }); // 정지 버튼: 엔진이 ended 를 false 로 둔다
    const finished = snap('READY', { ended: true });
    expect(activityButtons('play', stopped, 12).find((b) => b.activity === 'play')?.statusLine).toBe('누르면 시작');
    expect(activityButtons('play', finished, 12).find((b) => b.activity === 'play')?.statusLine).toBe('한 번 더');
  });

  test('활동이 아닌 버튼의 문구는 끝남과 상관없다 (예: 끝난 뒤 손연습 버튼은 "소리 없이")', () => {
    const buttons = activityButtons('play', snap('READY', { ended: true }), 12);
    expect(buttons.map((b) => [b.activity, b.state, b.statusLine])).toEqual([
      ['look', 'idle', '멈추고 보기'],
      ['hands', 'idle', '소리 없이'],
      ['listen', 'idle', '누르면 시작'],
      ['play', 'current', '한 번 더'],
      ['check', 'idle', '문제 12개'],
    ]);
  });

  test('아래 줄의 다섯 버튼: 이름·상태·상태 줄이 지금 활동과 재생 상태에서만 정해진다', () => {
    const running = activityButtons('listen', snap('COUNT_IN'), 7);
    expect(running.map((b) => [b.label, b.state, b.statusLine])).toEqual([
      ['보기', 'idle', '멈추고 보기'],
      ['손연습', 'idle', '소리 없이'],
      ['시범 듣기', 'running', '누르면 일시정지'],
      ['함께 연주', 'idle', '누르면 시작'],
      ['확인', 'idle', '문제 7개'],
    ]);
    const paused = activityButtons('hands', snap('PAUSED', { restartTick: 960 }), 12);
    expect(paused.find((b) => b.activity === 'hands')).toMatchObject({ state: 'paused', statusLine: '이 마디 다시 시작' });
    const checking = activityButtons('check', INITIAL_TRANSPORT, 12);
    expect(checking.find((b) => b.activity === 'check')).toMatchObject({ state: 'current', statusLine: '지금 확인 중' });
  });
});

describe('지금 수업 저장소', () => {
  test('처음 모습: 시작 화면, 활동은 보기, 재생은 READY, 대화상자·메모·알림은 닫힘', async () => {
    const { lesson } = await bootStores();
    const s = lesson.useLesson.getState();
    expect(s).toMatchObject({ inLesson: false, activity: 'look', memoOpen: false, dialog: null, notice: null });
    expect(s.transport).toEqual(INITIAL_TRANSPORT);
    expect(lesson.selectScreen(s)).toBe('start');
  });

  test('차시를 열면 마지막 차시로 기록하고 활동은 보기, 대화상자는 닫힌다', async () => {
    const lab = await bootStores();
    const { useLesson } = lab.lesson;
    useLesson.getState().openDialog('contents');
    useLesson.getState().setActivity('play');
    useLesson.getState().enterLesson('L05');
    expect(useLesson.getState()).toMatchObject({ inLesson: true, activity: 'look', dialog: null });
    expect(lab.session.useSession.getState().lessonId).toBe('L05');
    expect(lab.lesson.selectScreen(useLesson.getState())).toBe('lesson');
  });

  test('12차시(복습)만 확인으로 열린다', async () => {
    const lab = await bootStores();
    for (let n = 1; n <= 12; n += 1) {
      const id = `L${String(n).padStart(2, '0')}` as 'L01';
      expect(lab.lesson.defaultActivity(id), id).toBe(n === 12 ? 'check' : 'look');
    }
    lab.lesson.useLesson.getState().enterLesson('L12');
    expect(lab.lesson.useLesson.getState().activity).toBe('check');
    expect(lab.lesson.selectScreen(lab.lesson.useLesson.getState())).toBe('check');
  });

  test('지금 화면: 시작 → 수업 ⇄ 확인 (확인 화면은 활동이 확인일 때)', async () => {
    const { lesson } = await bootStores();
    const { useLesson, selectScreen } = lesson;
    useLesson.getState().enterLesson('L03');
    expect(selectScreen(useLesson.getState())).toBe('lesson');
    useLesson.getState().setActivity('check');
    expect(selectScreen(useLesson.getState())).toBe('check');
    useLesson.getState().setActivity('look');
    expect(selectScreen(useLesson.getState())).toBe('lesson');
    useLesson.getState().openDialog('contents');
    useLesson.getState().goStart();
    expect(selectScreen(useLesson.getState())).toBe('start');
    expect(useLesson.getState().dialog).toBeNull();
    expect(selectScreen({ inLesson: false, activity: 'check' })).toBe('start');
  });

  test('눌린 건반과 옮겨 간 건반 범위: 저장하지 않고, 차시를 열면 지워진다 (N4-3)', async () => {
    const lab = await bootStores();
    const { useLesson } = lab.lesson;
    expect(useLesson.getState()).toMatchObject({ pressed: null, rangeLow: null });
    useLesson.getState().setPressed(62);
    useLesson.getState().showRange(72);
    expect(useLesson.getState()).toMatchObject({ pressed: 62, rangeLow: 72 });
    useLesson.getState().showRange(null); // 옥타브 설정의 범위로 돌아간다
    expect(useLesson.getState().rangeLow).toBeNull();
    useLesson.getState().showRange(48);
    useLesson.getState().enterLesson('L06');
    expect(useLesson.getState()).toMatchObject({ pressed: null, rangeLow: null });
    useLesson.getState().setPressed(60);
    useLesson.getState().setPressed(null);
    expect(useLesson.getState().pressed).toBeNull();
    // 새로고침하면 사라지는 값이라 저장소에는 쓰지 않는다
    const stored = JSON.stringify(lab.storage.snapshot());
    expect(stored).not.toContain('rangeLow');
    expect(stored).not.toContain('pressed');
  });

  test('손 따로 보기: 처음에는 꺼져 있고, 차시를 열면 꺼진다. 저장하지 않는다 (N5-1)', async () => {
    const lab = await bootStores();
    const { useLesson } = lab.lesson;
    expect(useLesson.getState().handAlone).toBe(false);
    useLesson.getState().setHandAlone(true);
    expect(useLesson.getState().handAlone).toBe(true);
    useLesson.getState().setHandAlone(false);
    expect(useLesson.getState().handAlone).toBe(false);
    useLesson.getState().setHandAlone(true);
    useLesson.getState().enterLesson('L02'); // 다른 차시(또는 같은 차시)를 열면 건반 그림으로 돌아온다
    expect(useLesson.getState().handAlone).toBe(false);
    expect(JSON.stringify(lab.storage.snapshot())).not.toContain('handAlone');
  });

  test('재생 상태 그림자는 엔진이 넘긴 것을 그대로 담는다', async () => {
    const { lesson } = await bootStores();
    const next = snap('PAUSED', { generation: 4, restartTick: 1920, restartReason: 'tie', pauseReason: 'user' });
    lesson.useLesson.getState().setTransport(next);
    expect(lesson.useLesson.getState().transport).toBe(next);
  });

  test('알림은 하나만 둔다: 새 알림이 이전 것을 바꾸고, 늦게 온 지우기는 새 알림을 지우지 못한다', async () => {
    const { lesson } = await bootStores();
    const { useLesson } = lesson;
    useLesson.getState().showNotice('소리를 켤 수 없어요. 스피커 연결을 확인해 주세요.');
    const first = useLesson.getState().notice;
    expect(first?.text).toBe('소리를 켤 수 없어요. 스피커 연결을 확인해 주세요.');
    useLesson.getState().showNotice('붙임줄 시작부터 다시 해요');
    const second = useLesson.getState().notice;
    expect(second?.text).toBe('붙임줄 시작부터 다시 해요');
    expect(second?.id).not.toBe(first?.id);

    useLesson.getState().clearNotice(first?.id); // 첫 알림의 4초 타이머가 뒤늦게 온 경우
    expect(useLesson.getState().notice).toEqual(second);
    useLesson.getState().clearNotice(second?.id);
    expect(useLesson.getState().notice).toBeNull();
    useLesson.getState().showNotice('다시');
    useLesson.getState().clearNotice(); // 번호 없이 부르면 지금 알림을 지운다
    expect(useLesson.getState().notice).toBeNull();
  });

  test('대화상자는 하나만 열리고, 메모는 따로 열고 닫는다', async () => {
    const { lesson } = await bootStores();
    const { useLesson } = lesson;
    useLesson.getState().openDialog('settings');
    useLesson.getState().openDialog('guide');
    expect(useLesson.getState().dialog).toBe('guide');
    useLesson.getState().setMemoOpen(true);
    useLesson.getState().closeDialog();
    expect(useLesson.getState()).toMatchObject({ dialog: null, memoOpen: true });
  });

  test('저장하지 않는다: 어떤 일을 해도 수업 위치 말고는 저장 공간에 쓰지 않고, 새로고침하면 처음으로 돌아간다', async () => {
    const lab = await bootStores();
    const { useLesson } = lab.lesson;
    useLesson.getState().enterLesson('L06');
    useLesson.getState().setActivity('hands');
    useLesson.getState().setTransport(snap('PLAYING', { generation: 2 }));
    useLesson.getState().setMemoOpen(true);
    useLesson.getState().openDialog('settings');
    useLesson.getState().showNotice('알림');
    expect(Object.keys(lab.storage.snapshot())).toEqual(['melodica.v2.session']); // 마지막 차시만

    const reloaded = await bootStores(lab.storage);
    expect(reloaded.lesson.useLesson.getState()).toMatchObject({
      inLesson: false, activity: 'look', memoOpen: false, dialog: null, notice: null,
    });
    expect(reloaded.lesson.useLesson.getState().transport).toEqual(INITIAL_TRANSPORT);
    expect(reloaded.session.useSession.getState().lessonId).toBe('L06'); // 마지막 차시는 남는다
  });
});
