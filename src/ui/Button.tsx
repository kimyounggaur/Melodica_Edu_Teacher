import type { ComponentPropsWithRef } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { cx } from './cx';
import { PartIcon } from './PartIcon';

/** 바탕: 보통(soft) · 주(primary, 한 화면에 하나) · 정지(stop) · 위 줄(어두운 바탕 위, 투명) */
export type ButtonTone = 'normal' | 'primary' | 'stop' | 'dark';
/** 높이: 위 줄 56 · 아래 줄 96 · 그 밖의 버튼은 56 이상 */
export type ButtonSize = 'header' | 'footer' | 'regular';

export type ButtonProps = Omit<ComponentPropsWithRef<'button'>, 'children' | 'aria-label' | 'aria-labelledby'> & {
  /**
   * 버튼 글자. **필수**다: 모든 버튼에 글자가 있어야 하고(설계서 4.6), 그래서 아이콘만 있는 버튼은
   * 타입 검사 단계에서 만들어지지 않는다. 글자 대신 aria-label을 주는 길도 막아 두었다.
   */
  label: string;
  /** 글자 왼쪽에만 놓인다(선택) */
  icon?: LucideIcon;
  tone?: ButtonTone;
  size?: ButtonSize;
  /** 펼침 버튼의 아래 화살표(글자 오른쪽, 펼치면 위로 뒤집힘). 아이콘이 아니라 펼침 표시다. */
  disclosure?: boolean;
};

/** 기본 버튼 (설계서 4.6). 모양은 ui.css 의 .ui-btn */
export function Button({ label, icon, tone = 'normal', size = 'regular', disclosure = false, className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button {...rest} type={type} data-tone={tone} data-size={size} className={cx('ui-ctl ui-btn', className)}>
      {icon && <PartIcon icon={icon} />}
      <span>{label}</span>
      {disclosure && <PartIcon icon={ChevronDown} className="ui-disclosure" />}
    </button>
  );
}
