import { Check } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import { cx } from './cx';
import { PartIcon } from './PartIcon';

export type SegmentedOption<V extends string> = {
  value: V;
  /** 칸 글자. 필수 */
  label: string;
  testId?: string;
};

export type SegmentedProps<V extends string> = {
  options: readonly SegmentedOption<V>[];
  value: V;
  onValueChange: (value: V) => void;
  /** 묶음의 이름(화면 읽기 프로그램용). 예: "대비" */
  'aria-label': string;
  /** compact: 글자 20 (메모의 관찰 네 칸처럼 좁은 곳) */
  size?: 'normal' | 'compact';
  className?: string;
  'data-testid'?: string;
};

/**
 * 고르기 묶음: 여러 개 중 하나. 설정의 '대비 · 보통/높게', 악보 카드의 '구간 · 전체/1마디/2마디'처럼 쓴다.
 * Radix RadioGroup이라 화살표 키로 옮기며 고른다. 고른 칸은 accent 바탕 + 흰 글자(교사용 글자라 4.5:1이면 된다) + 체크.
 */
export function Segmented<V extends string>({ options, value, onValueChange, size = 'normal', className, ...rest }: SegmentedProps<V>) {
  return (
    <RadioGroup.Root
      value={value}
      onValueChange={(next) => onValueChange(next as V)}
      aria-label={rest['aria-label']}
      data-testid={rest['data-testid']}
      data-size={size}
      orientation="horizontal"
      className={cx('ui-seg', className)}
    >
      {options.map((option) => (
        <RadioGroup.Item key={option.value} value={option.value} data-testid={option.testId} className="ui-ctl ui-seg-item">
          {option.value === value && <PartIcon icon={Check} size={size === 'compact' ? 20 : 22} />}
          <span>{option.label}</span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
