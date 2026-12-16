import { cx } from './cx';

export type NoticeProps = {
  /** 알림 한 문장("무엇이 일어났는지 + 할 일"). 없으면 null — 그때는 위 줄이 차시 제목을 보여 준다. */
  message: string | null;
  className?: string;
};

/**
 * 알림 (설계서 4.9): 위 줄의 **차시 제목 자리**에 4초 동안 보이고 다시 제목으로 돌아간다. 새 알림은 이전 알림을 바꾼다(쌓지 않음).
 * 화면 읽기 프로그램에 알리려면 알림 자리가 먼저 화면에 있어야 해서, message가 null이어도 이 요소는 그대로 둔다.
 * 4초 뒤에 지우는 일과 제목과 자리를 나누는 일은 위 줄(N4-2)과 알림 저장소가 맡는다. 글자색은 위 줄을 따른다.
 */
export function Notice({ message, className }: NoticeProps) {
  return (
    <p data-testid="notice" role="status" aria-live="polite" className={cx('ui-notice', className)}>
      {message}
    </p>
  );
}
