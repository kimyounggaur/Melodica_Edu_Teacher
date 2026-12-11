// 예약기 (설계서 N2-2, 원 설계서 22.5~22.6). 25ms마다 0.1초 앞까지 소리를 예약합니다.
// rAF 는 화면만 바꾸고 소리를 시작하지 않습니다. 예약 시각 = anchorTime + (eventTick − anchorTick) / PPQ × 60 / bpm.
// 이 파일의 계산은 모두 순수 함수입니다(소리 장치 없이 시험할 수 있음).
import { PPQ, safeRestartTick, validatePiece, type NoteEvent, type Piece } from '../music/domain';
import type { MusicClock } from './clocks';
import { beatClicks, countInClicks, type ClickItem } from './metronome';
import type { Restart } from './transport';

export const INTERVAL_MS = 25;   // 예약기를 돌리는 간격
export const LOOKAHEAD = 0.1;    // 이만큼 앞까지 예약한다(초)
export const TOO_LATE = 0.15;    // 예약 시각이 이만큼 지났으면 몰아 내지 않고 일시정지한다(22.6-10)
export const NOTE_GAP = 0.94;    // 붙임줄이 아닌 음은 길이의 94%만 울린다(음 사이 분리, 1.x 값)

export type NoteItem = { kind: 'note'; at: number; duration: number; midi: number };
/** 모든 예약에는 세대 번호가 붙는다(22.6-9). 세대가 바뀌면 늦게 온 예약은 무시된다. */
export type ScheduleItem = (NoteItem | ClickItem) & { generation: number };

/** 내야 할 소리 (soundPlan() 결과 중 재생에 쓰는 셋). keys(손으로 누름)는 엔진의 audition 이 따로 맡는다. */
export type SoundParts = { guide: boolean; countIn: boolean; beat: boolean };

export type RunRequest = {
  piece: Piece;
  bpm: number;
  fromTick?: number;
  toTick?: number;
  /** 시작할 때 예비박 한 마디를 둘 것인가 (소리와 별개: 손연습도 숫자만 보이는 예비박이 있다) */
  countIn: boolean;
  repeat: boolean;
  sound: SoundParts;
  /** 함께 연주에서만 넘긴다. 이 범위 밖의 음이 구간에 있으면 시작하지 않는다(6.5). */
  instrumentRange?: { low: number; high: number } | null;
};

export type Refusal = {
  ok: false;
  reason: 'piece' | 'bpm' | 'range' | 'tie-boundary' | 'instrument-range';
  detail?: string;
};

/** 붙임줄 묶음별 음 목록 */
function tieGroups(piece: Piece): Map<string, NoteEvent[]> {
  const groups = new Map<string, NoteEvent[]>();
  for (const e of piece.events) if (e.tieGroupId) groups.set(e.tieGroupId, [...(groups.get(e.tieGroupId) ?? []), e]);
  return groups;
}

/** 붙임줄 묶음별 시작·끝 tick */
function tieSpans(piece: Piece): { first: number; end: number }[] {
  return [...tieGroups(piece).values()].map(g => ({
    first: Math.min(...g.map(e => e.startTick)),
    end: Math.max(...g.map(e => e.startTick + e.durationTick)),
  }));
}

/** 시작 전 점검(1.x start() 의 검사를 예외 대신 결과로 돌려준다). 문구는 화면이 정한다. */
export function checkRun(request: RunRequest): { ok: true; from: number; to: number } | Refusal {
  const { piece, bpm } = request;
  const errors = validatePiece(piece);
  if (errors.length) return { ok: false, reason: 'piece', detail: errors[0] };
  if (!Number.isFinite(bpm) || bpm < 40 || bpm > 120) return { ok: false, reason: 'bpm' };
  const from = Math.max(0, request.fromTick ?? 0);
  const to = Math.min(piece.totalTicks, request.toTick ?? piece.totalTicks);
  if (!(from < to)) return { ok: false, reason: 'range' };
  // 구간은 붙임줄 한가운데에서 시작하거나 끝나면 안 된다.
  if (tieSpans(piece).some(s => (s.first < from && from < s.end) || (s.first < to && to < s.end)))
    return { ok: false, reason: 'tie-boundary' };
  const range = request.instrumentRange;
  if (range) {
    const outside = piece.events.find(e => e.kind === 'note' && e.midi != null && e.startTick >= from && e.startTick < to && (e.midi < range.low || e.midi > range.high));
    if (outside) return { ok: false, reason: 'instrument-range', detail: String(outside.midi) };
  }
  return { ok: true, from, to };
}

