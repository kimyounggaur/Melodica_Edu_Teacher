// 차시 화면의 고르기 시험 (설계서 5.5·5.7, 6.1의 둘째 표, N5-1·N5-2): 칩·손자리·옥타브·연습이 재생을 멈춘 뒤 적용되고, 차시별로 저장되는지.
// 엔진은 흉내(FakeEngine)다 — 스피커로 듣는 것은 확인하지 않는다. 칩이 소리를 내지 않는 것(발음 0회)은 브라우저 시험이 맡는다.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { LessonId } from '../../src/content';
import { lessonViewOf } from '../../src/screens/lesson/lessonView';
import { installFakeAudio } from './support/fakeAudio';
import { FakeEngine } from './support/fakeEngine';
import { MemoryStorage } from './support/storeLab';

type World = {
  choice: typeof import('../../src/state/lessonChoice');
  lesson: typeof import('../../src/state/lessonStore');
  session: typeof import('../../src/state/sessionStore');
  engine: FakeEngine;
};

let fake: { restore(): void } | null = null;

async function boot(lessonId: LessonId = 'L07'): Promise<World> {
  vi.resetModules();
  vi.stubGlobal('localStorage', new MemoryStorage());
  const [choice, host, lesson, session] = await Promise.all([
    import('../../src/state/lessonChoice'),
    import('../../src/state/engineHost'),
    import('../../src/state/lessonStore'),
    import('../../src/state/sessionStore'),
  ]);
  const engine = new FakeEngine();
  host.setEngineForTests(engine);
  lesson.useLesson.getState().enterLesson(lessonId);
  engine.calls = [];
  return { choice, lesson, session, engine };
}

beforeEach(() => {
  fake = installFakeAudio();
});
afterEach(() => {
  vi.unstubAllGlobals();
  fake?.restore();
});

const stops = (w: World) => w.engine.calls.filter((c) => c[0] === 'stop');

describe('chooseNote: 칩으로 음 고르기', () => {
  test('고른 음의 번호를 차시별로 저장하고, 재생은 멈춘다(연습이 바뀌므로)', async () => {
    const w = await boot('L05');
    w.choice.chooseNote('L05', 2);
    expect(w.session.useSession.getState().perLesson.L05?.noteIndex).toBe(2);
    expect(w.engine.calls).toEqual([['stop', 'choice']]);
  });

  test('소리는 내지 않는다: 건반을 눌러 들려주는 명령(audition)이 없다', async () => {
    const w = await boot('L05');
    w.choice.chooseNote('L05', 1);
    expect(w.engine.auditions).toEqual([]);
    expect(w.engine.names()).not.toContain('start');
  });

  test('이미 고른 음이면 아무 일도 하지 않는다(재생이 멈추지 않는다). 처음에는 첫 음(0번)을 고른 것이다', async () => {
    const w = await boot('L05');
    w.choice.chooseNote('L05', 0);
    expect(w.engine.calls).toEqual([]);
    expect(w.session.useSession.getState().perLesson.L05).toBeUndefined();
    w.choice.chooseNote('L05', 2);
    w.engine.calls = [];
    w.choice.chooseNote('L05', 2);
    expect(w.engine.calls).toEqual([]);
  });

  test('차시마다 따로 저장한다', async () => {
    const w = await boot('L05');
    w.choice.chooseNote('L05', 1);
    w.choice.chooseNote('L02', 3);
    const { perLesson } = w.session.useSession.getState();
    expect([perLesson.L05?.noteIndex, perLesson.L02?.noteIndex]).toEqual([1, 3]);
  });

  test('재생 중에 고르면 멈춘다(예비박·재생 중 → 정지)', async () => {
    const w = await boot('L05');
    w.engine.set({ state: 'PLAYING' });
    w.choice.chooseNote('L05', 1);
    expect(w.engine.getTransport().state).toBe('READY');
  });
});

describe('choosePosition: 손자리 바꾸기 (7차시)', () => {
  test('바꾸면 재생을 멈춘 뒤 저장한다', async () => {
    const w = await boot('L07');
    w.choice.choosePosition('L07', 'c-position');
    expect(w.session.useSession.getState().perLesson.L07?.position).toBe('c-position');
    expect(stops(w)).toEqual([['stop', 'choice']]);
  });

  test('지금 손자리와 같으면 아무 일도 하지 않는다(7차시의 처음 손자리는 파 자리)', async () => {
    const w = await boot('L07');
    w.choice.choosePosition('L07', 'f-position');
    expect(w.engine.calls).toEqual([]);
    expect(w.session.useSession.getState().perLesson.L07).toBeUndefined();
  });

  test('바꿨다가 되돌리면 되돌린 값이 저장된다', async () => {
    const w = await boot('L07');
    w.choice.choosePosition('L07', 'c-position');
    w.choice.choosePosition('L07', 'f-position');
    expect(w.session.useSession.getState().perLesson.L07?.position).toBe('f-position');
    expect(stops(w)).toHaveLength(2);
  });
});

