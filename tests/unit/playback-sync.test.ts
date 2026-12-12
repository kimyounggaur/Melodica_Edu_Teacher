// 재생 일관성 시험 (설계서 6.8, N4-4): 진짜 엔진을 무음 시계로 돌리고, 재생 중 수십 번 시점마다
// "악보 커서의 음 = 눌린 건반 = 누르는 손가락의 음 = 큰 계이름" 인지, 쉼에서는 건반 눌림이 0이고 커서가 쉼표에 있는지,
// 예비박 숫자가 4·3·2·1 차례인지, 일시정지 → 다시 시작이 그 마디 처음(붙임줄이면 앞 마디)인지 본다.
// 모든 차시의 모든 연습(음 익히기 차시는 고른 음마다)을 돌린다. 화면이 아니라 화면이 읽는 값(shownOf)을 보는 시험이고,
// 같은 것을 실제 브라우저의 화면에서 보는 것은 e2e/sync.spec.ts 다.
// 숨 차시(3·4차시)는 큰 자리가 계이름이 아니라 숨 상태("내쉬기"·"쉼")이고 음 정보 자리가 "4박 중 N박째"다(설계서 5.7, N5-2):
// 큰 계이름과 음 정보만 그 말로 바꿔 보고, 커서·눌린 건반·박 표시가 같은 순간을 가리키는지는 그대로 본다.
import { describe, expect, test } from 'vitest';
import { content } from '../../src/content';
import { createEngine, type Engine, type PlaybackFrame, type RunRequest, type TransportState } from '../../src/engine';
import { PPQ, fingerFor, positionAt } from '../../src/music/domain';
import { bigNameOf, lessonViewOf, noteInfo, type LessonView } from '../../src/screens/lesson/lessonView';
import { shownOf, type Shown } from '../../src/screens/lesson/playbackShown';
import { IDLE_PLAYBACK, playbackViewOf, type PlaybackView } from '../../src/state/playbackView';
import { moved, tieAcrossBar } from '../support/pieces';

/** 120 BPM: 한 박 500ms. 시계는 시험이 직접 흘린다 */
const BPM = 120;
const BEAT_MS = 60_000 / BPM;
/** 0.04박(20ms)마다 본다 */
const STEP_MS = 20;
/** 시작에서 예비박 첫 박까지의 준비(엔진이 앞서 잡는 시간, 40ms) */
const LEAD_MS = 40;
const SILENT = { guide: false, countIn: false, beat: false };

let ms = 0;

type Sample = { ms: number; state: TransportState; frame: PlaybackFrame; playback: PlaybackView; shown: Shown };

/** 엔진 하나를 무음 시계로 돌리며 매 시점의 화면 값을 모은다 */
class Run {
  readonly engine: Engine;
  readonly samples: Sample[] = [];
  private previous = IDLE_PLAYBACK;

  constructor(readonly view: LessonView) {
    ms = 0;
    this.engine = createEngine({ perfNow: () => ms, win: null, doc: null });
  }

  request(patch: Partial<RunRequest> = {}): RunRequest {
    return { piece: this.view.piece, bpm: BPM, countIn: true, repeat: false, sound: SILENT, ...patch };
  }

  start(from?: 'range-start' | 'restart-point'): void {
    expect(this.engine.start(this.request(), from)).toEqual({ ok: true });
    this.sample();
  }

  pause(): void {
    this.engine.pause();
    this.sample();
  }

  /** 시계를 until(ms)까지 STEP 씩 흘리며 매번 본다 */
  runTo(until: number): void {
    while (ms < until) {
      ms = Math.min(until, ms + STEP_MS);
      this.engine.frame();
      this.sample();
    }
  }

  /** 예비박과 곡의 끝까지(+ 끝난 뒤 조금) */
  runToEnd(): void {
    this.runTo(ms + LEAD_MS + this.view.piece.meter * BEAT_MS + (this.view.piece.totalTicks / PPQ) * BEAT_MS + 300);
  }

  last(): Sample {
    return this.samples[this.samples.length - 1];
  }

