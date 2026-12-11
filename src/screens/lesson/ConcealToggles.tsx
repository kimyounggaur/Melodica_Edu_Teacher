// 가리기 토글 셋 (설계서 4.6·5.6): 계이름 가리기 · 손 번호 가리기 · 손 그림 숨기기.
// 켜면 가려지는 글자라서 기본(보임)은 꺼짐이다. 저장하는 값은 settings 의 showNames·showFingers·showHand(보임)이고, 차시를 바꿔도 유지된다.
// 해당 없는 차시에서는 숨긴다(1차시: 손 번호·손 그림, 숨 차시: 셋 다). 넓은 배치에서는 지금 패널, 좁은 배치에서는 건반 카드 머리말에 놓인다.
import type { Lesson } from '../../content';
import { useSettings } from '../../state/settingsStore';
import { cx } from '../../ui/cx';
import { Toggle } from '../../ui/Toggle';
import { togglesOf } from './lessonView';

export function ConcealToggles({ lesson, className }: { lesson: Lesson; className?: string }) {
  const showNames = useSettings((s) => s.showNames);
  const showFingers = useSettings((s) => s.showFingers);
  const showHand = useSettings((s) => s.showHand);
  const update = useSettings((s) => s.update);
  const has = togglesOf(lesson);
  if (!has.names && !has.fingers && !has.hand) return null;
  return (
    <div role="group" aria-label="가리기" className={cx('lc-toggles', className)}>
      {has.names && <Toggle label="계이름 가리기" checked={!showNames} data-testid="toggle-names" onCheckedChange={(on) => update({ showNames: !on })} />}
      {has.fingers && <Toggle label="손 번호 가리기" checked={!showFingers} data-testid="toggle-fingers" onCheckedChange={(on) => update({ showFingers: !on })} />}
      {has.hand && <Toggle label="손 그림 숨기기" checked={!showHand} data-testid="toggle-hand" onCheckedChange={(on) => update({ showHand: !on })} />}
    </div>
  );
}
