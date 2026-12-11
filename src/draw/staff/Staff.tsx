import { useMemo } from 'react';
import { Glyph } from '../Glyph';
import { Cursor } from './Cursor';
import { FINAL_THICK_WIDTH, FINAL_THIN_OFFSET } from './geometry';
import { layoutStaff, type StaffLayout, type StaffNote, type StaffRest, type StaffScore } from './layout';
import { NameRow } from './NameRow';
import './staff.css';

export type StaffProps = {
  /** 곡(박자표·마디선·쉼표가 있는 연습) 또는 음 지도(음 익히기 차시) */
  score: StaffScore;
  /** 오선 한 칸: 넓은 배치 20, 좁은 배치 16 */
  space: number;
  /** 그림 상자의 크기(무대 단위). 악보 카드의 안쪽 상자이고, 그림은 이 크기 그대로(배율 없이) 그린다 */
  width: number;
  height: number;
  /** 지금 음(곡의 events 번호, 음 지도에서는 음 번호). 없으면 커서가 없다. 쉬는 박의 음 지도는 null */
  currentIndex?: number | null;
  /** 지금 박(0부터). 알려 주면 긴 음의 "계속" 칸이 박마다 차례로 지금이 된다 */
  currentBeat?: number | null;
  hideNames?: boolean;
  label?: string;
};

const INK = 'var(--ink)';

function TimeSignature({ layout }: { layout: StaffLayout }) {
  const t = layout.timeSignature;
  if (!t) return null;
  // 숫자 두 개가 한 묶음의 박자표다: data-symbol은 묶음에 하나만(B7이 박자표 1개로 센다)
  return (
    <g data-symbol="time-signature" data-glyph={`${t.meter}/4`}>
      <Glyph mark={false} name={t.numerator.name} x={t.numerator.x} y={t.numerator.y} space={layout.space} fill={INK} />
      <Glyph mark={false} name={t.denominator.name} x={t.denominator.x} y={t.denominator.y} space={layout.space} fill={INK} />
    </g>
  );
}

function Note({ item, space, current }: { item: StaffNote; space: number; current: boolean }) {
  return (
    <g data-testid={`staff-note-${item.index}`} data-midi={item.midi} data-current={current} data-attack={item.attack} data-tied={item.tiedFrom !== null || undefined}>
      {item.ledgers.map((ledger, i) => (
        <path key={i} className="staff-ledger" d={`M ${ledger.x1} ${ledger.y} H ${ledger.x2}`} />
      ))}
      {item.stem && <path className="staff-stem" d={`M ${item.stem.x} ${item.stem.y1} V ${item.stem.y2}`} />}
      <Glyph name={item.head.name} x={item.head.x} y={item.head.y} space={space} fill={INK} />
      {item.accidental && <Glyph name={item.accidental.name} x={item.accidental.x} y={item.accidental.y} space={space} fill={INK} />}
      {item.dot && <Glyph name={item.dot.name} x={item.dot.x} y={item.dot.y} space={space} fill={INK} />}
    </g>
  );
}

/** 쉼표는 음표와 따로 `staff-rest-{번호}`다: staff-note-* 만 모으는 시험(음 높이 집합)에 섞이지 않는다 */
function Rest({ item, space, current }: { item: StaffRest; space: number; current: boolean }) {
  return (
    <g data-testid={`staff-rest-${item.index}`} data-current={current}>
      <Glyph name={item.glyph.name} x={item.glyph.x} y={item.glyph.y} space={space} fill={INK} />
      {item.dot && <Glyph name={item.dot.name} x={item.dot.x} y={item.dot.y} space={space} fill={INK} />}
    </g>
  );
}

function BarLines({ layout }: { layout: StaffLayout }) {
  const top = layout.lineYs[0];
  const bottom = layout.bottomLineY;
  return (
    <g data-testid="staff-bars">
      {layout.barLines.map((bar) =>
        bar.final ? (
          <g key="final" data-testid="staff-final-bar">
            <path className="staff-bar" d={`M ${bar.x - FINAL_THIN_OFFSET * layout.space} ${top} V ${bottom}`} />
            <path className="staff-bar-thick" style={{ strokeWidth: FINAL_THICK_WIDTH * layout.space }} d={`M ${bar.x - (FINAL_THICK_WIDTH * layout.space) / 2} ${top} V ${bottom}`} />
          </g>
        ) : (
          <path key={bar.x} className="staff-bar" d={`M ${bar.x} ${top} V ${bottom}`} />
        ),
      )}
    </g>
  );
}

/**
 * 악보 한 장 (설계서 5.4): 오선 · 높은음자리표 · 박자표 · 음표와 쉼표 · 붙임줄 · 마디선 · 이름 줄 · 커서.
 * 기호는 모두 SVG path다(글꼴 문자 없음, C3). 배치는 layout.ts의 순수 함수가 정하고, 여기는 그리기만 한다.
 */
export function Staff({ score, space, width, height, currentIndex = null, currentBeat = null, hideNames = false, label = '악보' }: StaffProps) {
  const layout = useMemo(() => layoutStaff(score, { space, width, height }), [score, space, width, height]);
  const current = currentIndex === null ? undefined : layout.items.find((item) => item.index === currentIndex);
  return (
    <svg
      className="staff"
      data-testid="staff"
      data-kind={score.kind}
      role="group"
      aria-label={label}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
    >
      <g data-testid="staff-lines">
        {layout.lineYs.map((y) => (
          <path key={y} className="staff-line" d={`M 0 ${y} H ${width}`} />
        ))}
      </g>
      <BarLines layout={layout} />
      {current && <Cursor item={current} space={space} />}
      <Glyph name={layout.clef.name} x={layout.clef.x} y={layout.clef.y} space={space} fill={INK} />
      <TimeSignature layout={layout} />
      {layout.items.map((item) =>
        item.type === 'note' ? (
          <Note key={item.index} item={item} space={space} current={item.index === currentIndex} />
        ) : (
          <Rest key={item.index} item={item} space={space} current={item.index === currentIndex} />
        ),
      )}
      {layout.ties.map((tie) => (
        <path key={`${tie.fromIndex}-${tie.toIndex}`} className="staff-tie" data-testid={`staff-tie-${tie.fromIndex}-${tie.toIndex}`} d={tie.d} />
      ))}
      <NameRow cells={layout.nameCells} y={layout.nameRowY} currentIndex={currentIndex} currentBeat={currentBeat} hideNames={hideNames} />
    </svg>
  );
}
