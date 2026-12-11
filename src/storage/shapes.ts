// 저장값의 모양 검사 (설계서 7.4·7.5).
// 1.x 옮기기, 2.0 저장값 불러오기, 백업 가져오기가 같은 규칙을 쓰도록 한 곳에 둔다.
//  · 느슨하게(strict=false): 틀린 항목만 버리고 나머지는 살린다. 저장값을 열 때 쓴다.
//  · 엄격하게(strict=true): 모르는 항목이나 틀린 값이 하나라도 있으면 통째로 거절한다(null). 백업 가져오기에 쓴다.
import type { LessonId } from '../content/schema';
import type { Position } from '../music/domain';

export const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const isMidi = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 127;
export const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
export const inRange = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

const LESSON_ID = /^L(?:0[1-9]|1[0-2])$/;
export const isLessonId = (v: unknown): v is LessonId => typeof v === 'string' && LESSON_ID.test(v);
export const isPosition = (v: unknown): v is Position => v === 'c-position' || v === 'f-position';

// ── 관찰 기록: "L05:음 위치" → 네 단계 ──────────────────────────────────────────
export const OBSERVATION_VALUES = ['미확인', '혼자 가능', '힌트로 가능', '다시 연습'] as const;
export type Observation = (typeof OBSERVATION_VALUES)[number];
export type ObservationData = Record<string, Observation>;

/** 1.x 의 /^L\d{2}:/ 와 같은 모양에, 차시 번호(L01~L12)와 항목 이름 길이만 더 좁혔다 */
const OBSERVATION_KEY = /^L(?:0[1-9]|1[0-2]):[^\p{Cc}]{1,40}$/u;
export const isObservationKey = (k: unknown): k is string => typeof k === 'string' && OBSERVATION_KEY.test(k);
export const isObservation = (v: unknown): v is Observation =>
  typeof v === 'string' && (OBSERVATION_VALUES as readonly string[]).includes(v);

export function readObservations(value: unknown, strict: boolean): ObservationData | null {
  if (!isObj(value)) return null;
  const out: ObservationData = {};
  for (const [key, v] of Object.entries(value)) {
    if (isObservationKey(key) && isObservation(v)) out[key] = v;
    else if (strict) return null;
  }
  return out;
}

// ── 수업 위치: 마지막 차시 + 차시별 마지막 선택 ────────────────────────────────
/** 구간 칩: 전체 · 1마디 · 2마디 (이름은 1.x 의 loopRange 와 같다) */
export type RangeChoice = 'all' | 'first' | 'second';
/** 옥타브: 낮게 · 기본 · 높게 */
export type Octave = -1 | 0 | 1;
export type PerLesson = {
  /** 연습 고르기 (pieces 의 키) */
  pieceId?: string;
  /** 음 익히기에서 고른 음: lesson.notes 의 번호 */
  noteIndex?: number;
  /** 8차시 음 쌍 (pair-* 곡) */
  pairId?: string;
  /** 손자리. `controls` 에 'position' 이 있는 차시에서만 쓴다 */
  position?: Position;
  octave?: Octave;
  range?: RangeChoice;
};
export type SessionData = { lessonId: LessonId; perLesson: Partial<Record<LessonId, PerLesson>> };
export const FIRST_LESSON: LessonId = 'L01';

/** 연습·음 쌍 이름의 모양. 있는 이름인지는 화면이 차시 내용에서 찾아 보고, 없으면 기본 연습으로 돌아간다 */
const NAME_TEXT = /^[A-Za-z0-9_-]{1,40}$/;
const isName = (v: unknown): v is string => typeof v === 'string' && NAME_TEXT.test(v);

const PER_LESSON_RULES: { [K in keyof PerLesson]-?: (v: unknown) => boolean } = {
  pieceId: isName,
  noteIndex: (v) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 63,
  pairId: isName,
  position: isPosition,
  octave: (v) => v === -1 || v === 0 || v === 1,
  range: (v) => v === 'all' || v === 'first' || v === 'second',
};

function ruleOf(key: string): ((v: unknown) => boolean) | undefined {
  // 'constructor' 같은 이름이 Object.prototype 에서 딸려 오지 않게 자기 것만 본다
  return Object.hasOwn(PER_LESSON_RULES, key) ? PER_LESSON_RULES[key as keyof PerLesson] : undefined;
}

function readPerLesson(value: unknown, strict: boolean): PerLesson | null {
  if (!isObj(value)) return null;
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    if (ruleOf(key)?.(v)) out[key] = v;
    else if (strict) return null;
  }
  return out as PerLesson;
}

/** 차시 하나의 선택을 바꾼다. 값이 undefined 면 그 항목을 지우고, 모양이 틀린 값은 무시한다(기존 값 유지). */
export function mergePerLesson(base: PerLesson | undefined, patch: Partial<PerLesson>): PerLesson {
  const out: Record<string, unknown> = { ...base };
  for (const [key, v] of Object.entries(patch)) {
    if (v === undefined) delete out[key];
    else if (ruleOf(key)?.(v)) out[key] = v;
  }
  return out as PerLesson;
}

export function readSession(value: unknown, strict: boolean): SessionData | null {
  if (!isObj(value)) return null;
  if (strict && Object.keys(value).some((k) => k !== 'lessonId' && k !== 'perLesson')) return null;
  if (strict && !isLessonId(value.lessonId)) return null;
  const perLesson: SessionData['perLesson'] = {};
  const raw = value.perLesson;
  if (isObj(raw)) {
    for (const [id, entry] of Object.entries(raw)) {
      if (!isLessonId(id)) {
        if (strict) return null;
        continue;
      }
      const item = readPerLesson(entry, strict);
      if (item === null) {
        if (strict) return null;
        continue;
      }
      perLesson[id] = item;
    }
  } else if (strict) {
    return null;
  }
  return { lessonId: isLessonId(value.lessonId) ? value.lessonId : FIRST_LESSON, perLesson };
}
