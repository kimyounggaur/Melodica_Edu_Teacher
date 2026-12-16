// 설정 '악기' 탭 (설계서 5.10·6.5): 실제 악기 음역 — 모름 · 직접 고르기(낮은 음, 높은 음).
// 고르면 음역 밖 음이 있을 때 '함께 연주' 전에 알려 준다. 낮은 음이 높은 음보다 높아지지 않게 서로 밀어 주지 않고 막는다.
import { pitchName } from '../../../music/domain';
import { useSettings } from '../../../state/settingsStore';
import { Segmented } from '../../../ui/Segmented';
import { Stepper } from '../Stepper';

/** 멜로디카 32건반(F3~C6)을 처음 값으로 */
const DEFAULT_LOW = 53;
const DEFAULT_HIGH = 84;
const MIN = 36;
const MAX = 96;

export function InstrumentTab() {
  const { instrumentLow: low, instrumentHigh: high } = useSettings();
  const update = useSettings((s) => s.update);
  const known = low !== null && high !== null;
  return (
    <div className="sd-tab">
      <div className="sd-item">
        <h3>실제 악기 음역</h3>
        <Segmented
          aria-label="실제 악기 음역"
          value={known ? 'custom' : 'unknown'}
          onValueChange={(v) => update(v === 'custom' ? { instrumentLow: DEFAULT_LOW, instrumentHigh: DEFAULT_HIGH } : { instrumentLow: null, instrumentHigh: null })}
          options={[{ value: 'unknown', label: '모름', testId: 'range-unknown' }, { value: 'custom', label: '직접 고르기', testId: 'range-custom' }]}
        />
        <p className="sd-help">고르면 음역 밖 음이 있을 때 함께 연주 전에 알려 드려요.</p>
      </div>
      {known && (
        <div className="sd-item">
          <Stepper
            id="range-low" label="낮은 음" display={pitchName(low)} downLabel="내리기" upLabel="올리기"
            downDisabled={low <= MIN} upDisabled={low >= high}
            onDown={() => update({ instrumentLow: low - 1 })} onUp={() => update({ instrumentLow: low + 1 })}
          />
          <Stepper
            id="range-high" label="높은 음" display={pitchName(high)} downLabel="내리기" upLabel="올리기"
            downDisabled={high <= low} upDisabled={high >= MAX}
            onDown={() => update({ instrumentHigh: high - 1 })} onUp={() => update({ instrumentHigh: high + 1 })}
          />
        </div>
      )}
    </div>
  );
}
