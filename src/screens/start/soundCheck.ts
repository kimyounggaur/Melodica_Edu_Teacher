// '소리 확인' (설계서 5.1): 소리 장치를 깨우고(사용자 클릭 안에서) 도(C4)를 한 박 낸다. 설정 '소리' 탭의 '들어 보기'와 같은 소리다.
// 깨우지 못하면(막힘·미지원) 소리를 내지 않고 false 를 돌려준다 — 시작 화면의 소리 줄이 "소리를 켤 수 없음"으로 바뀐다.
import { wakeAudio } from '../../state/audioStatus';
import { getEngine } from '../../state/engineHost';
import { useSettings } from '../../state/settingsStore';

const SOURCE = 'start-sound-check';
const C4 = 60;

export async function playSoundCheck(): Promise<boolean> {
  if (!(await wakeAudio())) return false;
  const engine = getEngine();
  engine.audition(C4, SOURCE);
  window.setTimeout(() => engine.release(SOURCE), 60_000 / useSettings.getState().bpm);
  return true;
}