describe('chooseOctave: 옥타브', () => {
  test('고르면 재생을 멈추고 저장한다', async () => {
    const w = await boot('L05');
    w.choice.chooseOctave('L05', 1);
    expect(w.session.useSession.getState().perLesson.L05?.octave).toBe(1);
    expect(stops(w)).toEqual([['stop', 'choice']]);
  });

  test('범위 밖의 음을 눌러 옮겨 가 있던 건반(rangeLow)은 옥타브가 정한 범위로 돌아온다', async () => {
    const w = await boot('L05');
    w.lesson.useLesson.getState().showRange(72);
    w.choice.chooseOctave('L05', -1);
    expect(w.lesson.useLesson.getState().rangeLow).toBeNull();
  });

  test('같은 옥타브를 다시 골라도, 옮겨 가 있었다면 그 옥타브의 범위로 돌아온다', async () => {
    const w = await boot('L05');
    w.lesson.useLesson.getState().showRange(72);
    w.choice.chooseOctave('L05', 0);
    expect(w.lesson.useLesson.getState().rangeLow).toBeNull();
    expect(stops(w)).toHaveLength(1);
  });

  test('이미 그 옥타브이고 옮겨 가 있지도 않으면 아무 일도 하지 않는다', async () => {
    const w = await boot('L05');
    w.choice.chooseOctave('L05', 0);
    expect(w.engine.calls).toEqual([]);
  });
});

describe('choosePractice: 연습 고르기 (3·4차시 숨·박, N5-2)', () => {
  test('고르면 재생을 멈춘 뒤 저장한다', async () => {
    const w = await boot('L04');
    w.choice.choosePractice('L04', 'rest4');
    expect(w.session.useSession.getState().perLesson.L04?.pieceId).toBe('rest4');
    expect(stops(w)).toEqual([['stop', 'choice']]);
  });

  test('이미 지금 연습이면 아무 일도 하지 않는다(재생이 멈추지 않는다). 처음에는 첫 연습이 지금 연습이다', async () => {
    const w = await boot('L04');
    w.choice.choosePractice('L04', 'tongue4');
    expect(w.engine.calls).toEqual([]);
    expect(w.session.useSession.getState().perLesson.L04).toBeUndefined();
    w.choice.choosePractice('L04', 'long4');
    w.engine.calls = [];
    w.choice.choosePractice('L04', 'long4');
    expect(w.engine.calls).toEqual([]);
  });

  test('이 차시의 연습이 아니면 무시한다(다른 차시의 연습 이름이 와도 저장되지 않는다)', async () => {
    const w = await boot('L04');
    w.choice.choosePractice('L04', 'long2');
    w.choice.choosePractice('L04', 'nothing');
    expect(w.engine.calls).toEqual([]);
    expect(w.session.useSession.getState().perLesson.L04).toBeUndefined();
  });

  test('차시마다 따로 저장한다', async () => {
    const w = await boot('L03');
    w.choice.choosePractice('L03', 'long4');
    w.choice.choosePractice('L04', 'tie-demo');
    const { perLesson } = w.session.useSession.getState();
    expect([perLesson.L03?.pieceId, perLesson.L04?.pieceId]).toEqual(['long4', 'tie-demo']);
  });

  test('재생 중에 고르면 멈춘다', async () => {
    const w = await boot('L03');
    w.engine.set({ state: 'PLAYING' });
    w.choice.choosePractice('L03', 'long4');
    expect(w.engine.getTransport().state).toBe('READY');
  });

  test('두 음 연결(8차시)은 연습 이름을 pairId 에 저장한다(N5-3 이 쓴다)', async () => {
    const w = await boot('L08');
    w.choice.choosePractice('L08', 'pair-de');
    const saved = w.session.useSession.getState().perLesson.L08;
    expect(saved?.pairId).toBe('pair-de');
    expect(saved?.pieceId).toBeUndefined();
  });

  test('8차시: 재생 중에 다른 쌍을 고르면 멈추고 그 쌍을 저장한다, 같은 쌍을 다시 고르면 아무 일도 하지 않는다 (N5-3)', async () => {
    const w = await boot('L08');
    w.engine.set({ state: 'PLAYING' });
    w.choice.choosePractice('L08', 'pair-ga');
    expect(w.engine.getTransport().state).toBe('READY');
    expect(w.session.useSession.getState().perLesson.L08?.pairId).toBe('pair-ga');
    // 이미 그 쌍이면 재생이 멈추지 않는다
    w.engine.set({ state: 'PLAYING' });
    w.choice.choosePractice('L08', 'pair-ga');
    expect(w.engine.getTransport().state).toBe('PLAYING');
  });

  test('8차시: 마지막으로 고른 쌍이 남고, 이 차시의 쌍이 아닌 것(다른 차시의 연습)은 저장되지 않는다', async () => {
    const w = await boot('L08');
    w.choice.choosePractice('L08', 'pair-ab');
    w.choice.choosePractice('L08', 'rhythm-a');
    w.choice.choosePractice('L08', 'pair-bc');
    expect(w.session.useSession.getState().perLesson.L08).toEqual({ pairId: 'pair-bc' });
  });
});

