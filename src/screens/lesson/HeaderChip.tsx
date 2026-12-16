import type { ComponentPropsWithRef } from 'react';
import { Check } from 'lucide-react';
import { cx } from '../../ui/cx';
import { PartIcon } from '../../ui/PartIcon';

export type HeaderChipProps = Omit<ComponentPropsWithRef<'button'>, 'children' | 'aria-label' | 'aria-labelledby' | 'aria-pressed'> & {
  /** 글자(교사용 22). 필수 */
  label: string;
  /** 골랐는지. 색만으로 알리지 않도록 고르면 체크 아이콘이 글자 앞에 붙는다 */
  selected: boolean;
};

/**
 * 악보 카드 머리말의 칩 (설계서 5.4): 연습 고르기(숨·박·연습곡·복습 차시)와 구간 칩이 같은 모양을 쓴다.
 * 머리말이 44(좁은 배치 40)라서 4.6의 칩(높이 72)이 들어가지 못한다 — 머리말에서 4를 뺀 높이(36 / 32)에 교사용 글자 22로 만든다.
 * 고른 칩은 5.4대로 accent 바탕 + 흰 글자 + 체크이고, 글자가 교사용이라 4.5의 학생용 7:1 규칙에 걸리지 않는다(흰 글자 위 accent 6.22).
 */
export function HeaderChip({ label, selected, className, type = 'button', ...rest }: HeaderChipProps) {
  return (
    <button {...rest} type={type} aria-pressed={selected} className={cx('ui-ctl hc-chip', className)}>
      {selected && <PartIcon icon={Check} size={18} />}
      <span>{label}</span>
    </button>
  );
}