/**
 * 일시정지한 tick 의 다시 시작 지점(6.6). 규칙은 1.x 의 safeRestartTick(계약 테스트)을 그대로 쓰고,
 * 앞 마디로 옮겨졌을 때 이유(붙임줄/손자리 이동)만 더한다. 구간 처음보다 앞으로는 가지 않는다.
 */
export function restartPoint(piece: Piece, tick: number, fromTick = 0): Restart {
  const bar = piece.meter * PPQ;
  const clamped = Math.max(0, Math.min(tick, Math.max(0, piece.totalTicks - 1)));
  const plain = Math.floor(clamped / bar) * bar;
  const safe = safeRestartTick(piece, tick);
  const reason = safe >= plain ? null : tieSpans(piece).some(s => s.first < plain && plain < s.end) ? 'tie' : 'cue';
  return { tick: Math.max(safe, fromTick), reason };
}

export type ScheduleRequest = { piece: Piece; sound: SoundParts; to: number; withCountIn: boolean };

/** 이 한 바퀴의 예약 목록(시각순). 시계의 앵커(시작 tick·시각)에서 시작해 to 까지. */
export function buildSchedule(request: ScheduleRequest, clock: MusicClock, countInStart: number | null): ScheduleItem[] {
  const { piece, sound, to } = request;
  const items: (NoteItem | ClickItem)[] = [];
  if (sound.countIn && request.withCountIn && countInStart != null) items.push(...countInClicks(piece.meter, clock.bpm, countInStart));
  if (sound.beat) items.push(...beatClicks(piece.meter, clock.anchorTick, to, tick => clock.timeOf(tick)));
  if (sound.guide) {
    const groups = tieGroups(piece);
    for (const event of piece.events) {
      if (event.kind !== 'note' || event.midi == null) continue;
      let ticks = event.durationTick;
      let first = event;
      if (event.tieGroupId) {
        // 붙임줄 묶음은 한 음으로 합쳐 한 번만 시작한다(22.6-2). 묶음의 첫 음에서만 예약한다.
        const group = groups.get(event.tieGroupId) ?? [event];
        first = group.reduce((a, b) => (b.startTick < a.startTick ? b : a));
        if (first !== event) continue;
        ticks = group.reduce((sum, n) => sum + n.durationTick, 0);
      }
      if (first.startTick < clock.anchorTick || first.startTick >= to) continue;
      items.push({
        kind: 'note', at: clock.timeOf(first.startTick), midi: event.midi,
        duration: ((ticks / PPQ) * 60 / clock.bpm) * (event.tieGroupId ? 1 : NOTE_GAP),
      });
    }
  }
  items.sort((a, b) => a.at - b.at);
  return items.map(item => ({ ...item, generation: clock.generation }));
}

export type PumpResult = 'ok' | 'late' | 'stale';

export type SchedulerDeps = {
  now(): number;
  /** 지금의 재생 세대 번호 */
  generation(): number;
  emit(item: ScheduleItem, at: number): void;
};

/** 앞서 예약하는 일꾼. pump() 를 25ms마다 부른다(타이머는 엔진이 쥔다). */
export class Scheduler {
  private index = 0;
  constructor(private readonly items: ScheduleItem[], private readonly deps: SchedulerDeps) {}

  get remaining(): number { return this.items.length - this.index; }

  pump(): PumpResult {
    const now = this.deps.now();
    while (this.index < this.items.length && this.items[this.index].at <= now + LOOKAHEAD) {
      const item = this.items[this.index++];
      if (item.generation !== this.deps.generation()) return 'stale'; // 세대가 바뀌었다: 늦게 온 예약을 무시
      if (item.at < now - TOO_LATE) return 'late';                    // 크게 늦었다: 지난 음을 몰아 내지 않는다
      this.deps.emit(item, Math.max(now, item.at));
    }
    return 'ok';
  }
}
