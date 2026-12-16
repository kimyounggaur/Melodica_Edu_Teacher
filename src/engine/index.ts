// 엔진의 문 (설계서 N2-2). 화면·저장소는 이 파일을 통해서만 엔진을 부릅니다. 엔진은 React 를 모릅니다.
export { currentAudio, ensureAudio } from './audioContext';
export { IDLE_FRAME, cueAt, frameAt } from './frame';
export type { PlaybackFrame } from './frame';
export { createEngine } from './playback';
export type { Engine, EngineDeps, StartResult } from './playback';
export type { Refusal, RunRequest, SoundParts } from './scheduler';
export { soundPlan } from './soundPolicy';
export type { Activity, SoundPlan, SoundSettings } from './soundPolicy';
export { INITIAL_TRANSPORT } from './transport';
export type {
  PauseReason, RestartReason, TransportCommand, TransportSnapshot, TransportState,
} from './transport';
