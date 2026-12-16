// 재생 조작 시험 (설계서 6.1·6.3·6.6·6.7, N4-2): 버튼·키가 부르는 조작이 엔진에 무엇을 보내고 화면 상태를 어떻게 바꾸는지.
// 엔진은 흉내(FakeEngine)고 소리 장치도 흉내라서, 스피커로 듣는 것·진짜 시각은 확인하지 않는다(브라우저 시험이 맡는다).
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { PPQ } from '../../src/music/domain';
import { FakeContext, installFakeAudio } from './support/fakeAudio';
import { FakeEngine } from './support/fakeEngine';
import { MemoryStorage } from './support/storeLab';

type World = {
  control: typeof import('../../src/state/playbackControl');
  audio: typeof import('../../src/state/audioStatus');
  lesson: typeof import('../../src/state/lessonStore');
  settings: typeof import('../../src/state/settingsStore');
  session: typeof import('../../src/state/sessionStore');
  engine: FakeEngine;
};

let fake: { restore(): void } | null = null;

/** 저장소·재생 조작 모듈을 새로 불러오고 엔진 자리에 흉내를 끼운다 */
async function boot(lessonId: 'L01' | 'L05' | 'L10' | 'L12' = 'L05'): Promise<World> {
  vi.resetModules();
  vi.stubGlobal('localStorage', new MemoryStorage());
  const [control, host, audio, lesson, settings, session] = await Promise.all([
    import('../../src/state/playbackControl'),
    import('../../src/state/engineHost'),
    import('../../src/state/audioStatus'),
    import('../../src/state/lessonStore'),
    import('../../src/state/settingsStore'),
    import('../../src/state/sessionStore'),
  ]);
  const engine = new FakeEngine();
  host.setEngineForTests(engine);
  lesson.useLesson.getState().enterLesson(lessonId);
  engine.calls = []; // 연결할 때 보낸 음량·화면 늦추기는 따로 시험한다
  return { control, audio, lesson, settings, session, engine };
}

beforeEach(() => {
  fake = installFakeAudio();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fake?.restore();
});

const request = (w: World, index = 0) => {
  const call = w.engine.calls.filter((c) => c[0] === 'start')[index];
  if (call?.[0] !== 'start') throw new Error('start 호출이 없어요');
  return call[1];
};

