// 그림 자리 안의 그림 상자 (설계서 5.8): check-visual 영역 안쪽, 왼쪽·오른쪽 40 · 위·아래 24 (stage/regions.ts 의 checkDrawingBox).
// 건반·손·오선·숨·박 판·큰 선택지는 모두 이 상자에 놓는다. 상자는 영역 안에 있으니 영역 밖으로 나가지 않는다.
import type { ReactNode } from 'react';
import { KEYBOARD_KEYS_VIEWBOX, checkDrawingBox, checkKeyboardScale, regionRect } from '../../../stage/regions';
import { useStage } from '../../../stage/stageContext';

type Props = { children: ReactNode; className?: string };

/** 상자의 크기와 건반 그림 배율(손이 있는 그림 · 건반만 있는 그림)을 함께 쓰는 화면 부품이 읽는 값 */
export function useDrawing() {
  const { width, layout } = useStage();
  const box = checkDrawingBox(width, layout);
  return { box, layout, keyboardScale: checkKeyboardScale(width, layout), keysScale: checkKeyboardScale(width, layout, KEYBOARD_KEYS_VIEWBOX) };
}

export function DrawBox({ children, className }: Props) {
  const { width, layout } = useStage();
  const visual = regionRect('check-visual', width, layout);
  const box = checkDrawingBox(width, layout);
  if (!visual) return null;
  return (
    <div className={className ? `ck-draw ${className}` : 'ck-draw'} style={{ left: box.x - visual.x, top: box.y - visual.y, width: box.width, height: box.height }}>
      {children}
    </div>
  );
}
