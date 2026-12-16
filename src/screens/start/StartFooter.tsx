// 시작 화면 아래 상태줄 (설계서 5.1): 소리 · 오프라인 · 수업 기준 한 줄. 상태는 굵은 앞말(head)과 설명(detail)으로 읽힌다.
// '소리 확인'은 소리를 켜 둔 때만 보이고, 누르면 소리 장치를 깨우며 도를 한 박 낸다(깨우는 일은 사용자 클릭 안에서만 되므로 이 단추가 그 클릭이 된다).
import { CircleCheck, Clock, Volume2, VolumeX } from 'lucide-react';
import { useAudioStatus } from '../../state/audioStatus';
import { useSettings } from '../../state/settingsStore';
import { useUpdate } from '../../state/updateStore';
import { Button } from '../../ui/Button';
import { PartIcon } from '../../ui/PartIcon';
import { startOfflineLine } from './offlineLine';
import { canCheckSound, startSoundLine } from './soundLine';
import { playSoundCheck } from './soundCheck';

export function StartFooter() {
  const soundOn = useSettings((s) => s.soundOn);
  const status = useAudioStatus((s) => s.status);
  const offline = startOfflineLine(useUpdate((s) => s.offline));
  const sound = startSoundLine(soundOn, status);
  return (
    <footer className="st-footer" data-testid="start-status">
      <div className="st-status-group">
        <div className="st-status-group-main">
          <PartIcon icon={soundOn && status !== 'failed' ? Volume2 : VolumeX} size={26} className={soundOn ? 'st-status-on' : undefined} />
          <p data-testid="start-sound"><b>{sound.head}</b>{` · ${sound.detail}`}</p>
        </div>
        {canCheckSound(soundOn, status) && <Button label="소리 확인" data-testid="start-sound-check" onClick={() => void playSoundCheck()} />}
      </div>
      <span className="st-sep" aria-hidden="true" />
      <div className="st-status-group">
        <PartIcon icon={offline.ready ? CircleCheck : Clock} size={26} className={offline.ready ? 'st-status-on' : undefined} />
        <p data-testid="start-offline"><b>{offline.head}</b>{` · ${offline.detail}`}</p>
      </div>
      <span className="st-sep" aria-hidden="true" />
      <p className="st-premise">수업 기준 · 학습용 합성음 · 오른손 기준 · 고정도법</p>
    </footer>
  );
}
