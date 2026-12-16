// 글 + 선택지 문제 (Q03 · Q04 · Q07 · Q08 · NQ02~NQ04, 설계서 5.8): 문항에 정해 둔 그림이 있으면 그 그림(숨·박 판 또는 오선),
// 없으면 선택지를 그림 자리에 크게(56) 보여 준다. 선택지는 어느 쪽이든 같은 data-testid(choice-{번호})와 표시 규칙을 쓴다.
import { useMemo } from 'react';
import type { CheckItem } from '../../../content/checkItems';
import type { StaffScore } from '../../../draw/staff/layout';
import { ChoiceList } from '../ChoiceList';
import { BoardItem } from './BoardItem';
import { DrawBox } from './DrawBox';
import { StaffItem } from './StaffItem';

type Props = {
  item: Extract<CheckItem, { kind: 'text' }>;
  revealed: boolean;
  marked: readonly number[];
  onToggleChoice: (choice: number) => void;
};

export function TextItem({ item, revealed, marked, onToggleChoice }: Props) {
  const { picture } = item;
  const score = useMemo<StaffScore | null>(() => (picture?.kind === 'staff' ? { kind: 'piece', piece: picture.piece } : null), [picture]);
  if (!picture) {
    return (
      <DrawBox>
        <ChoiceList big choices={item.choices} correct={item.correct} marked={marked} revealed={revealed} onToggle={onToggleChoice} />
      </DrawBox>
    );
  }
  if (picture.kind === 'board') return <BoardItem piece={picture.piece} />;
  return score ? <StaffItem score={score} hideNames={picture.hideNames} label="악보" /> : null;
}
