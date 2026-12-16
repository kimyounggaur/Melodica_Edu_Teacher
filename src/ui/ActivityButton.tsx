import type { ComponentPropsWithRef } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { cx } from './cx';
import { PartIcon } from './PartIcon';

/**
 * 활동 버튼의 상태 (설계서 6.1): 지금 활동이 아님 · 지금 활동(멈춤·끝) · 예비박·재생 중 · 일시정지.
 * 앞의 하나를 뺀 셋은 모두 '지금 활동'이라 같은 primary 바탕이고, 상태 줄의 글만 달라진다.
 */
export type ActivityState = 'idle' | 'current' | 'running' | 'paused';

export type ActivityButtonProps = Omit<ComponentPropsWithRef<'button'>, 'children' | 'aria-label' | 'aria-labelledby'> & {
  /** 활동 이름(28/26). 필수 */
  label: string;
  /** 상태 줄(20): '누르면 시작' 같은 글. 6.1의 표대로 부르는 쪽이 정한다. 필수 */
  statusLine: string;
  state: ActivityState;
  icon?: LucideIcon;
  /** 펼침 버튼의 아래 화살표(이름 오른쪽, 펼치면 위로 뒤집힘). 아래 줄의 '빠르기'가 쓴다 */
  disclosure?: boolean;
};

/** 활동 버튼: 두 줄(아이콘 + 이름 / 상태 줄). 높이 96(아래 줄). 모양은 ui.css 의 .ui-activity */
export function ActivityButton({ label, statusLine, state, icon, disclosure = false, className, type = 'button', ...rest }: ActivityButtonProps) {
  return (
    <button {...rest} type={type} data-state={state} className={cx('ui-ctl ui-activity', className)}>
      <span className="ui-activity-name">
        {icon && <PartIcon icon={icon} size={26} />}
        <span>{label}</span>
        {disclosure && <PartIcon icon={ChevronDown} size={22} className="ui-disclosure" />}
      </span>
      <span className="ui-activity-state">{statusLine}</span>
    </button>
  );
}
