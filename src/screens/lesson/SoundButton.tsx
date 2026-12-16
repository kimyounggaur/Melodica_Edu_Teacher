// 아래 줄의 소리 단추 (설계서 5.3·6.7): 켬 · 끔 · 준비 중 · 켤 수 없음. 누르면 소리를 켜고 끄고, 켤 때 소리 장치를 깨운다.
import type { CSSProperties } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { ActivityButton } from '../../ui/ActivityButton';
import { soundState, useAudioStatus, type SoundState } from '../../state/audioStatus';
import { toggleSound } from '../../state/playbackControl';
import { useSettings } from '../../state/settingsStore';

/** 소리 단추의 상태 줄. 오래 가는 상태(켤 수 없음)는 알림이 아니라 여기에 계속 보인다(4.9) */
export const SOUND_LINE: Readonly<Record<SoundState, string>> = { on: '켬', off: '끔', pending: '준비 중', unavailable: '켤 수 없음' };

export function SoundButton({ style }: { style: CSSProperties }) {
  const soundOn = useSettings((s) => s.soundOn);
  const status = useAudioStatus((s) => s.status);
  const state = soundState(soundOn, status);
  return (
    <ActivityButton
      className="lf-slot"
      style={style}
      label="소리"
      statusLine={SOUND_LINE[state]}
      state="idle"
      icon={soundOn ? Volume2 : VolumeX}
      data-testid="sound"
      data-sound-state={state}
      onClick={() => void toggleSound()}
    />
  );
}
