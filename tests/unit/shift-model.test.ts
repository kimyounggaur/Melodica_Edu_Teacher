// 9차시 손자리 이동의 단계 시험 (설계서 5.7·4.7, 원 설계서 15.2·18.6-6, N5-4).
// 한 단계씩 보기("한 단계 앞으로")와 재생(쉬는 박의 cue)이 같은 단계·같은 손 진행값을 쓰는지, 정지 규칙이 지켜지는지 본다.
// 위쪽은 순수 함수(shiftModel.ts), 아래쪽은 진짜 엔진을 무음 시계로 돌려 정지 규칙(state/shiftHold.ts)을 본다.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { content } from '../../src/content';
import { MOVEMENT_STAGES, movementPose } from '../../src/draw/hand/movementPose';
import { cueAt, createEngine, type Engine, type RunRequest } from '../../src/engine';
import { PPQ, type Piece } from '../../src/music/domain';
import {
  DEFAULT_ROUTE, SHIFT_LAST, SHIFT_STEP_NAMES, STAGE_EDGES, STEP_PROGRESS,
  cueProgressOf, heldStepOf, nextStep, routeOf, routeText, shiftSceneOf,
  type ShiftInput, type ShiftStep,
} from '../../src/music/shiftModel';
import { MemoryStorage } from './support/storeLab';

const demo: Piece = content.pieces['shift-demo'];
const route = routeOf(demo);
const C = 'c-position';
const F = 'f-position';
/** 손 그림이 단계마다 그리는 모양(movementPose 의 phase): 떼기 · 들기 · 이동 · 준비 */
const PHASES = ['release', 'lift', 'translate', 'settle'] as const;

describe('단계 이름과 값 (설계서 5.7, 1.x 의 값)', () => {
  test('단계 이름은 떼기 · 들기 · 이동 · 준비 · 완료 순서이고, 마지막이 완료(4)다', () => {
    expect([...SHIFT_STEP_NAMES]).toEqual(['떼기', '들기', '이동', '준비', '완료']);
    expect(SHIFT_LAST).toBe(4);
  });

  test('한 단계씩 볼 때 손의 진행값은 1.x 값 그대로: 0 · 0.22 · 0.6 · 0.93', () => {
    expect([...STEP_PROGRESS]).toEqual([0, 0.22, 0.6, 0.93]);
  });

  test('재생 중 단계 경계는 손 그림의 이동 구간(MOVEMENT_STAGES)과 같다', () => {
    expect([...STAGE_EDGES]).toEqual([0, MOVEMENT_STAGES.lift, MOVEMENT_STAGES.translate, MOVEMENT_STAGES.settle, 1]);
  });

  test('한 단계씩 볼 때의 진행값은 각 단계의 손 모양(떼기·들기·이동·준비) 안에 있다', () => {
    STEP_PROGRESS.forEach((progress, step) => {
      expect(movementPose(progress, false).phase, SHIFT_STEP_NAMES[step]).toBe(PHASES[step]);
      expect(progress, SHIFT_STEP_NAMES[step]).toBeGreaterThanOrEqual(STAGE_EDGES[step]);
      expect(progress, SHIFT_STEP_NAMES[step]).toBeLessThan(STAGE_EDGES[step + 1]);
    });
  });

  test('이동 길: 9차시 곡은 도 자리 → 파 자리이고, cue 가 없는 곡은 같은 기본 길이다', () => {
    expect(route).toEqual({ from: C, to: F });
    expect(routeText(route)).toBe('도 자리 → 파 자리');
    expect(routeOf(content.pieces['long2'])).toEqual(DEFAULT_ROUTE);
    expect(routeText({ from: F, to: C })).toBe('파 자리 → 도 자리');
  });

  test('한 단계 앞으로: 처음 → 떼기 → 들기 → 이동 → 준비 → 완료, 완료에서는 그대로', () => {
    const seen: Array<ShiftStep | null> = [null];
    for (let i = 0; i < 6; i += 1) seen.push(nextStep(seen[seen.length - 1]));
    expect(seen).toEqual([null, 0, 1, 2, 3, 4, 4]);
  });
});