describe('재생 요청 (buildRunRequest)', () => {
  test('음 익히기(5차시): 고른 음 2박 + 쉼 2박, 설정의 빠르기·예비박·반복을 그대로', async () => {
    const w = await boot('L05');
    w.settings.useSettings.getState().update({ bpm: 70, countIn: false, repeat: true });
    w.session.useSession.getState().setPerLesson('L05', { noteIndex: 2 }); // 5차시의 음 [도 레 미] 중 미
    const r = w.control.buildRunRequest('listen', 'L05', w.settings.useSettings.getState());
    expect(r.piece.id).toBe('explore-64');
    expect(r.piece.totalTicks).toBe(4 * PPQ);
    expect(r).toMatchObject({ bpm: 70, countIn: false, repeat: true });
    expect(r.fromTick).toBeUndefined();
    expect(r.toTick).toBeUndefined();
  });

  test('연습곡이 있는 차시(10차시): 고른 연습, 고르지 않았으면 첫 연습', async () => {
    const w = await boot('L10');
    const settings = w.settings.useSettings.getState();
    expect(w.control.buildRunRequest('listen', 'L10', settings).piece.id).toBe('wb-exercise-steps-01');
    w.session.useSession.getState().setPerLesson('L10', { pieceId: 'rhythm-b' });
    expect(w.control.buildRunRequest('listen', 'L10', settings).piece.id).toBe('rhythm-b');
  });

  test('구간: 전체는 범위 없음, 1마디는 0~한 마디, 2마디는 한 마디~두 마디 (4/4 한 마디 = 4박)', async () => {
    const w = await boot('L10');
    const settings = w.settings.useSettings.getState();
    const session = w.session.useSession.getState();
    const bar = 4 * PPQ;
    session.setPerLesson('L10', { range: 'all' });
    expect(w.control.buildRunRequest('play', 'L10', settings)).not.toHaveProperty('fromTick');
    session.setPerLesson('L10', { range: 'first' });
    expect(w.control.buildRunRequest('play', 'L10', settings)).toMatchObject({ fromTick: 0, toTick: bar });
    session.setPerLesson('L10', { range: 'second' });
    expect(w.control.buildRunRequest('play', 'L10', settings)).toMatchObject({ fromTick: bar, toTick: 2 * bar });
  });

  test('한 마디짜리 연습(리듬 A)에 2마디가 남아 있어도 전체를 연주한다(엔진이 구간이 비었다고 거절하지 않게)', async () => {
    const w = await boot('L10');
    const settings = w.settings.useSettings.getState();
    w.session.useSession.getState().setPerLesson('L10', { range: 'second', pieceId: 'rhythm-a' });
    const r = w.control.buildRunRequest('play', 'L10', settings);
    expect(r.piece.id).toBe('rhythm-a');
    expect(r.fromTick).toBeUndefined();
    expect(r.toTick).toBeUndefined();
  });

  // 6.3의 표: 소리 켬일 때 활동별 (시범음·예비박 소리·박자 소리). 소리 끔·손연습은 모두 없음
  test.each([
    // [활동, soundOn, countIn, followGuide, metronome, 기대 {guide, countIn, beat}]
    ['hands', true, true, true, true, { guide: false, countIn: false, beat: false }],
    ['listen', true, true, true, true, { guide: true, countIn: true, beat: true }],
    ['listen', true, false, true, false, { guide: true, countIn: false, beat: false }],
    ['listen', true, true, false, true, { guide: true, countIn: true, beat: true }], // 시범 듣기는 시범음을 끄는 설정이 없다
    ['play', true, true, true, true, { guide: true, countIn: true, beat: true }],
    ['play', true, true, false, true, { guide: false, countIn: true, beat: true }],
    ['play', true, false, false, false, { guide: false, countIn: false, beat: false }],
    ['listen', false, true, true, true, { guide: false, countIn: false, beat: false }],
    ['play', false, true, true, true, { guide: false, countIn: false, beat: false }],
  ] as const)('소리 규칙: %s · 소리 %s · 예비박 %s · 시범음 %s · 박자 %s', async (activity, soundOn, countIn, followGuide, metronome, sound) => {
    const w = await boot('L05');
    w.settings.useSettings.getState().update({ soundOn, countIn, followGuide, metronome });
    const r = w.control.buildRunRequest(activity, 'L05', w.settings.useSettings.getState());
    expect(r.sound).toEqual(sound);
    expect(r.countIn).toBe(countIn); // 예비박 숫자는 소리와 상관없이 설정대로(손연습도 숫자는 보인다)
  });

  test('악기 음역은 함께 연주에서만, 낮은·높은 음을 둘 다 골랐을 때만 보낸다', async () => {
    const w = await boot('L05');
    const update = w.settings.useSettings.getState().update;
    update({ instrumentLow: 60, instrumentHigh: 79 });
    expect(w.control.buildRunRequest('play', 'L05', w.settings.useSettings.getState()).instrumentRange).toEqual({ low: 60, high: 79 });
    expect(w.control.buildRunRequest('listen', 'L05', w.settings.useSettings.getState()).instrumentRange).toBeNull();
    expect(w.control.buildRunRequest('hands', 'L05', w.settings.useSettings.getState()).instrumentRange).toBeNull();
    update({ instrumentLow: 60, instrumentHigh: null });
    expect(w.control.buildRunRequest('play', 'L05', w.settings.useSettings.getState()).instrumentRange).toBeNull();
    update({ instrumentLow: null, instrumentHigh: null });
    expect(w.control.buildRunRequest('play', 'L05', w.settings.useSettings.getState()).instrumentRange).toBeNull();
  });
});

