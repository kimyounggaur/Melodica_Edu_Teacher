// 수업 화면의 건반 입력 시험 (설계서 6.3~6.5, N4-3): 마우스와 키보드가 나눠 쓰는 입력 명령 한 벌(state/lessonInput)이
// 눌림 표시·소리·보이는 범위·악기 음역 알림을 화면 상태와 엔진에 어떻게 보내는지.
// 엔진은 흉내(FakeEngine)고 소리 장치도 흉내라서, 스피커로 듣는 것은 확인하지 않는다(브라우저 시험의 발음 횟수가 맡는다).
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { installFakeAudio } from './support/fakeAudio';
import { FakeEngine } from './support/fakeEngine';
import { MemoryStorage } from './support/storeLab';

type World = {
  input: typeof import('../../src/state/lessonInput');
  range: typeof import('../../src/state/keyRange');
  lesson: typeof import('../../src/state/lessonStore');
  settings: typeof import('../../src/state/settingsStore');
  session: typeof import('../../src/state/sessionStore');
  audio: typeof import('../../src/state/audioStatus');
  engine: FakeEngine;
};

let fake: { restore(): void } | null = null;

/** 저장소·입력 모듈을 새로 불러오고 엔진 자리에 흉내를 끼운 뒤 차시를 연다 */
async function boot(lessonId: 'L05' | 'L12' = 'L05'): Promise<World> {
  vi.resetModules();
  vi.stubGlobal('localStorage', new MemoryStorage());
  const [input, range, host, lesson, settings, session, audio] = await Promise.all([
    import('../../src/state/lessonInput'),
    import('../../src/state/keyRange'),
    import('../../src/state/engineHost'),
    import('../../src/state/lessonStore'),
    import('../../src/state/settingsStore'),
    import('../../src/state/sessionStore'),
    import('../../src/state/audioStatus'),
  ]);
  const engine = new FakeEngine();
  host.setEngineForTests(engine);
  lesson.useLesson.getState().enterLesson(lessonId);
  engine.calls = [];
  return { input, range, lesson, settings, session, audio, engine };
}

beforeEach(() => {
  fake = installFakeAudio();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fake?.restore();
});

const MOUSE = 'pointer:60';
const pressed = (w: World) => w.lesson.useLesson.getState().pressed;

describe('누르기와 떼기 (6.3)', () => {
  test('보기: 누르면 눌림 표시와 소리가 나고, 떼면 둘 다 끝난다', async () => {
    const w = await boot();
    w.input.lessonCommands().pressKey(60, MOUSE);
    expect(pressed(w)).toBe(60);
    expect(w.engine.auditions).toEqual([[60, MOUSE]]);
    w.input.lessonCommands().releaseKey(MOUSE);
    expect(pressed(w)).toBeNull();
    expect(w.engine.releases).toEqual([MOUSE]);
  });

  test('손연습은 완전 무음이지만 눌림 표시는 한다', async () => {
    const w = await boot();
    w.lesson.useLesson.getState().setActivity('hands');
    w.input.lessonCommands().pressKey(62, MOUSE);
    expect(pressed(w)).toBe(62);
    expect(w.engine.auditions).toEqual([]);
  });

  test('소리 끔: 눌림 표시는 하고 소리는 내지 않는다', async () => {
    const w = await boot();
    w.settings.useSettings.getState().update({ soundOn: false });
    w.input.lessonCommands().pressKey(64, MOUSE);
    expect(pressed(w)).toBe(64);
    expect(w.engine.auditions).toEqual([]);
  });

  test('시범 듣기·함께 연주 중에도 소리가 난다 (결정 3: 건반은 소리를 켜 두면 언제나 소리)', async () => {
    const w = await boot();
    for (const activity of ['listen', 'play'] as const) {
      w.lesson.useLesson.getState().setActivity(activity);
      w.engine.auditions.length = 0;
      w.input.lessonCommands().pressKey(60, MOUSE);
      expect(w.engine.auditions, activity).toEqual([[60, MOUSE]]);
      w.input.lessonCommands().releaseKey(MOUSE);
    }
  });
});

