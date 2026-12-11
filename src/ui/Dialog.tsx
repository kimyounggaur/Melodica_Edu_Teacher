import { useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Dialog as RadixDialog } from 'radix-ui';
import { useStage } from '../stage/stageContext';
import { Button } from './Button';

export type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 제목(30). 화면 읽기 프로그램에는 대화상자의 이름이 된다. 필수 */
  title: string;
  /** 본문(24). 길면 본문만 세로로 스크롤된다 */
  children: ReactNode;
  /** 대화상자 전체의 data-testid (contents-dialog · settings-dialog · help-dialog) */
  testId?: string;
};

/**
 * 대화상자 (설계서 4.8·5.9): 무대 **안** (80, 60, W−160 × 960)에 그린다. 그래서 무대와 함께 줄고 커지고,
 * 글자 크기 점검이 그대로 맞는다. 제목 30 · 오른쪽 위 '닫기'(dialog-close) · Esc로도 닫힘 · 본문 24.
 * Radix Dialog라 열리면 초점이 안으로 들어가 갇히고, 닫으면 연 버튼으로 돌아간다.
 * 연 버튼은 이 부품이 직접 기억한다(목차·설정은 위 줄 버튼이 따로 상태를 쥐고 있어서 Radix의 Trigger를 쓰지 않는다).
 */
export function Dialog({ open, onOpenChange, title, children, testId }: DialogProps) {
  const { container } = useStage();
  const opener = useRef<HTMLElement | null>(null);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal container={container}>
        <RadixDialog.Overlay className="ui-overlay" />
        <RadixDialog.Content
          className="ui-dialog"
          data-testid={testId}
          aria-describedby={undefined}
          onOpenAutoFocus={() => {
            opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
        >
          <div className="ui-dialog-head">
            <RadixDialog.Title className="ui-dialog-title">{title}</RadixDialog.Title>
            <RadixDialog.Close asChild>
              <Button label="닫기" icon={X} data-testid="dialog-close" />
            </RadixDialog.Close>
          </div>
          {/* 본문이 스크롤되는데 안에 누를 것이 없는 대화상자(사용 안내)도 키보드로 내릴 수 있게 초점을 받는다 */}
          <div className="ui-dialog-body" tabIndex={0}>
            {children}
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