  private sample(): void {
    const frame = this.engine.getSnapshot();
    const state = this.engine.getTransport().state;
    this.previous = playbackViewOf(state, frame, this.previous);
    this.samples.push({ ms, state, frame, playback: this.previous, shown: shownOf({ view: this.view, playback: this.previous, manual: null, bpm: BPM }) });
  }

  dispose(): void {
    this.engine.dispose();
  }
}

/** 한 시점의 화면 값이 서로 맞는지 */
function expectConsistent(view: LessonView, sample: Sample): void {
  const { frame, shown, state } = sample;
  const { piece } = view;
  const where = `${piece.id} · ${sample.ms}ms · ${state}`;

  if (state === 'READY') {
    expect(shown.kind, where).toBe('idle');
    return;
  }
  if (state === 'COUNT_IN') {
    expect(shown.kind, where).toBe('count');
    expect(shown.pressedMidi, where).toBeNull();
    expect(Number(shown.big), where).toBe(piece.meter - (frame.countInBeat ?? 0) + 1);
    return;
  }

  const event = piece.events[frame.eventIndex];
  expect(event, `${where} · 사건`).toBeDefined();
  // 박 표시와 커서의 박은 엔진 프레임의 같은 순간에서 온다
  expect(shown.dot, where).toBe(frame.beat - 1);
  expect(shown.beatText, where).toBe(`${frame.bar}마디 · ${frame.beat}박째`);
  if (view.scoreKind === 'piece') {
    expect(shown.cursor.index, where).toBe(frame.eventIndex);
    expect(shown.cursor.beat, where).toBe(Math.floor(frame.tick / PPQ));
  }

  // 숨 차시: 큰 자리는 숨 상태, 음 정보 자리는 마디 안의 박(예비박과 쉼에서도 같은 형식)
  const breath = view.lesson.kind === 'breath';
  if (breath) expect(shown.info, where).toBe(`${piece.meter}박 중 ${frame.beat}박째`);

  if (event.kind === 'rest') {
    expect(shown.kind, where).toBe('rest');
    expect(shown.big, where).toBe('쉼');
    expect(shown.pressedMidi, `${where} · 쉼에서는 눌림 없음`).toBeNull();
    expect(shown.nowMidi, where).toBeNull();
    if (view.scoreKind === 'map') expect(shown.cursor.index, `${where} · 음 지도는 쉬는 박에 꺼진다`).toBeNull();
    return;
  }

  const midi = event.midi ?? -1;
  expect(shown.kind, where).toBe('note');
  expect(shown.big, where).toBe(breath ? '내쉬기' : bigNameOf(midi));
  expect(shown.nowMidi, where).toBe(midi);
  // 일시정지 중에는 소리 나는 음이 없어서 눌림도 없다
  expect(shown.pressedMidi, where).toBe(state === 'PLAYING' ? midi : null);
  if (view.scoreKind === 'map') expect(shown.cursor.index, where).toBe(view.lesson.notes.indexOf(midi));
  // 누르는 손가락: 눌린 음에 이 손자리에서 손가락이 있다면 곡 자료의 손 번호와 같다(없으면 둘 다 없다)
  expect(fingerFor(midi, shown.position), `${where} · 손가락`).toBe(event.finger ?? null);
  if (!breath) expect(shown.info, where).toBe(noteInfo(midi, positionAt(piece, frame.tick), view.lesson.display.hand));
}

/** 모든 차시의 모든 연습: 음 익히기 차시는 고른 음마다, 나머지는 연습마다 */
function allViews(): Array<{ name: string; view: LessonView }> {
  const views: Array<{ name: string; view: LessonView }> = [];
  for (const lesson of content.lessons) {
    if (lesson.practice.length === 0) {
      lesson.notes.forEach((midi, noteIndex) => {
        views.push({ name: `${lesson.id} 음 ${midi}`, view: lessonViewOf(lesson.id, { noteIndex }, null, true) });
      });
      continue;
    }
    for (const item of lesson.practice) {
      const choice = lesson.kind === 'pairs' ? { pairId: item.pieceId } : { pieceId: item.pieceId };
      views.push({ name: `${lesson.id} ${item.pieceId}`, view: lessonViewOf(lesson.id, choice, null, true) });
    }
  }
  return views;
}