describe('활동 버튼 누르기', () => {
  test('보기에서 시범 듣기: 지금 재생을 멈추고(이유 activity) → 구간 처음부터 시작, 지금 활동은 시범 듣기', async () => {
    const w = await boot();
    await w.control.pressActivityButton('listen');
    expect(w.engine.calls.map((c) => c[0])).toEqual(['stop', 'start']);
    expect(w.engine.calls[0]).toEqual(['stop', 'activity']);
    expect(w.engine.calls[1][2]).toBe('range-start');
    expect(request(w)).toMatchObject({ bpm: 60, countIn: true, sound: { guide: true, countIn: true, beat: true } });
    expect(w.lesson.useLesson.getState().activity).toBe('listen');
    expect(w.lesson.useLesson.getState().transport.state).toBe('COUNT_IN'); // 엔진 구독이 재생 상태 그림자를 채운다
  });

  test('같은 버튼: 재생 중이면 일시정지 → 한 번 더 누르면 저장한 마디에서 다시 시작', async () => {
    const w = await boot();
    await w.control.pressActivityButton('listen');
    w.engine.calls = [];
    await w.control.pressActivityButton('listen');
    expect(w.engine.names()).toEqual(['pause']);
    expect(w.lesson.useLesson.getState().transport.state).toBe('PAUSED');
    await w.control.pressActivityButton('listen');
    expect(w.engine.names()).toEqual(['pause', 'start']);
    expect(w.engine.calls[1][2]).toBe('restart-point');
    expect(w.lesson.useLesson.getState().transport.state).toBe('COUNT_IN');
  });

  test('보기·확인은 재생을 시작하지 않고 멈추기만 한다', async () => {
    const w = await boot();
    await w.control.pressActivityButton('play');
    w.engine.calls = [];
    await w.control.pressActivityButton('look');
    expect(w.engine.calls).toEqual([['stop', 'look']]);
    expect(w.lesson.useLesson.getState()).toMatchObject({ activity: 'look' });
    expect(w.lesson.useLesson.getState().transport.state).toBe('READY');
    await w.control.pressActivityButton('check');
    expect(w.engine.calls.at(-1)).toEqual(['stop', 'check']);
    expect(w.lesson.useLesson.getState().activity).toBe('check');
  });

  test('정지: 재생 상태가 무엇이든 READY 로, 활동은 그대로 (B2·"정지 버튼은 모든 상태에서 READY")', async () => {
    const w = await boot();
    for (const state of ['COUNT_IN', 'PLAYING', 'PAUSED', 'READY'] as const) {
      w.lesson.useLesson.getState().setActivity('hands');
      w.engine.set({ state, restartTick: state === 'PAUSED' ? 960 : null });
      w.control.pressStopButton();
      expect(w.engine.calls.at(-1), state).toEqual(['stop', 'user']);
      expect(w.lesson.useLesson.getState().transport.state, state).toBe('READY');
      expect(w.lesson.useLesson.getState().activity, state).toBe('hands');
    }
  });

  test('활동 버튼을 누르면 지도 메모가 닫힌다. 정지 버튼은 메모를 닫지 않는다 (5.11)', async () => {
    const w = await boot();
    w.lesson.useLesson.getState().setMemoOpen(true);
    w.control.pressStopButton();
    expect(w.lesson.useLesson.getState().memoOpen).toBe(true);
    await w.control.pressActivityButton('hands');
    expect(w.lesson.useLesson.getState().memoOpen).toBe(false);
  });

  test('시작이 거절되면 이유를 알림으로 알린다(지금 활동은 그 버튼이고 재생은 멈춘 채): 빠르기·구간·붙임줄·음역·곡', async () => {
    const w = await boot();
    const cases = [
      ['bpm', w.control.REFUSAL_NOTICE.bpm],
      ['range', w.control.REFUSAL_NOTICE.range],
      ['tie-boundary', w.control.REFUSAL_NOTICE['tie-boundary']],
      ['instrument-range', w.control.REFUSAL_NOTICE['instrument-range']],
      ['piece', w.control.REFUSAL_NOTICE.piece],
    ] as const;
    for (const [reason, text] of cases) {
      w.lesson.useLesson.getState().clearNotice();
      w.engine.startResult = { ok: false, reason };
      await w.control.pressActivityButton('play');
      expect(w.lesson.useLesson.getState().notice?.text, reason).toBe(text);
      expect(w.lesson.useLesson.getState().activity).toBe('play');
      expect(w.lesson.useLesson.getState().transport.state).toBe('READY');
      w.lesson.useLesson.getState().setActivity('look');
    }
  });

  test('이미 재생 중이라 거절된 것(running)은 알리지 않는다', async () => {
    const w = await boot();
    w.engine.startResult = { ok: false, reason: 'running' };
    await w.control.pressActivityButton('listen');
    expect(w.lesson.useLesson.getState().notice).toBeNull();
  });

  test('알림 문장은 모두 한 문장, 위 줄 제목 자리 두 줄 안(45글자 이내)에 들어간다 (4.9)', async () => {
    const w = await boot();
    const all = [...Object.values(w.control.REFUSAL_NOTICE), w.control.AUDIO_FAILED_NOTICE];
    for (const text of all) {
      expect(text.length, text).toBeLessThanOrEqual(45); // 실제 화면에서 잰 가장 긴 것은 41자(두 줄)
      expect(text, text).toMatch(/[.요]$/);
    }
  });
});