describe('재생 중의 손 진행값 (4.7: 떼기 10% · 들기 20% · 이동 50% · 준비 20%)', () => {
  test('각 단계의 처음과 끝은 단계 경계에 놓인다', () => {
    const edge = (step: 0 | 1 | 2 | 3, progress: number) => cueProgressOf({ step, progress });
    expect([0, 1, 2, 3].map((s) => edge(s as 0 | 1 | 2 | 3, 0))).toEqual([0, 0.15, 0.3, 0.8]);
    expect([0, 1, 2, 3].map((s) => edge(s as 0 | 1 | 2 | 3, 1))).toEqual([0.15, 0.3, 0.8, 1]);
    expect(edge(2, 0.5)).toBeCloseTo(0.55, 10);
  });

  test('범위 밖이나 숫자가 아닌 진행은 0~1 로 눌러 담는다', () => {
    expect(cueProgressOf({ step: 1, progress: -3 })).toBe(0.15);
    expect(cueProgressOf({ step: 1, progress: 7 })).toBe(0.3);
    expect(cueProgressOf({ step: 1, progress: Number.NaN })).toBe(0.15);
  });

  test('이동하는 쉼의 모든 tick 에서: 단계 목록과 손 모양이 같은 단계를 가리키고, 손은 앞으로만 가며, 손자리 번호는 먼저 바뀌지 않는다', () => {
    const cue = demo.cues?.[0];
    expect(cue).toBeDefined();
    if (!cue) return;
    const share = [0, 0, 0, 0];
    let previous = -1;
    for (let tick = cue.startTick; tick < cue.startTick + cue.durationTick; tick += 1) {
      const frameCue = cueAt(demo, tick);
      expect(frameCue, `tick ${tick}`).not.toBeNull();
      if (!frameCue) continue;
      const scene = shiftSceneOf({ running: true, position: C, cue: frameCue, step: null }, route);
      expect(scene.step, `tick ${tick}`).toBe(frameCue.step);
      expect(scene.position, `tick ${tick} · 새 손자리는 준비가 끝나야 켜진다`).toBe(C);
      const progress = scene.movement?.progress ?? -1;
      expect(progress, `tick ${tick} · 뒤로 가지 않는다`).toBeGreaterThanOrEqual(previous);
      expect(movementPose(progress, false).phase, `tick ${tick}`).toBe(PHASES[frameCue.step]);
      previous = progress;
      share[frameCue.step] += 1;
    }
    // 시간으로는 10 · 20 · 50 · 20 %
    expect(share.map((n) => n / cue.durationTick)).toEqual([0.1, 0.2, 0.5, 0.2]);
    // 끝에서는 손이 거의 다 내려앉았다(진행값 1 에 닿는 순간은 cue 가 끝나 도착 손자리가 켜질 때다)
    expect(previous).toBeGreaterThan(0.99);
    expect(previous).toBeLessThan(1);
  });

  test('모션 줄이기: 이동하는 쉼에서는 정지 그림 세 장(출발 · 중간 · 도착)만 보인다', () => {
    const cue = demo.cues?.[0];
    if (!cue) throw new Error('9차시 곡에 cue 가 없습니다');
    const stills = new Set<string>();
    for (let tick = cue.startTick; tick < cue.startTick + cue.durationTick; tick += 8) {
      const frameCue = cueAt(demo, tick);
      if (!frameCue) continue;
      const movement = shiftSceneOf({ running: true, position: C, cue: frameCue, step: null }, route).movement;
      const pose = movementPose(movement?.progress ?? 0, true);
      stills.add(`${pose.translation}|${pose.lift}`);
    }
    expect(stills).toEqual(new Set(['0|0', '0.5|-22', '1|0']));
  });
});

describe('장면 하나(shiftSceneOf): 단계 목록의 강조와 손 모양이 같은 값에서 나온다', () => {
  const stepMode = (step: ShiftStep | null): ShiftInput => ({ running: false, position: C, cue: null, step });

  test('단계별 보기: 처음은 출발 손자리에 놓여 있고 단계는 없다', () => {
    expect(shiftSceneOf(stepMode(null), route)).toEqual({ step: null, position: C, movement: null });
  });

  test.each([0, 1, 2, 3] as const)('단계별 보기: %i 단계는 출발 손자리에서 1.x 진행값으로 움직이는 중이다(손자리 번호는 그대로)', (step) => {
    const scene = shiftSceneOf(stepMode(step), route);
    expect(scene.step).toBe(step);
    expect(scene.position).toBe(C);
    expect(scene.movement).toEqual({ from: C, to: F, progress: STEP_PROGRESS[step] });
  });

  test('단계별 보기: 완료는 도착 손자리에 놓여 있다(움직임 없음)', () => {
    expect(shiftSceneOf(stepMode(4), route)).toEqual({ step: 4, position: F, movement: null });
  });

  test('재생·이동 중: 그 단계가 강조되고 손은 cue 의 진행값으로 움직이며, 손자리는 출발 그대로다', () => {
    const scene = shiftSceneOf({ running: true, position: C, cue: { step: 2, progress: 0.5 }, step: null }, route);
    expect(scene.step).toBe(2);
    expect(scene.position).toBe(C);
    expect(scene.movement).toEqual({ from: C, to: F, progress: 0.55 });
  });

  test('재생·이동 밖: 곡이 가리키는 손자리에 놓여 있고, 도착 손자리일 때만 완료가 강조된다', () => {
    expect(shiftSceneOf({ running: true, position: C, cue: null, step: null }, route)).toEqual({ step: null, position: C, movement: null });
    expect(shiftSceneOf({ running: true, position: F, cue: null, step: null }, route)).toEqual({ step: 4, position: F, movement: null });
  });

  test('재생 중에는 단계별 보기의 단계를 보지 않는다(재생이 정한다)', () => {
    const scene = shiftSceneOf({ running: true, position: C, cue: null, step: 3 }, route);
    expect(scene).toEqual({ step: null, position: C, movement: null });
  });

  test('같은 단계는 한 단계씩 볼 때도 재생에서도 같은 손 모양 그룹(떼기·들기·이동·준비)에 있다', () => {
    for (const step of [0, 1, 2, 3] as const) {
      const stepped = shiftSceneOf(stepMode(step), route).movement?.progress ?? -1;
      const played = shiftSceneOf({ running: true, position: C, cue: { step, progress: 0.5 }, step: null }, route).movement?.progress ?? -1;
      expect(movementPose(stepped, false).phase, SHIFT_STEP_NAMES[step]).toBe(movementPose(played, false).phase);
    }
  });
});

