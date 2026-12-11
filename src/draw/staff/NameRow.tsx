import { NAME_BOX_HEIGHT, NAME_BOX_RATIO } from './geometry';
import type { NameCell } from './nameCells';

/**
 * 지금 칸인가. 지금 음(currentIndex)에 속한 칸이고, 지금 박(currentBeat)을 따로 알려 주면 그 박의 칸만,
 * 알려 주지 않으면 그 음의 첫 칸이다. 긴 음에서는 박이 지나갈 때 "계속" 칸이 차례로 지금이 된다.
 */
export function isCurrentCell(cell: NameCell, currentIndex: number | null, currentBeat: number | null): boolean {
  if (currentIndex === null || cell.eventIndex !== currentIndex) return false;
  return currentBeat === null ? cell.first : cell.n === currentBeat;
}

type Props = {
  cells: readonly NameCell[];
  /** 글자 가운데의 y */
  y: number;
  currentIndex: number | null;
  currentBeat: number | null;
  /** 계이름 가리기: 칸은 그대로 두고 말 대신 빈 둥근 상자를 그린다 */
  hideNames: boolean;
};

/** 오선 아래 이름 줄 (설계서 5.4): 박 칸마다 하나. 학생이 읽는 글자라 data-audience="student" (30, 지금 칸은 굵게 34) */
export function NameRow({ cells, y, currentIndex, currentBeat, hideNames }: Props) {
  return (
    <g data-testid="name-row">
      {cells.map((cell) => {
        const current = isCurrentCell(cell, currentIndex, currentBeat);
        const boxWidth = cell.width * NAME_BOX_RATIO;
        return (
          <g
            key={cell.n}
            className="staff-name-cell"
            data-testid={`name-cell-${cell.n}`}
            data-kind={cell.kind}
            data-current={current}
            data-hidden={hideNames || undefined}
          >
            {hideNames ? (
              <rect className="staff-name-box" x={cell.cx - boxWidth / 2} y={y - NAME_BOX_HEIGHT / 2} width={boxWidth} height={NAME_BOX_HEIGHT} rx={NAME_BOX_HEIGHT / 3} />
            ) : (
              <text
                className="staff-name"
                data-audience="student"
                x={cell.cx}
                y={y}
                dy=".35em"
                style={{ fontSize: current ? 'var(--fs-staff-name-now)' : 'var(--fs-staff-name)' }}
              >
                {cell.text}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}
