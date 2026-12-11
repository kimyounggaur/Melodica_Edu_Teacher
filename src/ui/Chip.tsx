import type { ComponentPropsWithRef } from 'react';
import { Check } from 'lucide-react';
import { cx } from './cx';
import { PartIcon } from './PartIcon';

export type ChipProps = Omit<ComponentPropsWithRef<'button'>, 'children' | 'aria-label' | 'aria-labelledby' | 'aria-pressed'> & {
  /** 칩 글자(30). 필수 */
  label: string;
  /** 골랐는지. 색만으로 알리지 않도록 고르면 체크 아이콘이 글자 앞에 붙는다. */
  selected: boolean;
};

/**
 * 칩 (설계서 4.6): 높이 72, 모서리 36, 글자 30. 차시 음·연습을 고르는 학생용 글자라서 data-audience="student".
 *
 * 고른 칩의 모양 — 설계서 4.6은 "accent 바탕 + 흰 글자"인데, 같은 설계서 4.5는 학생용 글자를 ink만 쓰고
 * 7:1 이상으로 정했다(흰 글자 위 accent는 6.22). 둘이 부딪혀서 4.5에서 '선택 표시 바탕'으로 정해 둔
 * accent-soft 바탕 + ink 글자 + accent 테두리 + 체크로 만들었다(ink 11.21). 달라진 점은 PR 설명에 적는다.
 */
export function Chip({ label, selected, className, type = 'button', ...rest }: ChipProps) {
  return (
    <button {...rest} type={type} aria-pressed={selected} data-audience="student" className={cx('ui-ctl ui-chip', className)}>
      {selected && <PartIcon icon={Check} size={24} />}
      <span>{label}</span>
    </button>
  );
}