describe('chooseRange: 연습 구간 (10~12차시 구간 칩, N5-5)', () => {
  const saved = (w: World, id: LessonId) => w.session.useSession.getState().perLesson[id];

  test('고르면 재생을 멈춘 뒤 저장한다', async () => {
    const w = await boot('L10');
    w.choice.chooseRange('L10', 'second');
    expect(saved(w, 'L10')?.range).toBe('second');
    expect(stops(w)).toEqual([['stop', 'choice']]);
  });

  test('이미 지금 구간이면 아무 일도 하지 않는다(재생이 멈추지 않는다). 처음에는 전체가 지금 구간이다', async () => {
    const w = await boot('L10');
    w.choice.chooseRange('L10', 'all');
    expect(w.engine.calls).toEqual([]);
    expect(saved(w, 'L10')).toBeUndefined();
    w.choice.chooseRange('L10', 'first');
    w.engine.calls = [];
    w.choice.chooseRange('L10', 'first');
    expect(w.engine.calls).toEqual([]);
  });

  test('전체로 되돌릴 수 있다', async () => {
    const w = await boot('L10');
    w.choice.chooseRange('L10', 'second');
    w.choice.chooseRange('L10', 'all');
    expect(saved(w, 'L10')?.range).toBe('all');
    expect(stops(w)).toHaveLength(2);
  });

  test('차시마다 따로 저장한다', async () => {
    const w = await boot('L10');
    w.choice.chooseRange('L10', 'first');
    w.choice.chooseRange('L11', 'second');
    w.choice.chooseRange('L12', 'first');
    expect(['L10', 'L11', 'L12'].map((id) => saved(w, id as LessonId)?.range)).toEqual(['first', 'second', 'first']);
  });

  test('한 마디짜리 연습(리듬 A)에서는 나눌 구간이 없어 무시한다', async () => {
    const w = await boot('L10');
    w.choice.choosePractice('L10', 'rhythm-a');
    w.engine.calls = [];
    w.choice.chooseRange('L10', 'second');
    w.choice.chooseRange('L10', 'first');
    expect(w.engine.calls).toEqual([]);
    expect(saved(w, 'L10')?.range).toBeUndefined();
  });

  test('구간은 연습을 바꿔도 남는다: 한 마디짜리 연습에서는 전체로 보이고, 두 마디 연습으로 돌아오면 다시 그 구간이다', async () => {
    const w = await boot('L10');
    w.choice.chooseRange('L10', 'second');
    const view = () => lessonViewOf('L10', saved(w, 'L10'), null, true);
    expect(view().practiceRange).toBe('second');
    w.choice.choosePractice('L10', 'rhythm-c');
    expect(view().practiceRange).toBe('all');
    expect(saved(w, 'L10')?.range).toBe('second');
    w.choice.choosePractice('L10', 'wb-exercise-steps-01');
    expect(view().practiceRange).toBe('second');
  });

  test('재생 중에 고르면 멈춘다', async () => {
    const w = await boot('L11');
    w.engine.set({ state: 'PLAYING' });
    w.choice.chooseRange('L11', 'first');
    expect(w.engine.getTransport().state).toBe('READY');
  });
});
