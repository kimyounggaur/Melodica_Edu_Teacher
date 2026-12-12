// 큰 계이름 자리 (설계서 5.6의 2행, N4-4). 가만히 있을 때와 재생 중에는 지금 음의 계이름, 쉼에서는 "쉼",
// 예비박 동안은 박 수를 거꾸로 센 숫자(4·3·2·1)다. 예비박은 다른 영역 위에 뜨는 상자가 아니라 이 자리를 쓴다(4.8): 지금 패널
// (넓은 배치)과 정보 띠(좁은 배치)의 큰 계이름 칸이 그 자리이고, 크기는 넓은 120 · 좁은 72(--fs-count-in, --fs-count-in-narrow).
import type { CSSProperties } from 'react';
import { fitFont } from './lessonView';
import type { Shown } from './playbackShown';

/** 예비박 숫자: 학생이 읽는 큰 글자. 잘리면 안 된다 */
export function CountIn({ digit, className }: { digit: string; className: string }) {
  return (
    <p className={className} data-testid="count-in" data-kind="count" data-must-show data-audience="student">
      {digit}
    </p>
  );
}

type SlotProps = {
  shown: Pick<Shown, 'kind' | 'big'>;
  /** 칸에 맞추는 큰 글자의 클래스(지금 패널 np-big · 정보 띠 ib-big) */
  className: string;
  /** 큰 계이름이 들어갈 칸의 폭(무대 단위). 칸에 안 들어가는 이름("높은 도")만 줄어든다 */
  available: number;
  /** 큰 자리가 계이름이 아니라 숨 상태 낱말(준비·내쉬기·쉼)일 때: 넓은 배치에서 132 가 아니라 96 으로 쓴다(5.7) */
  word?: boolean;
};

/** 큰 자리 하나: 예비박이면 숫자(count-in), 아니면 지금 음의 계이름이나 "쉼"(now-note) */
export function BigSlot({ shown, className, available, word = false }: SlotProps) {
  if (shown.kind === 'count') return <CountIn digit={shown.big} className={className} />;
  return (
    <p
      className={className}
      data-testid="now-note"
      data-kind={shown.kind}
      data-word={word || undefined}
      data-must-show
      data-audience="student"
      style={{ '--np-fit': `${fitFont(shown.big, available)}px` } as CSSProperties}
    >
      {shown.big}
    </p>
  );
}
