// 1.x 저장값 옮기기 (설계서 7.4 — settingsFromV1 은 검증된 코드).
// 1.x 키(melodica.*.v1)는 읽기만 하고 지우지 않는다. 2.0 저장값이 아직 없을 때(첫 실행)에만 저장소가 이 함수들을 부른다.
// 깨진 JSON, 다른 schemaVersion, 범위 밖 값은 없는 것으로 본다.
import type { LessonId } from '../content/schema';
import type { Position } from '../music/domain';
import type { Settings } from '../state/settingsStore';
import { isLessonId, isMidi, isObj, isPosition, readObservations, type ObservationData } from './shapes';

export const V1_SETTINGS_KEY = 'melodica.settings.v1';
export const V1_SESSION_KEY = 'melodica.session.v1';
export const V1_OBSERVATIONS_KEY = 'melodica.observations.v1';

/** 1.x 설정 → 2.0 설정(옮길 수 있는 것만). 틀린 값은 그 항목만 건너뛴다. */
export function settingsFromV1(s: unknown): Partial<Settings> {
  const out: Partial<Settings> = {};
  if (!isObj(s)) return out;
  if (typeof s.bpm === 'number' && s.bpm >= 40 && s.bpm <= 120 && s.bpm % 5 === 0) out.bpm = s.bpm;
  if (typeof s.volume === 'number' && s.volume >= 0 && s.volume <= 1) out.volume = Math.min(0.6, s.volume);
  for (const k of ['showNames', 'showFingers', 'showHand'] as const) if (typeof s[k] === 'boolean') out[k] = s[k] as boolean;
  if (typeof s.reducedMotion === 'boolean') out.motion = s.reducedMotion ? 'reduce' : 'system';
  if (typeof s.ctrlEnabled === 'boolean') out.ctrlLowOctave = s.ctrlEnabled;
  if (isMidi(s.instrumentLow) && isMidi(s.instrumentHigh) && s.instrumentLow <= s.instrumentHigh) {
    out.instrumentLow = s.instrumentLow; out.instrumentHigh = s.instrumentHigh;
  }
  return out;
}

/** 1.x 설정 파일(melodica-settings.json)의 data 를 엄격하게 본다. 1.x 가져오기와 같은 규칙: 모르는 항목·틀린 값이 하나라도 있으면 거절. */
export function isV1SettingsStrict(data: unknown): boolean {
  if (!isObj(data)) return false;
  for (const [key, v] of Object.entries(data)) {
    switch (key) {
      case 'bpm':
        if (!(typeof v === 'number' && v >= 40 && v <= 120 && v % 5 === 0)) return false;
        break;
      case 'volume':
        if (!(typeof v === 'number' && v >= 0 && v <= 1)) return false;
        break;
      case 'showNames': case 'showFingers': case 'showHand': case 'reducedMotion': case 'ctrlEnabled':
        if (typeof v !== 'boolean') return false;
        break;
      case 'instrumentLow': case 'instrumentHigh':
        if (v !== null && !isMidi(v)) return false;
        break;
      default:
        return false; // 알 수 없는 설정 항목
    }
  }
  // 빠진 항목은 1.x 에서도 '없음'(null)으로 본다
  const low = data.instrumentLow ?? null;
  const high = data.instrumentHigh ?? null;
  if ((low === null) !== (high === null)) return false;
  return !(typeof low === 'number' && typeof high === 'number' && low > high);
}

/** 1.x 봉투 { schemaVersion: 1, …, data } 에서 data 를 꺼낸다. 없거나 깨졌으면 undefined */
function readEnvelopeData(storage: Pick<Storage, 'getItem'>, key: string): unknown {
  try {
    const raw = storage.getItem(key);
    if (!raw) return undefined;
    const envelope: unknown = JSON.parse(raw);
    return isObj(envelope) && envelope.schemaVersion === 1 ? envelope.data : undefined;
  } catch {
    return undefined;
  }
}

/** 1.x 수업 위치: 마지막 차시와 손자리 (1.x 는 이 둘만 저장했다) */
export type V1Session = { lessonId: LessonId; position: Position | null };
export type V1Data = { settings: Partial<Settings>; session: V1Session | null; observations: ObservationData };

/** 1.x 저장값 세 가지를 읽는다. 읽기만 하고 아무것도 쓰거나 지우지 않는다. */
export function readV1(storage: Pick<Storage, 'getItem'>): V1Data {
  const settings = settingsFromV1(readEnvelopeData(storage, V1_SETTINGS_KEY));
  const s = readEnvelopeData(storage, V1_SESSION_KEY);
  const session: V1Session | null = isObj(s) && isLessonId(s.lessonId)
    ? { lessonId: s.lessonId, position: isPosition(s.position) ? s.position : null }
    : null;
  const observations = readObservations(readEnvelopeData(storage, V1_OBSERVATIONS_KEY), false) ?? {};
  return { settings, session, observations };
}
