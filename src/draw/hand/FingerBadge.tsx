import { drawingFont } from '../keyboard/NameBand';

// 손끝 번호표 (설계서 4.4·5.5, N3-2). 손 번호는 손끝 번호표 한 벌뿐이다: 1.x 의 건반 쪽 번호(key-finger-dot, key-finger-number)는 만들지 않는다(B11).

/** 손 번호 글자의 기본 크기(건반 그림 단위). 그림이 줄어도 무대에서 30 이상이 되게 키운다. */
export const FINGER_LABEL_SIZE = 32;
/** 번호표 반지름 = 글자 크기 × 0.82 (글자가 32이면 26) */
export const BADGE_RADIUS_RATIO = 0.82;
/** 번호표 아래 가장자리와 손끝 사이(손 그림 단위). 손이 위로 들릴 때(−22)도 이름 띠와 겹치지 않을 만큼만 띄운다. */
export const BADGE_GAP = 22;

export type BadgeSize = { font: number; radius: number };

/** 그림 배율에 맞는 번호표 크기 = 글자 max(32, 30 ÷ 그림 배율), 반지름 = 글자 × 0.82 */
export function badgeSize(scale: number): BadgeSize {
  const font = drawingFont(FINGER_LABEL_SIZE, scale);
  return { font, radius: font * BADGE_RADIUS_RATIO };
}

type Props = {
  /** 손 번호 1~5 */
  finger: number;
  /** 손끝의 자리(손 그림 좌표) */
  x: number;
  y: number;
  /** 글자 크기(손 그림 좌표). 손 그림이 건반 그림과 배율이 다르면 그 배율로 나눈 값을 넘긴다. */
  font: number;
  /** 손 번호 가리기: 원은 남기고 숫자만 비운다 */
  hideNumber: boolean;
  /** 지금 누르는 손가락: 원 테두리가 굵어진다(색만으로 알리지 않는다) */
  active: boolean;
};

/** 손끝 위의 번호표: 흰 원 + accent 테두리 + ink 숫자. */
export function FingerBadge({ finger, x, y, font, hideNumber, active }: Props) {
  const radius = font * BADGE_RADIUS_RATIO;
  const centerY = -BADGE_GAP - radius;
  return (
    <g
      className={`finger-badge${active ? ' is-active' : ''}`}
      data-testid={`finger-badge-${finger}`}
      data-active={active ? 'true' : undefined}
      transform={`translate(${x} ${y})`}
    >
      <path className="finger-badge-stem" d={`M 0 ${-BADGE_GAP - 2} V ${-BADGE_GAP + 8}`} />
      <circle className="finger-badge-disc" cx={0} cy={centerY} r={radius} />
      {!hideNumber && (
        <text className="finger-badge-digit" data-audience="student" x={0} y={centerY} textAnchor="middle" dy=".35em" style={{ fontSize: font }}>
          {finger}
        </text>
      )}
    </g>
  );
}
