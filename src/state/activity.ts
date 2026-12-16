// 활동 버튼 누름표 (설계서 6.1). "누르면 일어나는 일"의 표와 "재생을 멈추게 하는 다른 일"의 표를 그대로 코드로 옮긴 순수 함수들.
// 화면은 여기서 돌려준 명령만 실행한다(엔진을 부르는 일은 playbackControl.ts). 상태 줄 문구는 activityState.ts.
import type { Activity, TransportCommand, TransportSnapshot } from '../engine';
import { isPlayActivity } from './activityState';

/** 누른 결과: 엔진에 보낼 명령(차례대로)과 그 다음 활동 */
export type PressPlan = { commands: TransportCommand[]; next: Activity };

/**
 * 활동 버튼(보기·손연습·시범 듣기·함께 연주·확인)을 눌렀을 때.
 *
 * | 누른 버튼 | 지금 | 결과 |
 * | 다른 연주 활동 | 아무 활동 | 멈추고 → 그 활동으로 → 구간 처음부터 바로 시작 |
 * | 같은 연주 활동 | 예비박·재생 중 | 일시정지 |
 * | 같은 연주 활동 | 일시정지 | 저장한 마디 처음에서 다시 시작(예비박 한 마디) |
 * | 같은 연주 활동 | 정지·끝 | 구간 처음부터 다시 시작 |
 * | 보기·확인 | 아무 활동 | 멈추고 그 활동으로 |
 */
export function pressActivity(current: Activity, transport: TransportSnapshot, pressed: Activity): PressPlan {
  if (!isPlayActivity(pressed)) return { commands: [{ type: 'stop', reason: pressed }], next: pressed };
  if (pressed !== current) {
    return { commands: [{ type: 'stop', reason: 'activity' }, { type: 'start', from: 'range-start' }], next: pressed };
  }
  switch (transport.state) {
    case 'COUNT_IN':
    case 'PLAYING':
      return { commands: [{ type: 'pause' }], next: current };
    case 'PAUSED':
      return { commands: [{ type: 'start', from: 'restart-point' }], next: current };
    case 'READY':
      return { commands: [{ type: 'start', from: 'range-start' }], next: current };
  }
}

/** 정지 버튼(또는 숫자 0): 재생을 멈추고 구간 처음으로. 활동은 그대로 */
export function pressStop(current: Activity): PressPlan {
  return { commands: [{ type: 'stop', reason: 'user' }], next: current };
}

/**
 * 재생을 멈추게 하는 다른 일 (6.1의 둘째 표).
 *  lesson   차시 바꾸기: 정지(활동은 '보기'로 두는 것은 차시를 여는 쪽)
 *  choice   연습·음 쌍·구간·손자리·옥타브 바꾸기: 정지 후 적용
 *  setting  빠르기·반복·예비박·박자 소리·시범음·소리 켜고 끄기: 재생 중이면 일시정지, 다음 시작부터 적용
 *  overlay  대화상자·메모 열기: 일시정지
 * 창 전환(blur)·탭 숨김은 엔진이 스스로 일시정지한다.
 */
export type Change = 'lesson' | 'choice' | 'setting' | 'overlay';

export function planChange(change: Change): TransportCommand[] {
  switch (change) {
    case 'lesson':
    case 'choice':
      return [{ type: 'stop', reason: change }];
    case 'setting':
      return [{ type: 'configChanged' }];
    case 'overlay':
      return [{ type: 'pause' }];
  }
}
