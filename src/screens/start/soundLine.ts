// 시작 화면 상태 카드의 소리 한 줄 (설계서 5.1).
// 소리 장치는 사용자 동작 안에서만 깨울 수 있어서(6.7), 시작 화면을 처음 열었을 때는 '아직 깨우지 않음(idle)'이다.
// 이때 "준비하는 중"이라고 하면 실제로는 아무것도 준비하지 않는데 기다리는 것처럼 보이므로, 클릭하면 준비된다고 알려 준다.
// 수업 화면 소리 단추의 상태 줄(켬·끔·준비 중·켤 수 없음)과 달리 idle 과 waking 을 가른다 — 그쪽(soundState)은 그대로 둔다.
import type { AudioStatus } from '../../state/audioStatus';

export function startSoundLine(soundOn: boolean, status: AudioStatus): string {
  if (!soundOn) return '소리: 끔';
  switch (status) {
    case 'failed':
      return '소리: 이 브라우저에서는 쓸 수 없어요';
    case 'waking':
      return '소리: 켬 — 준비하는 중이에요';
    case 'ready':
      return '소리: 켬 — 준비됐어요';
    default:
      return "소리: 켬 — '수업 시작'을 누르면 준비돼요";
  }
}
