// 음 쌍 바꾸기 (설계서 5.4·5.7): 두 음 연결 차시(8차시)의 악보 카드 머리말 "음 쌍: 도 ↔ 레 ▾".
// 누르면 7쌍이 펼쳐진다. 앞 4쌍은 도 자리, 뒤 3쌍은 파 자리이고 쌍을 고르면 손이 그 자리로 옮겨 가므로, 손자리별로 묶어 보여 준다.
// 고르면 재생을 멈추고(정지 후 적용) 손이 쌍의 손자리로 옮겨 가며 악보가 새 쌍으로 바뀐다. 마지막 쌍은 차시별로 저장한다(choosePractice).
// 쌍의 목록은 수업 내용의 연습(pair-* 곡 7개)이다 — 여기서 쌍을 만들지 않는다.
import { useMemo, useState } from 'react';
import { currentPiece } from '../../content';
import type { Position } from '../../music/domain';
import { choosePractice } from '../../state/lessonChoice';
import { Popover } from '../../ui/Popover';
import { HeaderChip } from './HeaderChip';
import type { LessonView } from './lessonView';

/** 손자리의 이름 */
export const POSITION_NAME: Record<Position, string> = { 'c-position': '도 자리', 'f-position': '파 자리' };

type PairItem = { pieceId: string; label: string };
type PairGroup = { position: Position; items: PairItem[] };

/** 이 차시의 연습(쌍)을 시작 손자리별로 묶는다: 연습 목록의 차례를 지키고, 같은 손자리가 이어지면 한 묶음이다 */
function groupsOf(view: LessonView): PairGroup[] {
  const groups: PairGroup[] = [];
  for (const item of view.lesson.practice) {
    const position = currentPiece(view.lesson, { pairId: item.pieceId }).initialPositionId;
    const last = groups[groups.length - 1];
    if (last && last.position === position) last.items.push({ pieceId: item.pieceId, label: item.label });
    else groups.push({ position, items: [{ pieceId: item.pieceId, label: item.label }] });
  }
  return groups;
}

export function PairPopover({ view }: { view: LessonView }) {
  const [open, setOpen] = useState(false);
  const { lesson, piece } = view;
  const groups = useMemo(() => groupsOf(view), [view]);
  return (
    <Popover
      label={`음 쌍: ${piece.title}`}
      open={open}
      onOpenChange={setOpen}
      align="start"
      triggerTestId="pair-picker"
      contentTestId="pairs-popover"
      triggerClassName="pp-trigger"
    >
      <div role="group" aria-label="음 쌍 고르기" className="pp-groups" data-testid="pairs-list">
        {groups.map((group) => (
          <div key={group.position} role="group" aria-label={POSITION_NAME[group.position]} className="pp-group" data-testid={`pairs-group-${group.position}`}>
            <span className="pp-caption" data-testid={`pairs-caption-${group.position}`}>{POSITION_NAME[group.position]}</span>
            {group.items.map((item) => (
              <HeaderChip
                key={item.pieceId}
                className="pp-item"
                label={item.label}
                selected={item.pieceId === piece.id}
                data-testid={`pair-${item.pieceId}`}
                onClick={() => {
                  choosePractice(lesson.id, item.pieceId);
                  setOpen(false);
                }}
              />
            ))}
          </div>
        ))}
      </div>
    </Popover>
  );
}
