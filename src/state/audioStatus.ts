// 소리 장치 준비 상태 (설계서 6.7). 저장하지 않는다. 소리 단추의 상태 줄(켬·끔·준비 중·켤 수 없음)이 이 값과 설정의 soundOn 으로 정해진다.
import { create } from 'zustand';
import { currentAudio, ensureAudio } from '../engine';

/** idle: 아직 깨우지 않음 · waking: 깨우는 중 · ready: 깨어 있음 · failed: 깨우지 못함(막힘·미지원) */
export type AudioStatus = 'idle' | 'waking' | 'ready' | 'failed';
export type SoundState = 'on' | 'off' | 'pending' | 'unavailable';

export const useAudioStatus = create<{ status: AudioStatus; set: (status: AudioStatus) => void }>()((set) => ({
  status: 'idle',
  set: (status) => set({ status }),
}));

/** 소리 단추의 data-sound-state */
export function soundState(soundOn: boolean, status: AudioStatus): SoundState {
  if (!soundOn) return 'off';
  if (status === 'failed') return 'unavailable';
  return status === 'ready' ? 'on' : 'pending';
}

/**
 * 소리 장치를 깨운다. 사용자 동작(클릭·키 누름) 안에서만 부른다. 이미 깨어 있으면 아무것도 하지 않고,
 * 깨우지 못하면 false(수업은 무음으로 계속한다).
 */
export async function wakeAudio(): Promise<boolean> {
  const { set } = useAudioStatus.getState();
  if (currentAudio()?.state === 'running') {
    set('ready');
    return true;
  }
  set('waking');
  try {
    await ensureAudio();
    set('ready');
    return true;
  } catch {
    set('failed');
    return false;
  }
}