describe('소리 장치 깨우기 (6.7)', () => {
  test('소리 켬이고 연주 활동이면 시작 전에 깨운다: 장치 1개, 소리 단추 상태는 켬', async () => {
    const w = await boot();
    expect(w.audio.useAudioStatus.getState().status).toBe('idle');
    await w.control.pressActivityButton('listen');
    expect(w.audio.useAudioStatus.getState().status).toBe('ready');
    expect(FakeContext.last).not.toBeNull();
    expect(w.control.currentSoundState()).toBe('on');
  });

  test('손연습은 완전 무음이라 깨우지 않는다', async () => {
    const w = await boot();
    await w.control.pressActivityButton('hands');
    expect(FakeContext.last).toBeNull();
    expect(w.audio.useAudioStatus.getState().status).toBe('idle');
  });

  test('소리 끔이면 깨우지 않는다', async () => {
    const w = await boot();
    w.settings.useSettings.getState().update({ soundOn: false });
    await w.control.pressActivityButton('listen');
    expect(FakeContext.last).toBeNull();
    expect(w.control.currentSoundState()).toBe('off');
  });

  test('깨우지 못하면(이 브라우저에 소리 장치가 없음) 알리고 소리 없이 계속한다: 소리 단추는 켤 수 없음', async () => {
    const w = await boot();
    fake?.restore(); // 가짜 AudioContext 를 치운다 → ensureAudio 가 던진다
    fake = null;
    await w.control.pressActivityButton('listen');
    expect(w.lesson.useLesson.getState().notice?.text).toBe(w.control.AUDIO_FAILED_NOTICE);
    expect(w.audio.useAudioStatus.getState().status).toBe('failed');
    expect(w.control.currentSoundState()).toBe('unavailable');
    expect(w.engine.names()).toContain('start'); // 수업은 무음으로 계속한다
    expect(w.lesson.useLesson.getState().transport.state).toBe('COUNT_IN');
  });

  test('깨우는 일이 끝나지 않으면 0.8초 뒤 알림 없이 소리 없이 시작한다(허용을 못 받은 브라우저)', async () => {
    const w = await boot();
    class NeverResumes extends FakeContext {
      constructor() {
        super();
        this.state = 'suspended';
      }
      async resume() {
        await new Promise(() => {}); // 끝나지 않는다
      }
    }
    (globalThis as unknown as Record<string, unknown>).AudioContext = NeverResumes;
    vi.useFakeTimers();
    const pressed = w.control.pressActivityButton('listen');
    await vi.advanceTimersByTimeAsync(w.control.WAKE_WAIT_MS - 1);
    expect(w.engine.names()).toEqual([]); // 아직 기다리는 중
    await vi.advanceTimersByTimeAsync(1);
    await pressed;
    expect(w.engine.names()).toEqual(['stop', 'start']);
    expect(w.lesson.useLesson.getState().notice).toBeNull();
    expect(w.control.currentSoundState()).toBe('pending'); // 소리 단추는 '준비 중'으로 남는다
  });

  test('기다리는 시간은 1초를 넘지 않는다(소리 장치가 안 깨어도 수업이 멈춘 듯 보이지 않게)', async () => {
    const w = await boot();
    expect(w.control.WAKE_WAIT_MS).toBeGreaterThan(0);
    expect(w.control.WAKE_WAIT_MS).toBeLessThanOrEqual(1000);
  });

  test('깨우는 동안 한 번 더 누르면(두 번 빠르게 누름) 깨운 뒤의 상태로 표를 다시 본다: 시작 → 일시정지', async () => {
    const w = await boot();
    let open!: () => void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    class Slow extends FakeContext {
      constructor() {
        super();
        this.state = 'suspended';
      }
      async resume() {
        await gate;
        this.state = 'running';
      }
    }
    (globalThis as unknown as Record<string, unknown>).AudioContext = Slow;
    const first = w.control.pressActivityButton('listen');
    const second = w.control.pressActivityButton('listen');
    open();
    await Promise.all([first, second]);
    expect(w.engine.names()).toEqual(['stop', 'start', 'pause']);
    expect(w.lesson.useLesson.getState().transport.state).toBe('PAUSED');
  });

  test('wakeAudio: 이미 깨어 있으면 장치를 새로 만들지 않는다', async () => {
    const w = await boot();
    expect(await w.audio.wakeAudio()).toBe(true);
    const first = FakeContext.last;
    expect(await w.audio.wakeAudio()).toBe(true);
    expect(FakeContext.last).toBe(first);
  });

  test('wakeAudio: 멈춰 있는 장치는 깨운다', async () => {
    const w = await boot();
    await w.audio.wakeAudio();
    (FakeContext.last as FakeContext).state = 'suspended';
    expect(await w.audio.wakeAudio()).toBe(true);
    expect((FakeContext.last as FakeContext).state).toBe('running');
  });
});