describe('정지 규칙 (원 설계서 18.6-6): 멈추기 직전 프레임이 정한다', () => {
  test('이동 전에 멈추면 출발 손자리(단계 없음), 이동 중에 멈추면 이동 시작 직전의 출발 손자리(단계 없음)', () => {
    expect(heldStepOf({ position: C, cue: null }, route)).toBeNull();
    expect(heldStepOf({ position: C, cue: { step: 2, progress: 0.4 } }, route)).toBeNull();
    expect(heldStepOf({ position: C, cue: { step: 3, progress: 0.99 } }, route)).toBeNull();
  });

  test('준비가 끝나 도착 손자리가 켜진 뒤에 멈추면 도착 손자리에 남는다(완료)', () => {
    expect(heldStepOf({ position: F, cue: null }, route)).toBe(SHIFT_LAST);
  });
});

// ── 진짜 엔진으로 보는 정지 규칙: 무음 시계를 시험이 직접 흘린다 ──
const BPM = 120;
const BEAT_MS = 60_000 / BPM;
const STEP_MS = 20;
const SILENT = { guide: false, countIn: false, beat: false };
/** 예비박(4박)과 엔진의 준비 40ms 뒤에 곡이 시작한다 */
const START_MS = 40 + 4 * BEAT_MS;
/** 곡 안에서 이동(쉬는 박)은 2박째 끝에서 시작해 한 마디 길이의 절반(2박) 동안이다 */
const CUE_START_MS = START_MS + 2 * BEAT_MS;
const CUE_END_MS = CUE_START_MS + 2 * BEAT_MS;
const PIECE_END_MS = START_MS + (demo.totalTicks / PPQ) * BEAT_MS;

let ms = 0;
let engine: Engine | null = null;

async function boot(lessonId: 'L09' | 'L10' = 'L09') {
  vi.resetModules();
  vi.stubGlobal('localStorage', new MemoryStorage());
  const [lesson, hold] = await Promise.all([import('../../src/state/lessonStore'), import('../../src/state/shiftHold')]);
  ms = 0;
  engine = createEngine({ perfNow: () => ms, win: null, doc: null });
  const off = hold.bindShiftHold(engine);
  lesson.useLesson.getState().enterLesson(lessonId);
  const request = (patch: Partial<RunRequest> = {}): RunRequest => ({ piece: content.pieces[lessonId === 'L09' ? 'shift-demo' : 'wb-exercise-steps-01'], bpm: BPM, countIn: true, repeat: false, sound: SILENT, ...patch });
  const runTo = (until: number) => {
    while (ms < until) {
      ms = Math.min(until, ms + STEP_MS);
      engine?.frame();
    }
  };
  return { lesson: lesson.useLesson, off, request, runTo, engine };
}

afterEach(() => {
  engine?.dispose();
  engine = null;
  vi.unstubAllGlobals();
});

