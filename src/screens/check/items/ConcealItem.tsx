// 가리고 묻기 (문항이 없는 차시, 자동, 설계서 5.8): 건반 + 손, 묻는 음을 강조하고 계이름 또는 손 번호를 가린다. 말로 답하고, 공개하면 보인다.
// 묻는 음·손자리는 checkItems 가 차시의 음에서 만든다(문항 데이터를 새로 지어내지 않는다).
import type { CheckItem } from '../../../content/checkItems';
import { HandKeyboard } from './HandKeyboard';

type Props = { item: Extract<CheckItem, { kind: 'conceal' }>; revealed: boolean };

export function ConcealItem({ item, revealed }: Props) {
  return (
    <HandKeyboard
      position={item.position}
      emphasis={item.midi}
      concealNames={item.target === 'names' && !revealed}
      hideNumbers={item.target === 'fingers' && !revealed}
    />
  );
}
