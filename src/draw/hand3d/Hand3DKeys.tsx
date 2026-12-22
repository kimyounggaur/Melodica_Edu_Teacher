// 3D 건반 위에 얹는 투명한 건반 버튼. 2D 건반(Keyboard)과 같은 testid·역할·이름·상태를 가진다.
import type { Commands } from '../../input/commands';
import { pointerKeyHandlers } from '../../input/pointer';
import { pitchName } from '../../music/domain';
import type { KeyState } from '../keyboard/Keyboard';
import type { KeyArea } from './useHand3D';

export type Hand3DKeysProps = {
  keys: readonly KeyArea[];
  stateOf: (midi: number) => KeyState;
  range: { low: number; high: number } | null;
  /** 계이름 가리기: 접근성 이름에도 계이름을 쓰지 않는다 */
  conceal: boolean;
  commands: Pick<Commands, 'pressKey' | 'releaseKey'>;
};

export function Hand3DKeys({ keys, stateOf, range, conceal, commands }: Hand3DKeysProps) {
  return (
    <div className="h3-keys" data-testid="keyboard" role="group" aria-label="멜로디카 건반. 건반을 눌러 소리를 낼 수 있어요">
      {keys.map((key) => {
        const state = stateOf(key.midi);
        const outside = range !== null && (key.midi < range.low || key.midi > range.high);
        return (
          <div
            key={key.midi}
            className="h3-key"
            data-key
            data-testid={`key-${key.midi}`}
            data-midi={key.midi}
            data-state={state}
            data-outside-range={outside ? 'true' : undefined}
            role="button"
            aria-label={conceal ? `${key.black ? '검은' : '흰'}건반 ${key.index}` : `${key.name} ${pitchName(key.midi)} 건반`}
            aria-pressed={state === 'pressed'}
            style={{ left: key.x, top: key.y, width: key.width, height: key.height }}
            {...pointerKeyHandlers(key.midi, commands)}
          />
        );
      })}
    </div>
  );
}