describe('정지 규칙을 진짜 엔진으로: 재생이 멈추거나 끝나면 단계별 보기의 값이 정해진다', () => {
  test('시작 전에는 단계가 없다(처음)', async () => {
    const w = await boot();
    expect(w.lesson.getState().shiftStep).toBeNull();
    w.off();
  });

  test('이동 시작 전(첫 음)에 멈추면 출발 손자리: 단계 없음', async () => {
    const w = await boot();
    expect(w.engine.start(w.request())).toEqual({ ok: true });
    w.runTo(START_MS + BEAT_MS);
    w.engine.stop('user');
    expect(w.lesson.getState().shiftStep).toBeNull();
    w.off();
  });

  test('예비박에 멈춰도 단계 없음', async () => {
    const w = await boot();
    w.engine.start(w.request());
    w.runTo(BEAT_MS);
    expect(w.engine.getTransport().state).toBe('COUNT_IN');
    w.engine.stop('user');
    expect(w.lesson.getState().shiftStep).toBeNull();
    w.off();
  });

  test.each([
    ['떼기(이동 시작 직후)', CUE_START_MS + 40],
    ['이동 한가운데', CUE_START_MS + BEAT_MS],
    ['준비 끝 직전(아직 도착 손자리가 켜지지 않음)', CUE_END_MS - 40],
  ])('이동 중(%s)에 멈추면 이동 시작 직전의 출발 손자리로 돌아간다: 단계 없음', async (_name, at) => {
    const w = await boot();
    w.engine.start(w.request());
    w.runTo(at);
    expect(w.engine.getSnapshot().cue, '이동 중이어야 한다').not.toBeNull();
    w.engine.stop('user');
    expect(w.lesson.getState().shiftStep).toBeNull();
    w.off();
  });

  test.each([
    ['준비가 끝난 바로 뒤', CUE_END_MS + 40],
    ['높은 도를 누르는 중', CUE_END_MS + BEAT_MS],
    ['마지막 쉼', CUE_END_MS + 3 * BEAT_MS],
  ])('이동이 끝난 뒤(%s)에 멈추면 도착 손자리에 남는다: 완료', async (_name, at) => {
    const w = await boot();
    w.engine.start(w.request());
    w.runTo(at);
    expect(w.engine.getSnapshot().position).toBe('f-position');
    w.engine.stop('user');
    expect(w.lesson.getState().shiftStep).toBe(4);
    w.off();
  });

  test('끝까지 재생이 끝나면 도착 손자리에 남는다: 완료', async () => {
    const w = await boot();
    w.engine.start(w.request());
    w.runTo(PIECE_END_MS + 400);
    expect(w.engine.getTransport().state).toBe('READY');
    expect(w.lesson.getState().shiftStep).toBe(4);
    w.off();
  });

  test('일시정지한 자리에서 멈춰도 그 프레임이 정한다(이동 중이면 처음, 이동 뒤면 완료)', async () => {
    const mid = await boot();
    mid.engine.start(mid.request());
    mid.runTo(CUE_START_MS + BEAT_MS);
    mid.engine.pause();
    expect(mid.engine.getTransport().state).toBe('PAUSED');
    expect(mid.engine.getSnapshot().cue, '일시정지해도 이동 중 장면이 남는다').not.toBeNull();
    mid.engine.stop('user');
    expect(mid.lesson.getState().shiftStep).toBeNull();
    mid.off();
    engine?.dispose();

    const after = await boot();
    after.engine.start(after.request());
    after.runTo(CUE_END_MS + BEAT_MS);
    after.engine.pause();
    after.engine.stop('user');
    expect(after.lesson.getState().shiftStep).toBe(4);
    after.off();
  });

  test('도착 손자리에 남은 뒤 새로 시작해서 이동 전에 멈추면 처음으로 돌아간다', async () => {
    const w = await boot();
    w.engine.start(w.request());
    w.runTo(CUE_END_MS + BEAT_MS);
    w.engine.stop('user');
    expect(w.lesson.getState().shiftStep).toBe(4);
    w.engine.start(w.request());
    w.runTo(ms + BEAT_MS);
    w.engine.stop('user');
    expect(w.lesson.getState().shiftStep).toBeNull();
    w.off();
  });

  test('재생 중이 아닐 때의 멈춤(READY 에서 정지)은 단계별 보기의 값을 건드리지 않는다', async () => {
    const w = await boot();
    w.lesson.getState().setShiftStep(2);
    w.engine.stop('choice');
    expect(w.lesson.getState().shiftStep).toBe(2);
    w.off();
  });

  test('손자리 이동 차시가 아니면 단계를 적지 않는다', async () => {
    const w = await boot('L10');
    w.engine.start(w.request());
    w.runTo(START_MS + 2 * BEAT_MS);
    w.engine.stop('user');
    expect(w.lesson.getState().shiftStep).toBeNull();
    w.off();
  });

  test('차시를 열면 단계는 처음으로 돌아간다', async () => {
    const w = await boot();
    w.lesson.getState().setShiftStep(3);
    w.lesson.getState().enterLesson('L09');
    expect(w.lesson.getState().shiftStep).toBeNull();
    w.off();
  });
});
