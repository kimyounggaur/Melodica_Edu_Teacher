// 재생 창구 (설계서 6.8 · N2-2). 화면은 createEngine() 이 돌려주는 것만 부릅니다.
//  명령: start(request, from) · pause() · stop(reason) · configChanged()   (상태는 엔진만 바꿉니다: transport.ts 의 표)
//  관찰: subscribe · getSnapshot(그림 한 장 = 프레임) · subscribeTransport · getTransport (React useSyncExternalStore 용)
//  손으로 누른 음: audition(midi, source) · release(source)
// 시계는 하나입니다. rAF 는 화면 프레임만 만들고 소리를 시작하지 않습니다(소리는 예약기가 0.1초 앞서 예약).
// 이 파일은 React 를 모릅니다.
import type { Piece } from '../music/domain';
import { closeAudio, currentAudio } from './audioContext';
import { openClock, type MusicClock } from './clocks';
import { IDLE_FRAME, frameAt, sameFrame, type PlaybackFrame } from './frame';
import {
  INTERVAL_MS, Scheduler, buildSchedule, checkRun, restartPoint,
  type Refusal, type RunRequest, type ScheduleItem, type SoundParts,
} from './scheduler';
import { Synth } from './synth';
import {
  INITIAL_TRANSPORT, isRunning, transition,
  type Restart, type TransportAction, type TransportInput, type TransportSnapshot,
} from './transport';

export type StartResult = { ok: true } | Refusal | { ok: false; reason: 'running'; detail?: undefined };

type Listenable = { addEventListener(type: string, listener: () => void): void; removeEventListener(type: string, listener: () => void): void };
export type EngineDeps = {
  /** 밀리초 시계(시험에서 바꿔 끼운다). 기본 performance.now */
  perfNow?: () => number;
  /** 창·문서(blur·visibilitychange). 기본은 지금 환경의 window·document, 없으면(Node) 연결하지 않는다. */
  win?: Listenable | null;
  doc?: (Listenable & { readonly hidden: boolean }) | null;
};

export type Engine = {
  /** 재생을 시작한다. from='restart-point' 는 일시정지한 뒤 저장한 마디 처음에서 예비박 한 마디 뒤에 다시 시작한다. */
  start(request: RunRequest, from?: 'range-start' | 'restart-point'): StartResult;
  pause(): void;
  /** 모든 음·예약·손으로 누른 음을 끄고 구간 처음으로. reason 은 기록용(상태에는 남기지 않는다). */
  stop(reason?: string): void;
  /** 빠르기·반복 등을 바꿨다: 재생 중이면 일시정지하고 다음 시작부터 적용한다. */
  configChanged(): void;
  audition(midi: number, source: string): void;
  release(source: string): void;
  setVolume(volume: number, beatVolume: number): void;
  setLatency(ms: number): void;
  /** 지금 재생이 쓰는 시계. 소리를 요청했는데 'silent' 이면 소리 장치를 못 쓴 것이다. 재생 중이 아니면 null. */
  clockKind(): 'audio' | 'silent' | null;
  getTransport(): TransportSnapshot;
  getSnapshot(): PlaybackFrame;
  subscribe(listener: () => void): () => void;
  subscribeTransport(listener: () => void): () => void;
  /** 예약기를 한 번 돌린다. 25ms 타이머가 부르고, 시험도 직접 부른다. */
  pump(): void;
  /** 화면 프레임을 한 번 만든다. rAF 가 부르고, 시험도 직접 부른다. */
  frame(): void;
  dispose(): void;
};

type Base = { piece: Piece; from: number; to: number; bpm: number; repeat: boolean; sound: SoundParts };
type Run = Base & { clock: MusicClock; countInStart: number | null; scheduler: Scheduler | null; timer: ReturnType<typeof setInterval> | null };

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

