// 확인 화면의 상태와 움직임 (설계서 3.6·5.8·6.4, N6-1): 문제 번호 · 공개한 문제 · 표시한 답, 이전·다음 문제,
// 차시를 열면 처음으로, 확인 화면에서 건반을 눌러도 보이는 범위가 움직이지 않는 것.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { installFakeAudio } from './support/fakeAudio';
import { FakeEngine } from './support/fakeEngine';
import { MemoryStorage } from './support/storeLab';

type World = {
  check: typeof import('../../src/state/checkStore');
  control: typeof import('../../src/state/checkControl');
  input: typeof import('../../src/state/lessonInput');
  lesson: typeof import('../../src/state/lessonStore');
  session: typeof import('../../src/state/sessionStore');
  engine: FakeEngine;
};

let fake: { restore(): void } | null = null;

/** 저장소를 새로 불러오고 엔진 자리에 흉내를 끼운 뒤 차시를 연다 */
async function boot(lessonId: 'L01' | 'L02' | 'L05' | 'L07' | 'L08' = 'L07'): Promise<World> {
  vi.resetModules();
  vi.stubGlobal('localStorage', new MemoryStorage());
  const [check, control, input, host, lesson, session] = await Promise.all([
    import('../../src/state/checkStore'),
    import('../../src/state/checkControl'),
    import('../../src/state/lessonInput'),
    import('../../src/state/engineHost'),
    import('../../src/state/lessonStore'),
    import('../../src/state/sessionStore'),
  ]);
  const engine = new FakeEngine();
  host.setEngineForTests(engine);
  lesson.useLesson.getState().enterLesson(lessonId);
  engine.calls = [];
  return { check, control, input, lesson, session, engine };
}

beforeEach(() => {
  fake = installFakeAudio();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fake?.restore();
});

describe('문제 번호 (5.8: 이전·다음 문제)', () => {
  test('처음에는 첫 문제이고 공개한 것도 표시한 답도 없다', async () => {
    const w = await boot();
    expect(w.check.useCheck.getState()).toMatchObject({ index: 0, revealed: {}, marks: {} });
  });

  test('go 는 0 ~ 문제 수−1 안으로 맞춘다', async () => {
    const w = await boot();
    const { go } = w.check.useCheck.getState();
    go(2, 4);
    expect(w.check.useCheck.getState().index).toBe(2);
    go(9, 4);
    expect(w.check.useCheck.getState().index).toBe(3);
    go(-3, 4);
    expect(w.check.useCheck.getState().index).toBe(0);
    go(1.9, 4); // 소수는 버린다
    expect(w.check.useCheck.getState().index).toBe(1);
    go(5, 0); // 문제가 없어도 0
    expect(w.check.useCheck.getState().index).toBe(0);
  });

  test('다음·이전 문제: 지금 차시의 문제 수 안에서만 움직이고 끝에서 멈춘다 (7차시는 4문제)', async () => {
    const w = await boot('L07');
    const index = () => w.check.useCheck.getState().index;
    w.control.prevQuestion();
    expect(index()).toBe(0);
    for (const want of [1, 2, 3, 3, 3]) {
      w.control.nextQuestion();
      expect(index()).toBe(want);
    }
    for (const want of [2, 1, 0, 0]) {
      w.control.prevQuestion();
      expect(index()).toBe(want);
    }
  });

  test('문제가 하나뿐인 차시(2차시)는 어느 쪽으로도 움직이지 않는다', async () => {
    const w = await boot('L02');
    w.control.nextQuestion();
    expect(w.check.useCheck.getState().index).toBe(0);
    w.control.prevQuestion();
    expect(w.check.useCheck.getState().index).toBe(0);
  });

  test('두 문제인 차시(1차시)는 한 번만 넘어간다', async () => {
    const w = await boot('L01');
    w.control.nextQuestion();
    expect(w.check.useCheck.getState().index).toBe(1);
    w.control.nextQuestion();
    expect(w.check.useCheck.getState().index).toBe(1);
  });

  test('입력 명령 한 벌의 nextQuestion·prevQuestion 이 같은 길로 간다 (PageUp/PageDown·←/→·리모컨)', async () => {
    const w = await boot('L07');
    w.input.lessonCommands().nextQuestion();
    w.input.lessonCommands().nextQuestion();
    expect(w.check.useCheck.getState().index).toBe(2);
    w.input.lessonCommands().prevQuestion();
    expect(w.check.useCheck.getState().index).toBe(1);
  });

  test('두 음 연결(8차시)은 지금 고른 쌍의 음 수만큼 문제가 있다', async () => {
    const w = await boot('L08');
    expect(w.control.currentCheckItems().map((item) => item.key)).toEqual(['conceal-names-60', 'conceal-names-62']);
    w.session.useSession.getState().setPerLesson('L08', { pairId: 'pair-ef' });
    expect(w.control.currentCheckItems().map((item) => item.key)).toEqual(['conceal-names-64', 'conceal-names-65']);
  });
});

