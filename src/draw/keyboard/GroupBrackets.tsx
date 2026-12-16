import { drawingFont } from './NameBand';
import type { KeyGroup } from './keyGeometry';

/** 묶음 글자의 기본 크기. 그림이 줄어도 무대에서 30 이상(설계서 5.7: 1차시 "2개 묶음"·"3개 묶음") */
export const GROUP_LABEL_SIZE = 32;

/** 검은건반 바로 아래(검은건반 아래쪽 y=308)에서 괄호가 열리고, 글자는 그 아래 흰건반 위에 놓인다. 이름 띠(아래쪽 364~420)와 겹치지 않는다. */
const BRACKET = { from: 310, to: 320, labelY: 338 } as const;

type Props = {
  groups: KeyGroup[];
  /** 그림 배율: 무대 크기 ÷ 그림 크기 */
  scale: number;
};

/**
 * 검은건반 2개 묶음·3개 묶음 표시 (설계서 5.5, 5.7의 1차시). 검은건반을 움직여 강조하지 않고 괄호와 글자만 더한다(원 설계서 13.1).
 * 손이 없는 1차시에서만 쓰므로 이름 띠는 건반 아래쪽에 있다.
 */
export function GroupBrackets({ groups, scale }: Props) {
  const font = drawingFont(GROUP_LABEL_SIZE, scale);
  return (
    <g className="keyboard-groups" pointerEvents="none">
      {groups.map(group => (
        <g key={group.first} className="keyboard-group" data-testid={`group-bracket-${group.size}`}>
          <path d={`M ${group.x1} ${BRACKET.from} V ${BRACKET.to} H ${group.x2} V ${BRACKET.from}`} />
          {/* 글자 바탕: 아래 건반 사이의 세로선이 글자를 가르지 않게 한다. 폭은 "N개 묶음"(공백 포함 다섯 글자)이 들어가는 크기 */}
          <rect className="keyboard-group-tag" x={(group.x1 + group.x2) / 2 - font * 2.2} y={BRACKET.labelY - font * 0.78} width={font * 4.4} height={font * 1.56} rx={font * 0.5} />
          <text x={(group.x1 + group.x2) / 2} y={BRACKET.labelY} textAnchor="middle" dominantBaseline="central" data-audience="student" style={{ fontSize: font }}>
            {`${group.size}개 묶음`}
          </text>
        </g>
      ))}
    </g>
  );
}