export function createEngine(deps: EngineDeps = {}): Engine {
  const perfNow = deps.perfNow ?? (() => performance.now());
  const win = deps.win === undefined ? (typeof window !== 'undefined' ? window : null) : deps.win;
  const doc = deps.doc === undefined ? (typeof document !== 'undefined' ? document : null) : deps.doc;

  let transport: TransportSnapshot = INITIAL_TRANSPORT;
  let frame: PlaybackFrame = IDLE_FRAME;
  let run: Run | null = null;
  let view: { piece: Piece; from: number } | null = null; // 멈췄을 때 커서를 둘 곳
  let synth: Synth | null = null;
  let volume = 0.25;
  let beatVolume = 0.5;
  let latencyMs = 0;
  let rafId = 0;
  let transportDirty = false;
  let frameDirty = false;
  const listeners = new Set<() => void>();
  const transportListeners = new Set<() => void>();

  /** 소리 장치가 깨어 있을 때만 합성기를 돌려준다. 장치가 바뀌면(닫힌 뒤 새로 열림) 새로 만든다. */
  function getSynth(): Synth | null {
    const context = currentAudio();
    if (!context || context.state !== 'running') return null;
    if (!synth || synth.context !== context) synth = new Synth(context, volume, beatVolume);
    return synth;
  }

  function flush(): void {
    if (transportDirty) {
      transportDirty = false;
      frameDirty = true;
      for (const listener of [...transportListeners]) listener();
    }
    if (frameDirty) {
      frameDirty = false;
      for (const listener of [...listeners]) listener();
    }
  }

  function setFrame(next: PlaybackFrame): void {
    if (sameFrame(frame, next)) return;
    frame = next;
    frameDirty = true;
  }

  function cancelFrame(): void {
    if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function scheduleFrame(): void {
    if (rafId || typeof requestAnimationFrame !== 'function') return;
    rafId = requestAnimationFrame(() => { rafId = 0; tickFrame(); });
  }

  /** 6.2 표의 '꼭 할 일' 중 지금 실행하는 것. checkRange(start 가 먼저 점검)·rewind(부른 쪽이 이어서)·notify(상태로 전달)는 여기서 할 일이 없다. */
  function perform(actions: TransportAction[]): void {
    for (const action of actions) {
      if (action === 'cancelSchedules') cancelSchedules();
      else if (action === 'voicesOff') synth?.stopPlayback();
      else if (action === 'releaseAll') synth?.stopAll();
      else if (action === 'cleanManual') synth?.releaseHeld();
    }
  }

  function cancelSchedules(): void {
    if (run?.timer) clearInterval(run.timer);
    if (run) { run.timer = null; run.scheduler = null; }
    cancelFrame();
  }

  function commit(input: TransportInput): boolean {
    const result = transition(transport, input);
    if (!result) return false;
    transport = result.snapshot;
    transportDirty = true;
    perform(result.actions);
    return true;
  }

  /** 지금 화면에 보이는 tick. 예비박 동안은 시작 지점에 서 있는다. */
  function currentTick(r: Run): number {
    if (transport.state === 'COUNT_IN') return r.clock.anchorTick;
    return clamp(r.clock.tickAt(r.clock.displayNow()), r.clock.anchorTick, r.to);
  }

  function emit(item: ScheduleItem, at: number): void {
    const s = getSynth();
    if (!s) return;
    if (item.kind === 'note') s.note(item, at);
    else s.click(item, at);
  }

  function pump(): void {
    const r = run;
    if (!r?.scheduler || !isRunning(transport.state)) return;
    if (!getSynth()) { pauseWith(restart => ({ type: 'interrupted', reason: 'error', restart })); return; } // 소리 장치가 멈췄다
    if (r.scheduler.pump() === 'late') pauseWith(restart => ({ type: 'interrupted', reason: 'late', restart })); // 크게 늦음: 몰아 내지 않는다
  }

  /** 한 바퀴를 연다: 시계 하나, (소리가 있으면) 예약기와 25ms 타이머. */
  function beginPass(base: Base, startTick: number, withCountIn: boolean): void {
    const context = currentAudio();
    const wantsSound = base.sound.guide || base.sound.countIn || base.sound.beat;
    const audio = wantsSound && context !== null && context.state === 'running';
    const { clock, countInStart } = openClock(audio ? 'audio' : 'silent', { context, perfNow, latencyMs: () => latencyMs }, {
      fromTick: startTick, bpm: base.bpm, generation: transport.generation, countInBeats: withCountIn ? base.piece.meter : 0,
    });
    const next: Run = { ...base, clock, countInStart, scheduler: null, timer: null };
    if (audio) {
      const items = buildSchedule({ piece: base.piece, sound: base.sound, to: base.to, withCountIn }, clock, countInStart);
      next.scheduler = new Scheduler(items, { now: () => clock.now(), generation: () => transport.generation, emit });
    }
    run = next;
    if (next.scheduler) { pump(); if (run === next && next.scheduler) next.timer = setInterval(pump, INTERVAL_MS); }
    scheduleFrame();
  }

  function pauseWith(make: (restart: Restart) => TransportInput): void {
    const r = run;
    if (!r || !isRunning(transport.state)) return;
    const tick = currentTick(r);
    if (!commit(make(restartPoint(r.piece, tick, r.from)))) return;
    run = null;
    setFrame(frameAt(r.piece, tick, { countInBeat: null, live: false }));
    flush();
  }

  function endOfRange(r: Run): void {
    if (!commit({ type: 'rangeEnd', repeat: r.repeat })) return;
    if (r.repeat) {
      beginPass(r, r.from, true); // 같은 재생의 다음 바퀴: 예비박 한 마디 뒤 구간 처음부터
      setFrame(frameAt(r.piece, r.from, { countInBeat: 1, live: false }));
    } else {
      run = null;
      setFrame(frameAt(r.piece, r.from, { countInBeat: null, live: false }));
    }
    flush();
  }

  function tickFrame(): void {
    const r = run;
    if (!r || !isRunning(transport.state)) return;
    const display = r.clock.displayNow();
    if (transport.state === 'COUNT_IN' && display >= r.clock.anchorTime) commit({ type: 'countInEnd' });
    if (display >= r.clock.timeOf(r.to)) { endOfRange(r); return; }
    const counting = transport.state === 'COUNT_IN';
    const first = r.countInStart ?? r.clock.anchorTime;
    const countInBeat = counting ? clamp(Math.floor((display - first) / (60 / r.bpm)) + 1, 1, r.piece.meter) : null;
    const tick = counting ? r.clock.anchorTick : clamp(r.clock.tickAt(display), r.clock.anchorTick, r.to);
    setFrame(frameAt(r.piece, tick, { countInBeat, live: true }));
    flush();
    scheduleFrame();
  }

  /** 창 전환·탭 숨김: 손으로 누르던 음을 모두 놓고, 재생 중이면 일시정지(저절로 다시 시작하지 않는다). */
  function leave(reason: 'hidden' | 'blur'): void {
    synth?.releaseHeld();
    pauseWith(restart => ({ type: 'interrupted', reason, restart }));
  }
  const onBlur = () => leave('blur');
  const onVisibility = () => { if (doc?.hidden) leave('hidden'); };
  win?.addEventListener('blur', onBlur);
  doc?.addEventListener('visibilitychange', onVisibility);

  return {
    start(request, from = 'range-start') {
      if (isRunning(transport.state)) return { ok: false, reason: 'running' };
      const checked = checkRun(request);
      if (!checked.ok) return checked;
      const resume = transport.state === 'PAUSED' && from === 'restart-point' && transport.restartTick != null;
      const startTick = resume ? clamp(transport.restartTick ?? checked.from, checked.from, checked.to - 1) : checked.from;
      const withCountIn = resume || request.countIn; // 다시 시작할 때 예비박은 언제나 한 마디
      commit({ type: 'start', from, countIn: request.countIn });
      view = { piece: request.piece, from: checked.from };
      beginPass(
        { piece: request.piece, from: checked.from, to: checked.to, bpm: request.bpm, repeat: request.repeat, sound: request.sound },
        startTick, withCountIn,
      );
      setFrame(frameAt(request.piece, startTick, { countInBeat: withCountIn ? 1 : null, live: true }));
      flush();
      return { ok: true };
    },
    pause() { pauseWith(restart => ({ type: 'pause', restart })); },
    configChanged() { pauseWith(restart => ({ type: 'configChanged', restart })); },
    stop(reason) {
      commit({ type: 'stop', reason });
      run = null;
      setFrame(view ? frameAt(view.piece, view.from, { countInBeat: null, live: false }) : IDLE_FRAME);
      flush();
    },
    audition(midi, source) { getSynth()?.hold(midi, source); },
    release(source) { synth?.releaseHeld(source); },
    setVolume(nextVolume, nextBeatVolume) {
      volume = clamp(nextVolume, 0, 1);
      beatVolume = clamp(nextBeatVolume, 0, 1);
      synth?.setVolume(volume, beatVolume);
    },
    setLatency(ms) { latencyMs = Math.max(0, ms); },
    clockKind: () => run?.clock.kind ?? null,
    getTransport: () => transport,
    getSnapshot: () => frame,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    subscribeTransport(listener) { transportListeners.add(listener); return () => { transportListeners.delete(listener); }; },
    pump,
    frame: tickFrame,
    dispose() {
      commit({ type: 'stop' });
      run = null;
      win?.removeEventListener('blur', onBlur);
      doc?.removeEventListener('visibilitychange', onVisibility);
      listeners.clear();
      transportListeners.clear();
      synth = null;
      closeAudio();
    },
  };
}
