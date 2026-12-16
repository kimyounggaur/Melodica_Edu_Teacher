// 시계 (설계서 N2-2, 원 설계서 22.5 · 18.7). 한 번의 재생에는 시계가 하나입니다.
//  AudioClock  = AudioContext.currentTime 기준 (소리가 있는 재생)
//  SilentClock = performance.now() 기준 (손연습·소리 끔·소리 장치를 못 깨웠을 때, 화면만 진행)
// 둘은 같은 tick 인터페이스를 가집니다. 시간은 모두 초입니다.
import { PPQ } from '../music/domain';

/** 시작 신호를 주고 첫 소리까지의 여유(1.x 값). 예약이 시작 시각을 지나치지 않게 한다. */
export const START_LEAD = 0.04;

export interface MusicClock {
  readonly kind: 'audio' | 'silent';
  /** anchorTick 이 울리는(보이는) 시각. 예비박이 있으면 예비박이 끝나는 시각. */
  readonly anchorTime: number;
  readonly anchorTick: number;
  readonly bpm: number;
  readonly generation: number;
  /** 이 시계의 지금. 소리 예약은 이 시간으로 한다. */
  now(): number;
  /** 화면에 보이는 지금: 소리가 실제로 나오는 시각(출력 지연)과 설정한 늦추기를 뺀 값. */
  displayNow(): number;
  /** tick 이 울리는 시각 = anchorTime + (tick − anchorTick) / PPQ × 60 / bpm */
  timeOf(tick: number): number;
  /** 시각이 가리키는 tick (구간 밖도 그대로. 자르는 일은 부른 쪽이 한다) */
  tickAt(time: number): number;
}

export type ClockInit = { anchorTime: number; anchorTick: number; bpm: number; generation: number };

abstract class ClockBase {
  readonly anchorTime: number;
  readonly anchorTick: number;
  readonly bpm: number;
  readonly generation: number;
  constructor(init: ClockInit) {
    this.anchorTime = init.anchorTime; this.anchorTick = init.anchorTick;
    this.bpm = init.bpm; this.generation = init.generation;
  }
  timeOf(tick: number): number { return this.anchorTime + ((tick - this.anchorTick) / PPQ) * 60 / this.bpm; }
  tickAt(time: number): number { return this.anchorTick + ((time - this.anchorTime) * PPQ * this.bpm) / 60; }
}

export class AudioClock extends ClockBase implements MusicClock {
  readonly kind = 'audio' as const;
  constructor(
    private readonly context: AudioContext, init: ClockInit,
    private readonly latencyMs: () => number, private readonly perfNow: () => number,
  ) { super(init); }

  now(): number { return this.context.currentTime; }

  displayNow(): number {
    const now = this.context.currentTime;
    const delay = Math.max(0, this.latencyMs()) / 1000;
    // 브라우저가 알려 주는 출력 시각(스피커로 지금 나가는 소리의 시각)이 있으면 그것을 쓴다(22.5). 없으면 currentTime.
    if (typeof this.context.getOutputTimestamp === 'function') {
      const { contextTime, performanceTime } = this.context.getOutputTimestamp();
      if (typeof contextTime === 'number' && typeof performanceTime === 'number' && contextTime > 0 && performanceTime > 0)
        return Math.min(now, Math.max(0, contextTime + (this.perfNow() - performanceTime) / 1000)) - delay;
    }
    return now - delay;
  }
}

export class SilentClock extends ClockBase implements MusicClock {
  readonly kind = 'silent' as const;
  constructor(init: ClockInit, private readonly perfNow: () => number) { super(init); }
  now(): number { return this.perfNow() / 1000; }
  displayNow(): number { return this.now(); } // 소리가 없으니 출력 지연도 없다
}

export type ClockEnv = { context: AudioContext | null; perfNow: () => number; latencyMs: () => number };
export type ClockSpec = { fromTick: number; bpm: number; generation: number; countInBeats: number };

/**
 * 한 번의 재생(또는 반복 한 바퀴)의 시계를 연다. kind 가 'audio' 이면 context 가 있어야 한다.
 * 예비박은 시작 신호 뒤 START_LEAD 에 첫 박이 울리고, countInBeats 박 뒤에 fromTick 이 시작된다.
 */
export function openClock(kind: 'audio' | 'silent', env: ClockEnv, spec: ClockSpec): { clock: MusicClock; countInStart: number | null } {
  const base = kind === 'audio' && env.context ? env.context.currentTime : env.perfNow() / 1000;
  const first = base + START_LEAD;
  const init: ClockInit = {
    anchorTime: first + (spec.countInBeats * 60) / spec.bpm, anchorTick: spec.fromTick, bpm: spec.bpm, generation: spec.generation,
  };
  const clock = kind === 'audio' && env.context
    ? new AudioClock(env.context, init, env.latencyMs, env.perfNow)
    : new SilentClock(init, env.perfNow);
  return { clock, countInStart: spec.countInBeats > 0 ? first : null };
}
