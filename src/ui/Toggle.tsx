import type { ComponentPropsWithRef } from 'react';
import { cx } from './cx';

export type ToggleProps = Omit<
  ComponentPropsWithRef<'button'>,
  'children' | 'role' | 'aria-label' | 'aria-labelledby' | 'aria-checked' | 'onChange'
> & {
  /** 켰을 때 일어나는 일을 적은 글. 예: "계이름 가리기". 필수 */
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

/** 토글 (설계서 4.6): 스위치(폭 52) + 글자. 켜짐은 accent 바탕, 스위치 손잡이가 오른쪽으로 간다(색만으로 알리지 않음). */
export function Toggle({ label, checked, onCheckedChange, onClick, className, type = 'button', ...rest }: ToggleProps) {
  return (
    <button
      {...rest}
      type={type}
      role="switch"
      aria-checked={checked}
      className={cx('ui-ctl ui-toggle', className)}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) onCheckedChange(!checked);
      }}
    >
      <span className="ui-toggle-track" aria-hidden="true">
        <span className="ui-toggle-knob" />
      </span>
      <span>{label}</span>
    </button>
  );
}
