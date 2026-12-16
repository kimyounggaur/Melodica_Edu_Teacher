import { useId } from 'react';
import type { Position } from '../../music/domain';
import type { KeyLayout } from '../keyboard/keyGeometry';
import { KEY_UNIT, fingerMidis, restHandShapes } from './RightHandRig';

/** 윤곽 띠의 바깥쪽 두께(손 그림 단위): 손 가장자리 밖으로 이만큼만 그린다 */
const RING = 7;
/** 도착 윤곽의 점선: 선 길이와 틈(손 그림 단위) */
const DASH = '22 14';

export type HandOutlineProps = {
  /** 출발 손자리의 윤곽은 이어진 선, 도착 손자리의 윤곽은 점선이다(색만으로 구별하지 않는다) */
  role: 'from' | 'to';
  position: Position;
  /** 건반 배치: 손가락 자리는 이 흰건반의 가운데에 맞춘다(손 그림과 같은 규칙) */
  layout: KeyLayout;
};

/**
 * 손자리 이동에서 손이 있는 곳·갈 곳을 건반 위에 옅게 보여 주는 손 윤곽 (설계서 5.7 9차시, N5-4). 채우지 않고 가장자리만 그려서
 * 건반이 그대로 보이고, 눌린 손가락·번호표·그림자가 없어서 건반이 눌린 것처럼 보이지 않는다. 눌림을 가로채지도 않는다(손 층과 같다).
 * 손 모양(손바닥과 손가락 다섯)의 합친 가장자리 바깥쪽에만 띠를 그리려고, 모든 모양을 굵은 선으로 그린 마스크에서 모양의 안쪽을 지운다.
 */
export function HandOutline({ role, position, layout }: HandOutlineProps) {
  const uid = useId().replace(/:/g, '');
  const first = layout.whites.find((key) => key.midi === fingerMidis(position)[0])?.center;
  if (first === undefined) return null;
  const scale = layout.whiteWidth / KEY_UNIT;
  const origin = first - (KEY_UNIT / 2) * scale;
  const maskId = `${uid}-outline-${role}`;
  const shapes = restHandShapes();
  return (
    <g className="hand-outline" data-testid={`hand-outline-${role}`} data-position={position} aria-hidden="true" pointerEvents="none">
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x={-60} y={230} width={900} height={640}>
          <g fill="none" stroke="#fff" strokeWidth={RING * 2} strokeLinejoin="round" strokeDasharray={role === 'to' ? DASH : undefined}>
            {shapes.map((d, index) => <path key={index} d={d} />)}
          </g>
          <g fill="#000" stroke="none">
            {shapes.map((d, index) => <path key={index} d={d} />)}
          </g>
        </mask>
      </defs>
      <g transform={`translate(${origin} 0) scale(${scale})`}>
        <rect className="hand-outline-ring" x={-60} y={230} width={900} height={640} mask={`url(#${maskId})`} />
      </g>
    </g>
  );
}