describe('같은 음 두 입력과 입력 한 벌 (6.5)', () => {
  test('마우스와 키보드가 같은 명령 한 벌을 쓴다: 마지막 입력이 음을 가진다', async () => {
    const w = await boot();
    const commands = w.input.lessonCommands();
    expect(w.input.lessonCommands()).toBe(commands); // 건반 카드(마우스)와 키보드가 같은 것을 받는다
    commands.pressKey(60, 'pointer:60');
    commands.pressKey(60, 'keyboard:Digit1');
    commands.releaseKey('pointer:60'); // 앞 입력을 놓아도 눌림 표시는 그대로다 (새 입력이 주인)
    expect(pressed(w)).toBe(60);
    // 엔진에는 놓았다고 알리고, 주인이 아닌 입력의 놓음은 엔진이 무시한다(음이 끊기지 않는 것은 엔진의 계약 테스트가 본다)
    expect(w.engine.releases).toEqual(['pointer:60']);
    commands.releaseKey('keyboard:Digit1');
    expect(pressed(w)).toBeNull();
    expect(w.engine.releases).toEqual(['pointer:60', 'keyboard:Digit1']);
  });

  test('새 입력을 먼저 놓으면 눌림 표시는 지워지고, 옛 입력이 아직 눌려 있어도 되살아나지 않는다', async () => {
    const w = await boot();
    const commands = w.input.lessonCommands();
    commands.pressKey(60, 'pointer:60');
    commands.pressKey(60, 'keyboard:Digit1');
    commands.releaseKey('keyboard:Digit1');
    expect(pressed(w)).toBeNull();
    commands.releaseKey('pointer:60'); // 옛 입력의 놓음도 눌림 표시를 건드리지 않는다
    expect(pressed(w)).toBeNull();
  });

  test('눌려 있던 건반을 모두 놓는다 (창을 바꾸거나 keyup 이 오지 않을 때)', async () => {
    const w = await boot();
    const commands = w.input.lessonCommands();
    commands.pressKey(60, 'keyboard:Digit1');
    commands.releaseAll();
    expect(pressed(w)).toBeNull();
    expect(w.engine.releases).toEqual(['keyboard:Digit1']);
  });

  test('정지는 눌림 표시도 지운다 (정지 버튼·0·Esc가 이 명령을 거친다)', async () => {
    const w = await boot();
    const commands = w.input.lessonCommands();
    commands.pressKey(67, MOUSE);
    commands.stop();
    expect(pressed(w)).toBeNull();
    expect(w.engine.names()).toContain('stop');
    // 정지 뒤에 늦게 온 떼기는 아무것도 하지 않는다
    w.engine.releases.length = 0;
    commands.releaseKey(MOUSE);
    expect(w.engine.releases).toEqual([]);
  });

  test('처음 상태로 돌리면 눌린 것을 놓고 새 명령 한 벌을 만든다', async () => {
    const w = await boot();
    const before = w.input.lessonCommands();
    before.pressKey(60, MOUSE);
    w.input.resetLessonCommands();
    expect(pressed(w)).toBeNull();
    expect(w.engine.releases).toEqual([MOUSE]);
    expect(w.input.lessonCommands()).not.toBe(before);
  });
});

describe('보이는 범위 (6.4)', () => {
  test('처음에는 옥타브 설정의 범위: 기본 C4~C5', async () => {
    const w = await boot();
    expect(w.input.visibleRange()).toEqual({ low: 60, high: 72 });
  });

  test('차시별 옥타브 설정을 따른다', async () => {
    const w = await boot();
    w.session.useSession.getState().setPerLesson('L05', { octave: -1 });
    expect(w.input.visibleRange()).toEqual({ low: 48, high: 60 });
    w.session.useSession.getState().setPerLesson('L05', { octave: 1 });
    expect(w.input.visibleRange()).toEqual({ low: 72, high: 84 });
  });

  test('범위 밖 음을 누르면 건반이 그 음이 있는 범위로 옮겨 가고, 옥타브 설정은 바뀌지 않는다', async () => {
    const w = await boot();
    w.input.lessonCommands().pressKey(74, 'keyboard:Digit2'); // Shift+2: 높은 레
    expect(w.lesson.useLesson.getState().rangeLow).toBe(72);
    expect(w.input.visibleRange()).toEqual({ low: 72, high: 84 });
    expect(pressed(w)).toBe(74);
    expect(w.engine.auditions).toEqual([[74, 'keyboard:Digit2']]); // 소리도 난다
    expect(w.session.useSession.getState().perLesson.L05?.octave).toBeUndefined();
    w.input.lessonCommands().pressKey(50, 'keyboard:Digit2'); // 낮은 쪽으로도
    expect(w.input.visibleRange()).toEqual({ low: 48, high: 60 });
  });

  test('보이는 범위 안의 음은 범위를 옮기지 않는다 (높은 도 포함)', async () => {
    const w = await boot();
    w.input.lessonCommands().pressKey(72, MOUSE);
    expect(w.lesson.useLesson.getState().rangeLow).toBeNull();
  });

  test('옥타브를 바꾼 차시에서는 그 범위 안의 음이 안이다 (높게 C5~C6, 낮게 C3~C4)', async () => {
    const w = await boot();
    const rangeLow = () => w.lesson.useLesson.getState().rangeLow;
    w.session.useSession.getState().setPerLesson('L05', { octave: 1 });
    w.input.lessonCommands().pressKey(74, MOUSE); // 기본 범위 밖이지만 높게 범위(72~84) 안
    expect(rangeLow()).toBeNull();
    w.input.lessonCommands().pressKey(60, MOUSE); // 높게 범위 밖
    expect(rangeLow()).toBe(60);
    w.lesson.useLesson.getState().showRange(null);
    w.session.useSession.getState().setPerLesson('L05', { octave: -1 });
    w.input.lessonCommands().pressKey(50, MOUSE); // 낮게 범위(48~60) 안
    expect(rangeLow()).toBeNull();
  });

  test('옮겨 간 범위 안의 음도 안이다: 같은 범위 안에서 눌러도 다시 옮기지 않는다', async () => {
    const w = await boot();
    w.input.lessonCommands().pressKey(74, MOUSE); // 72~84 로 옮겨 감
    expect(w.lesson.useLesson.getState().rangeLow).toBe(72);
    const showRange = vi.spyOn(w.lesson.useLesson.getState(), 'showRange');
    w.input.lessonCommands().pressKey(80, MOUSE); // 옮겨 간 범위 안
    expect(w.lesson.useLesson.getState().rangeLow).toBe(72);
    expect(showRange).not.toHaveBeenCalled();
  });

  test('차시를 바꾸면 옮겨 간 범위는 기본으로 돌아온다', async () => {
    const w = await boot();
    w.input.lessonCommands().pressKey(74, MOUSE);
    w.lesson.useLesson.getState().enterLesson('L06');
    expect(w.input.visibleRange()).toEqual({ low: 60, high: 72 });
  });
});

