// 문제 종류(kind)마다 그림 자리의 그림을 고른다. 건반·손·오선·판·큰 선택지를 모두 같은 그림 상자(DrawBox)에 놓는다.
import { useMemo } from 'react';
import type { CheckItem } from '../../../content/checkItems';
import type { StaffScore } from '../../../draw/staff/layout';
import { BoardItem } from './BoardItem';
import { CountItem } from './CountItem';
import { ConcealItem } from './ConcealItem';
import { FingerItem } from './FingerItem';
import { KeyboardItem } from './KeyboardItem';
import { OralItem } from './OralItem';
import { StaffItem } from './StaffItem';
import { TextItem } from './TextItem';

type Props = {
  item: CheckItem;
  revealed: boolean;
  marked: readonly number[];
  onToggleChoice: (choice: number) => void;
  onToggleKey: (midi: number) => void;
};

export function CheckPicture({ item, revealed, marked, onToggleChoice, onToggleKey }: Props) {
  const mapScore = useMemo<StaffScore | null>(() => (item.kind === 'staff' ? { kind: 'map', notes: item.notes } : null), [item]);
  switch (item.kind) {
    case 'keyboard':
      return <KeyboardItem item={item} revealed={revealed} marked={marked} onToggleKey={onToggleKey} />;
    case 'finger':
      return <FingerItem item={item} revealed={revealed} />;
    case 'staff':
      return mapScore ? <StaffItem score={mapScore} hideNames={!revealed} label="음 지도" /> : null;
    case 'text':
      return <TextItem item={item} revealed={revealed} marked={marked} onToggleChoice={onToggleChoice} />;
    case 'oral':
      return <OralItem item={item} revealed={revealed} />;
    case 'conceal':
      return <ConcealItem item={item} revealed={revealed} />;
    case 'count':
      return <CountItem piece={item.piece} revealed={revealed} />;
  }
}
