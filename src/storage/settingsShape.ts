// 설정 값의 모양 검사 (설계서 7.4의 설정 항목 표). 백업 파일을 엄격하게 읽을 때 쓴다.
// 설정 저장소(settingsStore)는 검증된 코드를 그대로 두므로, 항목별 규칙은 여기 따로 둔다.
import type { Settings } from '../state/settingsStore';
import { inRange, isBool, isMidi, isObj } from './shapes';

/** 항목마다 하나씩. Settings 에 항목이 늘면 여기도 채우지 않으면 타입 검사가 실패한다. */
export const SETTING_RULES: { [K in keyof Settings]: (v: unknown) => boolean } = {
  soundOn: isBool,
  volume: (v) => inRange(v, 0, 0.6),
  beatVolume: (v) => inRange(v, 0, 1),
  countIn: isBool,
  followGuide: isBool,
  metronome: isBool,
  latencyMs: (v) => inRange(v, 0, 300),
  bpm: (v) => inRange(v, 40, 120) && v % 5 === 0,
  repeat: isBool,
  showNames: isBool,
  showFingers: isBool,
  showHand: isBool,
  contrast: (v) => v === 'normal' || v === 'high',
  motion: (v) => v === 'system' || v === 'reduce' || v === 'full',
  edgeInset: (v) => v === 0 || v === 3 || v === 5,
  fullscreenOnStart: isBool,
  keyHints: isBool,
  ctrlLowOctave: isBool,
  instrumentLow: (v) => v === null || isMidi(v),
  instrumentHigh: (v) => v === null || isMidi(v),
};

export const SETTING_KEYS = Object.keys(SETTING_RULES) as Array<keyof Settings>;

/** 설정 저장소의 상태에서 설정 항목만 골라 낸다(동작 함수는 뺀다) */
export function pickSettings(s: Settings): Settings {
  const out: Record<string, unknown> = {};
  for (const key of SETTING_KEYS) out[key] = s[key];
  return out as unknown as Settings;
}

/**
 * 엄격하게 읽기: 항목이 빠짐없이 있고, 모르는 항목이 없고, 값이 모두 맞아야 한다.
 * 악기 음역은 둘 다 있거나 둘 다 없어야 하고, 낮은 음이 높은 음보다 높으면 안 된다. 틀리면 null.
 */
export function readSettingsStrict(value: unknown): Settings | null {
  if (!isObj(value)) return null;
  if (Object.keys(value).length !== SETTING_KEYS.length) return null;
  for (const key of SETTING_KEYS) {
    if (!Object.hasOwn(value, key) || !SETTING_RULES[key](value[key])) return null;
  }
  const settings = pickSettings(value as unknown as Settings);
  const { instrumentLow: low, instrumentHigh: high } = settings;
  if ((low === null) !== (high === null)) return null;
  if (low !== null && high !== null && low > high) return null;
  return settings;
}
