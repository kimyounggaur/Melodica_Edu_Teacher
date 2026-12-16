// 숨·박 판 (설계서 5.7, 원 설계서 15.3): 곡을 박 칸으로 나누고 세 줄로 그린다 — 박 번호(30) · 소리 흐름 막대 · 상태 글자(34/30).
//  · 칸의 값은 boardModel.ts(순수 함수)가 만들고, 여기는 받은 값을 그리기만 한다. 무대 단위(px) 1:1 의 HTML/CSS 다.
//  · 긴 음은 하나로 이어진 막대, 같은 음을 건반을 누른 채 다시 시작하는 텅잉은 이어진 막대 위에 시작 표시 ▲ 가 음마다 하나,
//    붙임줄은 이어진 막대에 시작 표시 하나, 쉼은 막대 없이 박 칸만 진행한다. 상태 글자는 이어진 묶음마다 가운데에 한 번 쓴다.
//  · 예비박 칸("준비")은 곡의 칸보다 좁게 앞에 놓이고, 쉬는 박은 "쉼"으로 다른 글자를 쓴다. 앱이 학생의 숨을 재는 것처럼 보이지 않게 한다.
//  · 지금 칸은 --key-now 색 띠로 칸 전체(세 줄)를 감싼다. 움직임(transition)은 쓰지 않는다.
import { useMemo, type CSSProperties } from 'react';
import type { Piece } from '../../music/domain';
import { boardCells, boardMetrics, keyHoldCaption, readyCells, segmentsOf, type BoardCell } from './boardModel';
import './board.css';

/** 세 줄의 높이와 줄 사이, 막대 두께(무대 단위). 판의 높이는 56 + 144 + 64 + 14 × 2 = 292 */
export const BOARD_ROWS = { beat: 56, flow: 144, state: 64, gap: 14, bar: 96 } as const;
/** 예비박 칸과 곡의 칸 사이의 빈 자리 */
export const BOARD_SEAM = 24;

/** 지금 칸: 예비박 칸 또는 곡의 칸의 번호. 가만히 있을 때는 null */
export type BoardNow = { part: 'ready' | 'piece'; index: number } | null;

type Props = {
  piece: Piece;
  /** 판이 놓일 상자의 크기(무대 단위) */
  width: number;
  /** 예비박 칸("준비")을 앞에 둘지: 설정의 예비박이 켜져 있을 때 */
  withReady: boolean;
  now: BoardNow;
  /** 소리 줄을 가린다(박 세기 문제, 5.8): 박 칸과 박 번호만 보이고, 소리 막대·시작 표시·상태 글자·설명은 그리지 않는다. 자리는 그대로 둔다 */
  hideSound?: boolean;
};

type Part = 'ready' | 'piece';