describe('정답 공개 (5.8: 정답 보기 ↔ 정답 다시 가리기)', () => {
  test('문제마다 따로 공개하고, 다시 누르면 가린다', async () => {
    const w = await boot();
    const { toggleReveal } = w.check.useCheck.getState();
    toggleReveal('Q05');
    expect(w.check.useCheck.getState().revealed).toEqual({ Q05: true });
    toggleReveal('Q06');
    expect(w.check.useCheck.getState().revealed).toEqual({ Q05: true, Q06: true });
    toggleReveal('Q05');
    expect(w.check.useCheck.getState().revealed).toEqual({ Q06: true });
  });

  test('선택자: 공개 여부는 문제 이름으로 읽는다', async () => {
    const w = await boot();
    w.check.useCheck.getState().toggleReveal('Q05');
    const state = w.check.useCheck.getState();
    expect(w.check.selectRevealed('Q05')(state)).toBe(true);
    expect(w.check.selectRevealed('Q06')(state)).toBe(false);
  });

  test('문제 번호를 옮겨도 공개 상태는 남는다 (그 차시에 머무는 동안 기억한다)', async () => {
    const w = await boot('L07');
    w.check.useCheck.getState().toggleReveal('Q05');
    w.control.nextQuestion();
    w.control.prevQuestion();
    expect(w.check.useCheck.getState().revealed).toEqual({ Q05: true });
  });
});

describe('표시한 답 ("고른 답")', () => {
  test('하나만 고르는 문제: 새로 고르면 앞의 것이 바뀌고, 같은 것을 다시 누르면 지운다', async () => {
    const w = await boot();
    const { toggleMark } = w.check.useCheck.getState();
    const marks = () => w.check.useCheck.getState().marks.Q02;
    toggleMark('Q02', 1, false);
    expect(marks()).toEqual([1]);
    toggleMark('Q02', 3, false);
    expect(marks()).toEqual([3]);
    toggleMark('Q02', 3, false);
    expect(marks()).toEqual([]);
  });

  test('여러 개 고르는 문제(Q01 건반): 눌러 더하고 다시 눌러 뺀다', async () => {
    const w = await boot();
    const { toggleMark } = w.check.useCheck.getState();
    const marks = () => w.check.useCheck.getState().marks.Q01;
    toggleMark('Q01', 60, true);
    toggleMark('Q01', 72, true);
    expect(marks()).toEqual([60, 72]);
    toggleMark('Q01', 60, true);
    expect(marks()).toEqual([72]);
  });

  test('문제마다 따로 기억한다', async () => {
    const w = await boot();
    const { toggleMark } = w.check.useCheck.getState();
    toggleMark('Q02', 2, false);
    toggleMark('Q06', 4, false);
    expect(w.check.useCheck.getState().marks).toEqual({ Q02: [2], Q06: [4] });
  });

  test('표시가 없는 문제는 늘 같은 빈 배열을 돌려준다 (헛된 다시 그리기를 막는다)', async () => {
    const w = await boot();
    const state = w.check.useCheck.getState();
    expect(w.check.selectMarks('Q02')(state)).toBe(w.check.selectMarks('Q06')(state));
    expect(w.check.selectMarks('Q02')(state)).toEqual([]);
  });
});

describe('차시를 열면 처음으로', () => {
  test('새 차시를 열면 문제 번호 · 공개 · 표시한 답이 모두 비워진다', async () => {
    const w = await boot('L07');
    w.control.nextQuestion();
    w.check.useCheck.getState().toggleReveal('Q05');
    w.check.useCheck.getState().toggleMark('Q06', 2, false);
    w.lesson.useLesson.getState().enterLesson('L01');
    expect(w.check.useCheck.getState()).toMatchObject({ index: 0, revealed: {}, marks: {} });
  });

  test('활동을 바꿨다 돌아와도 그대로다: 확인 → 보기 → 확인', async () => {
    const w = await boot('L07');
    w.lesson.useLesson.getState().setActivity('check');
    w.control.nextQuestion();
    w.check.useCheck.getState().toggleReveal('Q06');
    w.lesson.useLesson.getState().setActivity('look');
    w.lesson.useLesson.getState().setActivity('check');
    expect(w.check.useCheck.getState()).toMatchObject({ index: 1, revealed: { Q06: true } });
  });
});

describe('확인 화면에서 건반을 누를 때 (6.4)', () => {
  const MOUSE = 'pointer:60';

  test('보이는 범위 밖의 음을 눌러도 건반의 보이는 범위는 움직이지 않는다', async () => {
    const w = await boot('L07');
    w.lesson.useLesson.getState().setActivity('check');
    w.input.lessonCommands().pressKey(84, MOUSE); // 확인 화면의 건반 그림은 C4~C6 까지 그리지만 수업 화면의 범위와는 별개다
    expect(w.lesson.useLesson.getState().rangeLow).toBeNull();
    expect(w.lesson.useLesson.getState().pressed).toBe(84);
  });

  test('수업 화면에서는 범위 밖의 음이 범위를 옮긴다 (확인 화면의 예외가 다른 화면에 새지 않는다)', async () => {
    const w = await boot('L05');
    w.lesson.useLesson.getState().setActivity('look');
    w.input.lessonCommands().pressKey(84, MOUSE);
    expect(w.lesson.useLesson.getState().rangeLow).toBe(84);
  });

  test('확인 화면에서도 소리는 난다 (결정 3: 건반은 소리를 켜 두면 언제나 소리)', async () => {
    const w = await boot('L07');
    w.lesson.useLesson.getState().setActivity('check');
    w.input.lessonCommands().pressKey(60, MOUSE);
    expect(w.engine.auditions).toEqual([[60, MOUSE]]);
  });
});
