// 활동 버튼의 상태와 상태 줄 문구 (설계서 6.1의 '상태 줄 문구' 표). 순수 함수 — 아래 줄(N4-2)과 시험이 같은 것을 쓴다.
// 버튼을 누르면 무슨 일이 일어나는지(6.1의 첫 표)는 N4-2 의 state/activity.ts 가 맡는다. 여기는 지금 모습만 계산한다.
import type { Activity, TransportSnapshot } from '../engine';

/** ActivityButton 의 data-state. 지금 활동이 아님 · 지금 활동(멈춤·끝) · 예비박·재생 중 · 일시정지 */
export type ButtonState = 'idle' | 'current' | 'running' | 'paused';

export const ACTIVITIES: readonly Activity[] = ['look', 'hands', 'listen', 'play', 'check'];
export const ACTIVITY_LABEL: Readonly<Record<Activity, string>> = {
  look: '보기', hands: '손연습', listen: '시범 듣기', play: '함께 연주', check: '확인',
};

/** 손연습·시범 듣기·함께 연주: 지금 연습을 연주하는 활동. 보기·확인은 재생하지 않는다 */
export const isPlayActivity = (a: Activity): boolean => a === 'hands' || a === 'listen' || a === 'play';

/** 버튼 하나의 상태: 지금 활동이 아니면 idle, 지금 활동이면 재생 상태에 따라 current·running·paused */
export function buttonState(button: Activity, current: Activity, transport: TransportSnapshot): ButtonState {
  if (button !== current) return 'idle';
  if (!isPlayActivity(button)) return 'current';
  switch (transport.state) {
    case 'COUNT_IN':
    case 'PLAYING':
      return 'running';
    case 'PAUSED':
      return 'paused';
    case 'READY':
      return 'current';
  }
}

export type StatusContext = {
  /** 끝까지 연주하고 멈췄는가 → '한 번 더'. 정지 버튼으로 멈췄으면 false → '누르면 시작' */
  ended: boolean;
  /** 지금 차시의 확인 문제 수 → '문제 n개' */
  questionCount: number;
};

function playLine(state: ButtonState, ctx: StatusContext): string {
  switch (state) {
    case 'running': return '누르면 일시정지';
    case 'paused': return '이 마디 다시 시작';
    default: return ctx.ended ? '한 번 더' : '누르면 시작';
  }
}

/** 상태 줄 문구. 보기·확인은 재생하지 않으므로 running·paused 가 올 일이 없고, 오면 current 와 같게 본다 */
export function statusLine(button: Activity, state: ButtonState, ctx: StatusContext): string {
  switch (button) {
    case 'look':
      return state === 'idle' ? '멈추고 보기' : '지금 보는 중';
    case 'check':
      return state === 'idle' ? `문제 ${ctx.questionCount}개` : '지금 확인 중';
    case 'hands':
      return state === 'idle' ? '소리 없이' : playLine(state, ctx);
    case 'listen':
    case 'play':
      return state === 'idle' ? '누르면 시작' : playLine(state, ctx);
  }
}

export type ButtonView = { activity: Activity; label: string; state: ButtonState; statusLine: string };

/** 아래 줄의 다섯 버튼이 그릴 것: 이름·상태(data-state)·상태 줄. 지금 활동과 재생 상태 그림자에서만 계산한다 */
export function activityButtons(current: Activity, transport: TransportSnapshot, questionCount: number): ButtonView[] {
  const ctx: StatusContext = { ended: transport.ended, questionCount };
  return ACTIVITIES.map((activity) => {
    const state = buttonState(activity, current, transport);
    return { activity, label: ACTIVITY_LABEL[activity], state, statusLine: statusLine(activity, state, ctx) };
  });
}