export function BeatBoard({ piece, width, withReady, now, hideSound = false }: Props) {
  const cells = useMemo(() => boardCells(piece), [piece]);
  const ready = useMemo(() => (withReady ? readyCells(piece.meter) : []), [piece.meter, withReady]);
  const segments = useMemo(() => segmentsOf([...ready, ...cells]), [ready, cells]);
  const caption = keyHoldCaption(piece);
  const seam = ready.length > 0 ? BOARD_SEAM : 0;
  const metrics = boardMetrics(width - seam, cells.length, ready.length);

  /** 이어 붙인 목록(예비박 칸 + 곡의 칸)에서 i 번째 칸이 놓이는 격자 열(1부터): 예비박과 곡 사이에 빈 열 하나 */
  const column = (i: number) => (i < ready.length ? i + 1 : i + 1 + (seam ? 1 : 0));
  const columns = [
    ...ready.map(() => `${metrics.ready}px`),
    ...(seam ? [`${seam}px`] : []),
    ...cells.map(() => `${metrics.cell}px`),
  ].join(' ');
  const isNow = (part: Part, index: number) => now?.part === part && now.index === index;
  const captionLeft = ready.length * metrics.ready + seam;

  const style = {
    gridTemplateColumns: columns,
    gridTemplateRows: `${BOARD_ROWS.beat}px ${BOARD_ROWS.flow}px ${BOARD_ROWS.state}px`,
    rowGap: BOARD_ROWS.gap,
    '--bb-flow': `${BOARD_ROWS.flow}px`,
    '--bb-bar': `${BOARD_ROWS.bar}px`,
  } as CSSProperties;

  return (
    <div className="bb-board" data-testid="board" data-must-show data-audience="student" role="group" aria-label="숨·박 판">
      <div className="bb-grid" style={style}>
        {/* 칸의 바탕(박 번호 줄과 흐름 줄): 마디 선 · 예비박 바탕 · 지금 칸 띠. 맨 먼저 그려서 나머지가 그 위에 놓인다.
            상태 글자 줄에는 두지 않는다 — 글자는 이어진 묶음의 가운데에 있어서, 칸 선과 띠가 글자를 가르지 않게 한다 */}
        {ready.map((_, i) => (
          <div
            key={`rc${i}`}
            className="bb-col"
            data-part="ready"
            data-measure={i === 0 || undefined}
            data-last={i === ready.length - 1 || undefined}
            data-current={isNow('ready', i)}
            style={{ gridColumn: column(i) }}
          />
        ))}
        {cells.map((cell, i) => (
          <div
            key={`pc${i}`}
            className="bb-col"
            data-part="piece"
            data-measure={cell.beat === 1 || undefined}
            data-last={i === cells.length - 1 || undefined}
            data-current={isNow('piece', i)}
            style={{ gridColumn: column(ready.length + i) }}
          />
        ))}

        {/* 1줄: 박 번호. 예비박 칸에는 거꾸로 센 수(큰 예비박 숫자와 같은 수) */}
        {ready.map((cell, i) => (
          <div
            key={`rb${i}`}
            className="bb-beat"
            data-testid={`board-ready-${i}`}
            data-current={isNow('ready', i)}
            style={{ gridColumn: column(i), gridRow: 1 }}
          >
            {cell.beat}
          </div>
        ))}
        {cells.map((cell, i) => (
          <div
            key={`pb${i}`}
            className="bb-beat"
            data-testid={`board-beat-${i}`}
            data-current={isNow('piece', i)}
            style={{ gridColumn: column(ready.length + i), gridRow: 1 }}
          >
            {cell.beat}
          </div>
        ))}

        {/* 2줄: 소리 흐름 막대와 시작 표시 */}
        {!hideSound && cells.map((cell, i) => (
          <FlowCell
            key={`pf${i}`}
            cell={cell}
            end={cells[i + 1]?.flow !== 'continue'}
            current={isNow('piece', i)}
            column={column(ready.length + i)}
          />
        ))}

        {/* 3줄: 상태 글자. 이어진 묶음마다 가운데에 한 번 */}
        {!hideSound && segments.map((segment, n) => (
          <div
            key={`s${n}`}
            className="bb-state"
            data-testid={`board-state-${n}`}
            data-label={segment.label}
            data-must-show
            style={{ gridColumn: `${column(segment.first)} / span ${segment.length}`, gridRow: 3 }}
          >
            {segment.label}
          </div>
        ))}

        {caption && !hideSound && (
          <p
            className="bb-caption"
            data-testid="board-caption"
            data-must-show
            style={{ left: captionLeft, width: metrics.cell * cells.length }}
          >
            {caption}
          </p>
        )}
      </div>
    </div>
  );
}

/** 흐름 줄의 칸 하나. 막대는 'start' 에서 둥글게 시작하고 이어진 칸에서는 앞 칸과 맞닿으며, 이어짐이 끝나는 칸에서 둥글게 끝난다 */
function FlowCell({ cell, end, current, column }: { cell: BoardCell; end: boolean; current: boolean; column: number }) {
  return (
    <div
      className="bb-flow"
      data-testid={`board-cell-${cell.index}`}
      data-flow={cell.flow}
      data-marker={cell.marker}
      data-end={cell.flow !== 'none' && end}
      data-current={current}
      style={{ gridColumn: column, gridRow: 2 }}
    >
      {cell.flow !== 'none' && <span className="bb-bar" data-testid={`board-bar-${cell.index}`} />}
      {cell.marker && (
        <svg className="bb-marker" data-testid={`board-marker-${cell.index}`} viewBox="0 0 32 28" aria-hidden="true">
          <path d="M16 2 L30 26 H2 Z" />
        </svg>
      )}
    </div>
  );
}