const VIEWS = allViews();

describe('시험의 전제', () => {
  test('모든 차시를 돈다(12차시, 음 익히기 차시는 음마다, 나머지는 연습마다)', () => {
    expect(new Set(VIEWS.map((v) => v.view.lesson.id)).size).toBe(content.lessons.length);
    expect(VIEWS.length).toBeGreaterThan(30);
    expect(VIEWS.some((v) => v.view.scoreKind === 'map')).toBe(true);
    expect(VIEWS.some((v) => v.view.scoreKind === 'piece')).toBe(true);
  });
});

describe.each(VIEWS)('재생 중 매 순간: $name', ({ view }) => {
  test('커서 = 눌린 건반 = 손가락 = 큰 계이름, 쉼에서는 눌림 0, 예비박은 거꾸로 센 숫자', () => {
    const run = new Run(view);
    run.start();
    run.runToEnd();
    const transport = run.engine.getTransport();
    run.dispose();

    for (const sample of run.samples) expectConsistent(view, sample);

    // 상태는 예비박 → 재생 → 끝, 한 번씩
    const states = run.samples.map((s) => s.state).filter((state, i, all) => state !== all[i - 1]);
    expect(states).toEqual(['COUNT_IN', 'PLAYING', 'READY']);
    expect(transport).toMatchObject({ state: 'READY', ended: true });

    // 예비박 숫자는 meter, …, 1 의 차례로 한 번씩
    const digits = run.samples.filter((s) => s.state === 'COUNT_IN').map((s) => s.shown.big).filter((d, i, all) => d !== all[i - 1]);
    expect(digits).toEqual(Array.from({ length: view.piece.meter }, (_, i) => String(view.piece.meter - i)));

    // 곡의 모든 사건이 한 번 이상 보였다(건너뛴 사건이 없다)
    const seen = new Set(run.samples.filter((s) => s.state === 'PLAYING').map((s) => s.frame.eventIndex));
    expect([...seen].sort((a, b) => a - b)).toEqual(view.piece.events.map((_, i) => i));

    // 쉼이 있는 곡은 쉼의 순간도 실제로 시험했다
    const hasRest = view.piece.events.some((e) => e.kind === 'rest');
    expect(run.samples.some((s) => s.shown.kind === 'rest'), '쉼 표본').toBe(hasRest);
  });
});

