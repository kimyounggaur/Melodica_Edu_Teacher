// 설정 저장소 (설계서 3.6·7.4 — 검증된 코드). 저장 키 melodica.v2.settings, persist 버전 2.
// 2.0 저장값이 없을 때(첫 실행)만 1.x 저장값을 옮겨 온다. 1.x 키는 읽기만 하고 지우지 않는다.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { readV1 } from '../storage/v1Import';

export type Settings = {
  soundOn: boolean; volume: number; beatVolume: number; countIn: boolean; followGuide: boolean; metronome: boolean; latencyMs: number;
  bpm: number; repeat: boolean;
  showNames: boolean; showFingers: boolean; showHand: boolean;
  contrast: 'normal' | 'high'; motion: 'system' | 'reduce' | 'full'; edgeInset: 0 | 3 | 5; fullscreenOnStart: boolean;
  keyHints: boolean; ctrlLowOctave: boolean; instrumentLow: number | null; instrumentHigh: number | null;
};

export const DEFAULT_SETTINGS: Settings = {
  soundOn: true, volume: 0.25, beatVolume: 0.5, countIn: true, followGuide: true, metronome: true, latencyMs: 0,
  bpm: 60, repeat: false,
  showNames: true, showFingers: true, showHand: true, contrast: 'normal', motion: 'system', edgeInset: 0, fullscreenOnStart: true,
  keyHints: false, ctrlLowOctave: false, instrumentLow: null, instrumentHigh: null,
};

export const SETTINGS_KEY = 'melodica.v2.settings';
type SettingsState = Settings & { update: (patch: Partial<Settings>) => void; reset: () => void };

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({ ...DEFAULT_SETTINGS, update: (patch) => set(patch), reset: () => set(DEFAULT_SETTINGS) }),
    {
      name: SETTINGS_KEY,
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ update: _u, reset: _r, ...settings }) => settings,
      // 2.0 저장값이 없을 때(첫 실행)만 1.x 저장값을 옮겨 온다. 1.x 키는 그대로 둔다.
      merge: (persisted, current) =>
        persisted && typeof persisted === 'object'
          ? { ...current, ...(persisted as Partial<Settings>) }
          : { ...current, ...readV1(localStorage).settings },
    },
  ),
);