describe('소리 장치 깨우기 (6.7)', () => {
  test('소리를 켜 두면 건반을 누를 때 소리 장치를 깨운다', async () => {
    const w = await boot();
    expect(w.audio.useAudioStatus.getState().status).toBe('idle');
    w.input.lessonCommands().pressKey(60, MOUSE);
    expect(w.audio.useAudioStatus.getState().status).not.toBe('idle'); // 누르는 동작 안에서 바로 깨우기 시작한다
    await vi.waitFor(() => expect(w.audio.useAudioStatus.getState().status).toBe('ready'));
  });

  test('소리를 끄면 건반을 눌러도 소리 장치를 깨우지 않는다', async () => {
    const w = await boot();
    w.settings.useSettings.getState().update({ soundOn: false });
    w.input.lessonCommands().pressKey(60, MOUSE);
    await Promise.resolve();
    expect(w.audio.useAudioStatus.getState().status).toBe('idle');
  });
});

describe('활동 버튼·Esc와 이어진 명령 (6.1·6.6)', () => {
  test('활동 명령은 활동 버튼과 같은 길로 간다: 시범 듣기를 누르면 엔진이 시작한다', async () => {
    const w = await boot();
    w.input.lessonCommands().activity('listen');
    await vi.waitFor(() => expect(w.engine.names()).toContain('start'));
    expect(w.lesson.useLesson.getState().activity).toBe('listen');
  });

  test('Esc: 정지하고 열린 메모를 닫는다', async () => {
    const w = await boot();
    w.lesson.useLesson.getState().setMemoOpen(true);
    w.input.lessonCommands().pressKey(60, MOUSE);
    w.input.lessonCommands().escape();
    expect(w.lesson.useLesson.getState().memoOpen).toBe(false);
    expect(pressed(w)).toBeNull();
    expect(w.engine.names()).toContain('stop');
  });
});

describe('실제 악기 음역 밖 (5.5·6.5)', () => {
  const notice = (w: World) => w.lesson.useLesson.getState().notice?.text ?? null;

  test('음역을 정했고 그 밖의 음을 누르면 알린다. 눌림 표시와 소리는 그대로다', async () => {
    const w = await boot();
    w.settings.useSettings.getState().update({ instrumentLow: 60, instrumentHigh: 72 });
    w.input.lessonCommands().pressKey(76, MOUSE);
    expect(notice(w)).toBe(w.range.OUTSIDE_INSTRUMENT_NOTICE);
    expect(pressed(w)).toBe(76);
    expect(w.engine.auditions).toEqual([[76, MOUSE]]);
  });

  test('음역 안의 음(경계 포함)은 알리지 않는다', async () => {
    const w = await boot();
    w.settings.useSettings.getState().update({ instrumentLow: 60, instrumentHigh: 72 });
    for (const midi of [60, 67, 72]) {
      w.input.lessonCommands().pressKey(midi, MOUSE);
      w.input.lessonCommands().releaseKey(MOUSE);
    }
    expect(notice(w)).toBeNull();
  });

  test('음역을 정하지 않았으면 알리지 않는다', async () => {
    const w = await boot();
    w.input.lessonCommands().pressKey(40, MOUSE);
    expect(notice(w)).toBeNull();
  });

  test('떼는 것(눌림 지우기)은 알리지 않는다', async () => {
    const w = await boot();
    w.settings.useSettings.getState().update({ instrumentLow: 60, instrumentHigh: 72 });
    w.input.lessonCommands().pressKey(40, MOUSE);
    w.lesson.useLesson.getState().clearNotice();
    w.input.lessonCommands().releaseKey(MOUSE);
    expect(notice(w)).toBeNull();
  });
});
