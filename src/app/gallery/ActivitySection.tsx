import { CircleCheck, Eye, Hand, Music, Volume2 } from 'lucide-react';
import { ActivityButton, type ActivityState } from '../../ui/ActivityButton';
import { Cell, DEMO_STATES, Row } from './layout';

/** 설계서 6.1의 상태 줄 문구 중 '지금 활동이 아님(idle)' 열 */
const ACTIVITIES = [
  { id: 'look', label: '보기', icon: Eye, status: '멈추고 보기' },
  { id: 'hands', label: '손연습', icon: Hand, status: '소리 없이' },
  { id: 'listen', label: '시범 듣기', icon: Volume2, status: '누르면 시작' },
  { id: 'play', label: '함께 연주', icon: Music, status: '누르면 시작' },
  { id: 'check', label: '확인', icon: CircleCheck, status: '문제 12개' },
] as const;

/** 손연습 한 줄의 네 상태와 그 상태 줄 문구 (6.1 표의 '손연습' 행) */
const HANDS_STATES: ReadonlyArray<{ state: ActivityState; status: string; caption: string }> = [
  { state: 'idle', status: '소리 없이', caption: 'idle · 지금 활동이 아님' },
  { state: 'current', status: '누르면 시작', caption: 'current · 멈춤·끝' },
  { state: 'running', status: '누르면 일시정지', caption: 'running · 예비박·재생 중' },
  { state: 'paused', status: '이 마디 다시 시작', caption: 'paused · 일시정지' },
];

/** 부품 모음 2/5 — 활동 버튼 (설계서 4.6·6.1) */
export function ActivitySection() {
  return (
    <>
      <Row title="활동 버튼 · 다섯 가지" note="아래 줄 높이 96 · 이름 28/26 · 상태 줄 20. 지금 활동이 아닐 때(idle)" testId="row-activity-five">
        {ACTIVITIES.map((a) => (
          <Cell key={a.id} state={a.label}>
            <ActivityButton label={a.label} icon={a.icon} statusLine={a.status} state="idle" data-testid={`demo-act-${a.id}`} />
          </Cell>
        ))}
      </Row>
      <Row title="활동 버튼 · 상태" note="data-state: 지금 활동은 primary 바탕(6.1). 상태 줄만 달라진다" testId="row-activity-states">
        {HANDS_STATES.map((s) => (
          <Cell key={s.state} state={s.caption}>
            <ActivityButton label="손연습" icon={Hand} statusLine={s.status} state={s.state} data-testid={`demo-act-hands-${s.state}`} />
          </Cell>
        ))}
      </Row>
      <Row title="활동 버튼 · 조작 상태" note="마우스 올림·포커스·누름. 지금 활동이 아닐 때(idle)와 지금 활동일 때(current)" testId="row-activity-demo">
        {DEMO_STATES.slice(1).map((s) => (
          <Cell key={`idle-${s.id}`} state={`idle · ${s.label}`}>
            <ActivityButton label="시범 듣기" icon={Volume2} statusLine="누르면 시작" state="idle" data-testid={`demo-act-idle-${s.id}`} {...s.attrs} />
          </Cell>
        ))}
        {DEMO_STATES.slice(1).map((s) => (
          <Cell key={`current-${s.id}`} state={`current · ${s.label}`}>
            <ActivityButton label="시범 듣기" icon={Volume2} statusLine="누르면 시작" state="current" data-testid={`demo-act-current-${s.id}`} {...s.attrs} />
          </Cell>
        ))}
      </Row>
    </>
  );
}
