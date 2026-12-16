// 화면 프레임 (설계서 6.8). 시계에서 읽은 tick 하나로 오선 커서·건반 눌림·손·지금 패널·숨 판이 보는 값을 모두 만듭니다.
// 순수 함수입니다(소리 장치·시계 없이 시험할 수 있음).
import { PPQ, positionAt, type Piece, type Position } from '../music/domain';

/** 화면이 구독하는 프레임 하나 (설계서 6.8). bar·beat 는 1부터 센다. */
export type PlaybackFrame = {
  tick: number;
  bar: number;
  beat: number;
  /** piece.events 안의 지금 사건 (없으면 -1) */
  eventIndex: number;
  soundingMidi: number[];
  position: Position;
  /** 손자리 이동 중이면 단계(0 떼기 · 1 들기 · 2 이동 · 3 준비)와 그 단계 안의 진행(0~1) */
  cue: { step: 0 | 1 | 2 | 3; progress: number } | null;
  breath: 'ready' | 'exhale' | 'rest';
  /** 예비박 중이면 지금 몇 박째(1부터), 아니면 null */
  countInBeat: number | null;
};

export const IDLE_FRAME: PlaybackFrame = {
  tick: 0, bar: 1, beat: 1, eventIndex: -1, soundingMidi: [], position: 'c-position', cue: null, breath: 'ready', countInBeat: null,
};

/** 재생 중 손자리 이동의 단계 비율(설계서 4.7): 떼기 10% · 들기 20% · 이동 50% · 준비 20% (누적) */
const CUE_END = [0.1, 0.3, 0.8, 1] as const;

export function cueAt(piece: Piece, tick: number): PlaybackFrame['cue'] {
  const cue = piece.cues?.find(c => c.startTick <= tick && tick < c.startTick + c.durationTick);
  if (!cue) return null;
  const p = (tick - cue.startTick) / cue.durationTick;
  const step = CUE_END.findIndex(end => p < end);
  const index = (step < 0 ? 3 : step) as 0 | 1 | 2 | 3;
  const begin = index === 0 ? 0 : CUE_END[index - 1];
  return { step: index, progress: Math.max(0, Math.min(1, (p - begin) / (CUE_END[index] - begin))) };
}

/** 이 tick 의 프레임. live 가 false 면(멈춤·일시정지·예비박 전) 소리 나는 음도 숨 상태도 '준비'로 둔다. */
export function frameAt(piece: Piece, tick: number, opts: { countInBeat: number | null; live: boolean }): PlaybackFrame {
  const eventIndex = piece.events.findIndex(e => e.startTick <= tick && tick < e.startTick + e.durationTick);
  const event = eventIndex >= 0 ? piece.events[eventIndex] : null;
  const midi = event?.kind === 'note' ? event.midi : undefined;
  const sounding = opts.live && opts.countInBeat == null;
  return {
    tick,
    bar: Math.floor(tick / (piece.meter * PPQ)) + 1,
    beat: (Math.floor(tick / PPQ) % piece.meter) + 1,
    eventIndex,
    soundingMidi: sounding && midi != null ? [midi] : [],
    position: positionAt(piece, tick),
    cue: cueAt(piece, tick),
    breath: !sounding ? 'ready' : event?.kind === 'note' ? 'exhale' : 'rest',
    countInBeat: opts.countInBeat,
  };
}

/** 같은 프레임이면 구독자에게 알리지 않는다(예비박 중에는 박이 바뀔 때만 알림). */
export function sameFrame(a: PlaybackFrame, b: PlaybackFrame): boolean {
  return a.tick === b.tick && a.bar === b.bar && a.beat === b.beat && a.eventIndex === b.eventIndex
    && a.position === b.position && a.breath === b.breath && a.countInBeat === b.countInBeat
    && a.soundingMidi.length === b.soundingMidi.length && a.soundingMidi.every((m, i) => m === b.soundingMidi[i])
    && a.cue?.step === b.cue?.step && a.cue?.progress === b.cue?.progress;
}
