import { CURSOR_RADIUS, START_MARK_RADIUS } from './geometry';
import type { StaffItem } from './layout';

/** 쉼표 주위 테두리가 쉼표 상자에서 벗어나는 만큼(칸) */
const REST_PAD = 0.5;

/**
 * 악보의 커서 (설계서 5.4): 지금 음의 머리에 `key-now` 색 원. 쉼에서는 쉼표 주위에 테두리를 둔다.
 * 소리를 새로 내는 음에는 바깥 고리(시작 표시)가 하나 더 붙는다. 붙임줄로 이어진 뒤쪽 음에는 고리가 없다 —
 * 커서가 옮겨 가도 새 시작 표시를 만들지 않는다. 글자 없이 모양만이라 data-audience가 필요 없다.
 */
export function Cursor({ item, space }: { item: StaffItem; space: number }) {
  if (item.type === 'rest') {
    const box = item.glyph.box;
    const pad = REST_PAD * space;
    return (
      <g data-testid="staff-cursor" data-kind="rest" data-index={item.index}>
        <rect className="staff-cursor-rest" x={box.x - pad} y={box.y - pad} width={box.width + 2 * pad} height={box.height + 2 * pad} rx={pad} />
      </g>
    );
  }
  return (
    <g data-testid="staff-cursor" data-kind="note" data-index={item.index} data-attack={item.attack}>
      <circle className="staff-cursor-disc" cx={item.cx} cy={item.y} r={CURSOR_RADIUS * space} />
      {item.attack && <circle className="staff-start-mark" data-testid="staff-start-mark" cx={item.cx} cy={item.y} r={START_MARK_RADIUS * space} />}
    </g>
  );
}
