import { useMemo, useRef, useState, type ReactNode } from 'react';
import { stageGeometry, STAGE_HEIGHT, type EdgeInset } from './geometry';
import { StageContext } from './stageContext';
import { TooSmall } from './TooSmall';
import { useElementSize } from './useElementSize';

type Props = {
  children: ReactNode;
  /** TV 가장자리 여백(설정: 없음·3%·5%). 설정 저장소가 생기기 전(N4-1)에는 0. */
  edgeInset?: EdgeInset;
};

/**
 * 모든 화면의 바탕이 되는 무대 (설계서 4.1).
 * 높이 1080, 폭 1440~1920인 판 위에 그리고, 창 크기에 맞춰 통째로 줄이거나 키워 가운데에 둔다.
 * 남는 곳은 무대 바탕색. 배율이 너무 작으면 무대 대신 '화면이 작아요'를 보여 준다.
 * 테스트가 크기를 계산하도록 data-stage · data-layout · data-scale(소수 셋째 자리) · data-width 를 붙인다.
 */
export function Stage({ children, edgeInset = 0 }: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  // 무대 요소: 대화상자·펼침 메뉴가 이 안에 그려지도록 화면 부품에 건네 준다(콜백 ref라 요소가 생기면 다시 그린다)
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const viewport = useElementSize(frameRef);
  const geometry = useMemo(() => (viewport ? stageGeometry(viewport.width, viewport.height, edgeInset) : null), [viewport, edgeInset]);
  const info = useMemo(
    () => (geometry ? { width: geometry.width, layout: geometry.layout, scale: geometry.scale, container } : null),
    [geometry, container],
  );

  return (
    <div ref={frameRef} className="fixed inset-0 overflow-hidden" style={{ background: 'var(--stage)' }}>
      {geometry && info && geometry.tooSmall && <TooSmall />}
      {geometry && info && !geometry.tooSmall && (
        <div
          ref={setContainer}
          data-stage
          data-layout={geometry.layout}
          data-scale={geometry.scale.toFixed(3)}
          data-width={geometry.width}
          className="absolute overflow-hidden"
          style={{
            left: geometry.offsetX,
            top: geometry.offsetY,
            width: geometry.width,
            height: STAGE_HEIGHT,
            transform: `scale(${geometry.scale})`,
            transformOrigin: 'top left',
            background: 'var(--stage)',
          }}
        >
          <StageContext.Provider value={info}>{children}</StageContext.Provider>
        </div>
      )}
    </div>
  );
}