describe('일시정지 → 다시 시작', () => {
  test('음 위에서 멈추면: 멈춘 자리에 커서가 있고 눌림은 없으며, 다시 시작하면 그 마디 처음에서 예비박 한 마디 뒤 시작', () => {
    const view = lessonViewOf('L10', undefined, null, true); // 작은 계단 두 마디
    const run = new Run(view);
    run.start();
    run.runTo(LEAD_MS + 4 * BEAT_MS + 5.4 * BEAT_MS); // 2마디 2박째 한가운데(5.4박)
    expect(run.last()).toMatchObject({ state: 'PLAYING' });
    expect(run.last().frame.eventIndex).toBe(5);
    run.pause();

    const paused = run.last();
    expect(paused.state).toBe('PAUSED');
    expectConsistent(view, paused);
    expect(paused.shown).toMatchObject({ kind: 'note', pressedMidi: null, cursor: { index: 5, beat: 5 }, beatText: '2마디 · 2박째' });
    expect(run.engine.getTransport()).toMatchObject({ restartTick: 4 * PPQ, restartReason: null });

    // 멈춰 있는 동안 시간이 흘러도 화면 값은 그대로다
    run.runTo(ms + 1000);
    expect(run.last().playback).toBe(paused.playback);

    const from = run.samples.length;
    run.start('restart-point');
    run.runTo(ms + LEAD_MS + 4 * BEAT_MS + 2 * BEAT_MS);
    const after = run.samples.slice(from);
    const countIn = after.filter((s) => s.state === 'COUNT_IN');
    // 예비박은 다시 한 마디, 그 동안 커서는 시작할 마디의 첫 사건(2마디 1박째의 음)
    expect(countIn.map((s) => s.shown.big).filter((d, i, all) => d !== all[i - 1])).toEqual(['4', '3', '2', '1']);
    expect(countIn.every((s) => s.shown.cursor.index === 4 && s.shown.cursor.beat === 4)).toBe(true);
    const playing = after.filter((s) => s.state === 'PLAYING');
    expect(playing[0].frame.eventIndex).toBe(4);
    expect(playing[0].shown).toMatchObject({ kind: 'note', big: bigNameOf(view.piece.events[4].midi ?? -1), beatText: '2마디 · 1박째' });
    for (const sample of after) expectConsistent(view, sample);
    run.dispose();
  });

  test('붙임줄 한가운데서 멈추면: 붙임줄을 시작한 마디로 되돌아가고, 알릴 이유(tie)가 transport 에 남는다', () => {
    const base = lessonViewOf('L11', undefined, null, true);
    const view: LessonView = { ...base, piece: tieAcrossBar(), scoreKind: 'piece' };
    const run = new Run(view);
    run.start();
    run.runTo(LEAD_MS + 4 * BEAT_MS + 4.5 * BEAT_MS); // 2마디 1박째: 붙임줄의 뒤 음(사건 2)
    expect(run.last().frame.eventIndex).toBe(2);
    run.pause();
    expect(run.engine.getTransport()).toMatchObject({ state: 'PAUSED', restartTick: 0, restartReason: 'tie' });
    expectConsistent(view, run.last());

    const from = run.samples.length;
    run.start('restart-point');
    run.runTo(ms + LEAD_MS + 4 * BEAT_MS + 1.2 * BEAT_MS);
    const after = run.samples.slice(from);
    // 되돌아간 마디의 처음(1마디 1박째, 사건 0)에서 예비박 뒤 시작한다
    expect(after.filter((s) => s.state === 'COUNT_IN').every((s) => s.shown.cursor.index === 0)).toBe(true);
    const first = after.find((s) => s.state === 'PLAYING');
    expect(first?.frame.eventIndex).toBe(0);
    expect(first?.shown).toMatchObject({ kind: 'note', big: bigNameOf(62), beatText: '1마디 · 1박째' });
    for (const sample of after) expectConsistent(view, sample);
    run.dispose();
  });

  test('예비박 중에 멈추면 멈춘 자리는 시작할 사건이고, 다시 시작해도 예비박 숫자는 4부터', () => {
    const view = lessonViewOf('L10', undefined, null, true);
    const run = new Run(view);
    run.start();
    run.runTo(LEAD_MS + 2.5 * BEAT_MS); // 예비박 3박째
    expect(run.last().shown).toMatchObject({ kind: 'count', big: '2' });
    run.pause();
    expect(run.last().state).toBe('PAUSED');
    expectConsistent(view, run.last());
    run.start('restart-point');
    expect(run.engine.getTransport().state).toBe('COUNT_IN');
    run.runTo(ms + 100);
    expect(run.last().shown).toMatchObject({ kind: 'count', big: '4' });
    run.dispose();
  });
});

describe('손자리 이동이 있는 곡', () => {
  test('이동이 끝나기 전에는 도 자리 손, 끝난 뒤의 음은 파 자리의 손 번호(곡 자료와 같다)', () => {
    const base = lessonViewOf('L09', undefined, null, true);
    const view: LessonView = { ...base, piece: moved(), scoreKind: 'piece' };
    const run = new Run(view);
    run.start();
    run.runToEnd();
    run.dispose();
    for (const sample of run.samples) expectConsistent(view, sample);
    const cueWindow = run.samples.filter((s) => s.state === 'PLAYING' && s.frame.tick >= 3500 && s.frame.tick < 4200);
    expect(cueWindow.length).toBeGreaterThan(0);
    expect(cueWindow.every((s) => s.shown.position === 'c-position' && s.shown.kind === 'rest')).toBe(true);
    const last = run.samples.filter((s) => s.shown.kind === 'note').pop();
    expect(last?.shown).toMatchObject({ position: 'f-position', pressedMidi: 65, info: 'F4 · 손 1' });
  });
});
