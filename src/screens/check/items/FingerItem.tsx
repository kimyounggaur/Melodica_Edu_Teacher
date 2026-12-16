// 손 번호 문제 (Q02 · Q06, 설계서 5.8). 답은 선택지(손 1~5)에서 고른다.
//  · Q02: 손만 보여 준다. 가운데손가락이 눌린 모양으로 강조되고 손끝 번호표의 숫자는 가려져 있다(원은 남는다).
//  · Q06: 건반 + 파 자리 손. 높은 도가 강조되고 번호가 가려져 있다.
// 공개하면 손끝 번호표에 숫자가 나온다. 어느 손가락을 강조하는지·번호는 모두 문항 데이터(finger)에서 온다.
import { HandLayer } from '../../../draw/hand/HandLayer';
import { KEY_UNIT, fingerMidis } from '../../../draw/hand/RightHandRig';
import { keyLayout } from '../../../draw/keyboard/keyGeometry';
import type { CheckItem } from '../../../content/checkItems';
import { useReducedMotion } from '../../../state/useReducedMotion';
import { DrawBox, useDrawing } from './DrawBox';
import { HAND_KEYS, HandKeyboard } from './HandKeyboard';

type Props = { item: Extract<CheckItem, { kind: 'finger' }>; revealed: boolean };

/** 손 그림 좌표에서 손이 차지하는 곳(손가락 끝의 번호표 ~ 손목): 왼쪽 여백 30 · 폭 700 · 위 200 · 높이 640 */
const HAND_BOX = { left: 30, width: 700, top: 200, height: 640 } as const;
const LAYOUT = keyLayout(HAND_KEYS.low, HAND_KEYS.high);

function HandOnly({ item, revealed }: Props) {
  const { box } = useDrawing();
  const reduced = useReducedMotion();
  // 손 그림은 첫 손가락이 놓이는 건반의 가운데에서 KEY_UNIT 의 절반 왼쪽이 왼쪽 끝이다(RightHandRig)
  const first = LAYOUT.whites.find((key) => key.midi === fingerMidis(item.position)[0]);
  if (!first) return null;
  const origin = first.center - KEY_UNIT / 2;
  const scale = Math.min(box.width / HAND_BOX.width, box.height / HAND_BOX.height);
  return (
    <DrawBox className="ck-hand-only">
      <svg
        viewBox={`${origin + HAND_BOX.left} ${HAND_BOX.top} ${HAND_BOX.width} ${HAND_BOX.height}`}
        role="img"
        aria-label="오른손 그림"
        data-testid="hand-only"
      >
        <HandLayer position={item.position} resting={item.emphasis} layout={LAYOUT} scale={scale} hideNumbers={!revealed} reducedMotion={reduced} />
      </svg>
    </DrawBox>
  );
}

export function FingerItem({ item, revealed }: Props) {
  if (!item.withKeys) return <HandOnly item={item} revealed={revealed} />;
  return <HandKeyboard position={item.position} emphasis={item.emphasis} concealNames={false} hideNumbers={!revealed} />;
}
