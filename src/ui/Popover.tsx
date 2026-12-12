import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Popover as RadixPopover } from 'radix-ui';
import { useStage } from '../stage/stageContext';
import { Button, type ButtonSize, type ButtonTone } from './Button';

export type PopoverProps = {
  /** 펼침 버튼 글자. 필수 */
  label: string;
  icon?: LucideIcon;
  tone?: ButtonTone;
  size?: ButtonSize;
  /** 펼쳐지는 내용 */
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: 'start' | 'center' | 'end';
  triggerTestId?: string;
  contentTestId?: string;
  /** 펼침 버튼에 더하는 클래스: 머리말처럼 56보다 낮은 자리에 놓는 화면이 크기를 줄일 때 쓴다 */
  triggerClassName?: string;
};

/**
 * 펼침 버튼 + 펼침 메뉴 (설계서 4.6): 보통 버튼에 아래 화살표. 누르면 **바로 아래**에 펼치고, Esc·바깥 클릭으로 닫힌다.
 * 대화상자와 함께 다른 영역 위에 뜰 수 있는 둘뿐이라(4.8) 무대 안에 그린다. 펼침 위치는 Radix가 계산한다.
 */
export function Popover({ label, icon, tone, size, children, open, onOpenChange, align = 'start', triggerTestId, contentTestId, triggerClassName }: PopoverProps) {
  const { container } = useStage();
  return (
    <RadixPopover.Root open={open} onOpenChange={onOpenChange}>
      <RadixPopover.Trigger asChild>
        <Button label={label} icon={icon} tone={tone} size={size} disclosure className={triggerClassName} data-testid={triggerTestId} />
      </RadixPopover.Trigger>
      <RadixPopover.Portal container={container}>
        <RadixPopover.Content className="ui-popover" side="bottom" align={align} sideOffset={8} collisionPadding={16} data-testid={contentTestId}>
          {children}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
