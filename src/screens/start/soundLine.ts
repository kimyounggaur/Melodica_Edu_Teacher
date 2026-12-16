// 시작 화면 아래 상태줄의 소리 한 줄 (설계서 5.1). 굵은 앞부분(head)과 설명(detail)으로 나눠 낸다.
// 소리 장치는 사용자 동작 안에서만 깨울 수 있어서(6.7), 시작 화면을 처음 열었을 때는 '아직 깨우지 않음(idle)'이다.
// 이때 "준비하는 중"이라고 하면 실제로는 아무것도 준비하지 않는데 기다리는 것처럼 보이므로, 시작하면 준비된다고 알려 준다.
// 수업 화면 소리 단추의 상태 줄(켬·끔·준비 중·켤 수 없음)과 달리 idle 과 waking 을 가른다 — 그쪽(soundState)은 그대로 둔다.
import type { AudioStatus } from '../../state/audioStatus';

export type StatusLine = { head: string; detail: string };

export function startSoundLine(soundOn: boolean, status: AudioStatus): StatusLine {
  if (!soundOn) return { head: '소리 끔', detail: '설정에서 켤 수 있어요' };
  switch (status) {
    case 'failed':
      return { head: '소리를 켤 수 없음', detail: '이 브라우저에서는 쓸 수 없어요' };
    case 'waking':
      return { head: '소리 켬', detail: '준비하는 중이에요' };
    case 'ready':
      return { head: '소리 켬', detail: '준비됐어요' };
    default:
      return { head: '소리 켬', detail: '시작하면 준비돼요' };
  }
}

/** '소리 확인' 버튼은 소리를 켜 둔 때만, 그리고 장치가 막히지 않았을 때만 보인다 */
export const canCheckSound = (soundOn: boolean, status: AudioStatus): boolean => soundOn && status !== 'failed';
