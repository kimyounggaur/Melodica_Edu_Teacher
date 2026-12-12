import { useId, useMemo } from 'react';
import type { Position } from '../../music/domain';
import type { KeyLayout } from '../keyboard/keyGeometry';
import { badgeSize } from './FingerBadge';
import { RightHandRigV2, type HandMovement } from './RightHandRig';

export type HandLayerProps = {
  /** 손자리: 도 자리는 도·레·미·파·솔에 손 1~5, 파 자리는 파·솔·라·시·높은 도에 손 1~5 */
  position: Position;
  /** 눌린 건반(MIDI). 손 번호가 없는 음이면 손가락은 움직이지 않는다(원 설계서 18.6-2). */
  pressed?: number | null;
  /** 누른 건반이 없을 때 손이 취하는 누르는 모양의 음(음 익히기의 고른 음). 손자리를 옮기는 동안은 보이지 않는다 */
  resting?: number | null;
  /** 건반 배치: 손가락 자리는 이 흰건반의 가운데에 맞춘다 */
  layout: KeyLayout;
  /** 건반 그림 배율: 번호표 글자가 max(32, 30 ÷ 배율)이 되게 한다(설계서 4.4) */
  scale: number;
  /** "손 그림 숨기기": 손 층(번호표 포함)을 그리지 않는다 */
  hideHand?: boolean;
  /** "손 번호 가리기": 번호표의 원은 남기고 숫자만 비운다 */
  hideNumbers?: boolean;
  /** 모션 줄이기: 손자리 이동은 출발·중간·도착 세 장만 보인다 */
  reducedMotion?: boolean;
  /** 손자리 이동 중이면 출발·도착·진행도(1.x 와 같다) */
  movement?: HandMovement;
};

/**
 * 건반 위에 얹는 손 층 (설계서 5.5, N3-2). 옮겨 온 RightHandRigV2 를 건반 배치에 맞춰 놓고, 손 번호는 손끝 번호표 한 벌만 그린다.
 * 건반의 `hand` 자리에 넣는다. 그 자리는 누름을 가로채지 않는다(건반 쪽이 pointer-events 를 막아 둔다).
 * `data-testid="hand"` 는 건반 전체가 아니라 손 그림 자신의 상자다.
 */
export function HandLayer({
  position, pressed = null, resting = null, layout, scale, hideHand = false, hideNumbers = false, reducedMotion = false, movement,
}: HandLayerProps) {
  const prefix = `${useId().replace(/:/g, '')}-hand`;
  const centers = useMemo(() => new Map(layout.whites.map(key => [key.midi, key.center])), [layout]);
  if (hideHand) return null;
  return (
    <g className="hand-layer" data-testid="hand" data-position={position}>
      <RightHandRigV2
        position={position}
        pressed={pressed}
        resting={resting}
        keyCenters={centers}
        whiteWidth={layout.whiteWidth}
        badgeFont={badgeSize(scale).font}
        hideNumbers={hideNumbers}
        reducedMotion={reducedMotion}
        prefix={prefix}
        movement={movement}
      />
    </g>
  );
}