describe('설정을 바꾸는 조작 (6.1의 둘째 표)', () => {
  test('재생 중에 빠르기를 바꾸면 일시정지하고, 바꾼 값은 저장소에 들어간다(다음 시작부터 적용)', async () => {
    const w = await boot();
    await w.control.pressActivityButton('listen');
    w.control.changeSetting({ bpm: 70 });
    expect(w.settings.useSettings.getState().bpm).toBe(70);
    expect(w.engine.names().at(-1)).toBe('configChanged');
    expect(w.lesson.useLesson.getState().transport.state).toBe('PAUSED');
    // 다시 시작하면 바뀐 빠르기로
    await w.control.pressActivityButton('listen');
    expect(request(w, 1).bpm).toBe(70);
  });

  test('멈춰 있을 때 바꾸면 아무것도 멈추지 않는다', async () => {
    const w = await boot();
    w.control.changeSetting({ repeat: true });
    expect(w.lesson.useLesson.getState().transport.state).toBe('READY');
    expect(w.settings.useSettings.getState().repeat).toBe(true);
  });

  test('소리 끄기: 설정이 바뀌고 재생 중이면 일시정지, 소리 켜기: 소리 장치를 깨운다', async () => {
    const w = await boot();
    await w.control.pressActivityButton('listen');
    await w.control.toggleSound();
    expect(w.settings.useSettings.getState().soundOn).toBe(false);
    expect(w.lesson.useLesson.getState().transport.state).toBe('PAUSED');
    expect(w.control.currentSoundState()).toBe('off');
    await w.control.toggleSound();
    expect(w.settings.useSettings.getState().soundOn).toBe(true);
    expect(w.control.currentSoundState()).toBe('on');
  });

  test('소리를 켜려는데 장치를 못 깨우면 알린다', async () => {
    const w = await boot();
    fake?.restore();
    fake = null;
    w.settings.useSettings.getState().update({ soundOn: false });
    await w.control.toggleSound();
    expect(w.settings.useSettings.getState().soundOn).toBe(true);
    expect(w.lesson.useLesson.getState().notice?.text).toBe(w.control.AUDIO_FAILED_NOTICE);
    expect(w.control.currentSoundState()).toBe('unavailable');
  });
});

describe('차시·대화상자', () => {
  test('차시를 바꾸면 재생을 멈추고(이유 lesson) 그 차시를 보기로 연다. 12차시는 확인', async () => {
    const w = await boot('L05');
    await w.control.pressActivityButton('listen');
    w.control.openLesson('L06');
    expect(w.engine.calls.at(-1)).toEqual(['stop', 'lesson']);
    expect(w.lesson.useLesson.getState()).toMatchObject({ inLesson: true, activity: 'look' });
    expect(w.session.useSession.getState().lessonId).toBe('L06');
    expect(w.lesson.useLesson.getState().transport.state).toBe('READY');
    w.control.openLesson('L12');
    expect(w.lesson.useLesson.getState().activity).toBe('check');
  });

  test('대화상자·메모를 열 때는 일시정지(overlay)', async () => {
    const w = await boot();
    await w.control.pressActivityButton('play');
    w.control.applyChange('overlay');
    expect(w.engine.names().at(-1)).toBe('pause');
    expect(w.lesson.useLesson.getState().transport.state).toBe('PAUSED');
  });

  test('"문제 n개": 차시마다 7.3의 표대로', async () => {
    const w = await boot();
    const expected = { L01: 2, L02: 1, L03: 2, L04: 2, L05: 6, L06: 4, L07: 4, L08: 2, L09: 1, L10: 1, L11: 1, L12: 12 } as const;
    for (const [id, count] of Object.entries(expected)) expect(w.control.questionCountOf(id as keyof typeof expected), id).toBe(count);
  });
});
