// 설정 '소리' 탭 (설계서 5.10): 음량(0~0.6, 0.05 단위) + '들어 보기'(도 1박) · 박자 소리 크기(0~1) · 화면 늦추기(0~300ms).
// 예비박·반복·박자 소리·시범음 켜고 끄기는 아래 줄 '빠르기'에만 있다(같은 기능을 두 곳에 두지 않는다).
import { lessonCommands } from '../../../state/lessonInput';
import { useSettings } from '../../../state/settingsStore';
import { wakeOrNotify } from '../../../state/playbackControl';
import { Button } from '../../../ui/Button';
import { Stepper } from '../Stepper';

const PREVIEW_SOURCE = 'settings-preview';
const C4 = 60;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** 부동소수 오차 없이 한 자리 단위로 맞춘다 */
const round = (v: number, step: number) => Number((Math.round(v / step) * step).toFixed(2));
const percent = (v: number) => `${Math.round(v * 100)}%`;
/** 음량은 0.05 단위 12칸 */
const steps = (v: number) => `${Math.round(v / 0.05)} / 12`;

/** 음량 확인: 도(C4)를 한 박(지금 빠르기) 동안 낸다 */
async function listen(): Promise<void> {
  await wakeOrNotify();
  const commands = lessonCommands();
  commands.pressKey(C4, PREVIEW_SOURCE);
  window.setTimeout(() => commands.releaseKey(PREVIEW_SOURCE), 60_000 / useSettings.getState().bpm);
}

export function SoundTab() {
  const { volume, beatVolume, latencyMs } = useSettings();
  const update = useSettings((s) => s.update);
  return (
    <div className="sd-tab">
      <div className="sd-item">
        <Stepper
          id="volume" label="음량" display={steps(volume)} downLabel="작게" upLabel="크게"
          downDisabled={volume <= 0} upDisabled={volume >= 0.6}
          onDown={() => update({ volume: clamp(round(volume - 0.05, 0.05), 0, 0.6) })}
          onUp={() => update({ volume: clamp(round(volume + 0.05, 0.05), 0, 0.6) })}
        />
        <Button label="들어 보기" data-testid="volume-listen" onClick={() => void listen()} />
      </div>
      <div className="sd-item">
        <Stepper
          id="beat-volume" label="박자 소리 크기" display={percent(beatVolume)} downLabel="작게" upLabel="크게"
          downDisabled={beatVolume <= 0} upDisabled={beatVolume >= 1}
          onDown={() => update({ beatVolume: clamp(round(beatVolume - 0.1, 0.1), 0, 1) })}
          onUp={() => update({ beatVolume: clamp(round(beatVolume + 0.1, 0.1), 0, 1) })}
        />
      </div>
      <div className="sd-item">
        <Stepper
          id="latency" label="화면 늦추기" display={`${latencyMs}ms`} downLabel="줄이기" upLabel="늘리기"
          downDisabled={latencyMs <= 0} upDisabled={latencyMs >= 300}
          onDown={() => update({ latencyMs: clamp(latencyMs - 10, 0, 300) })}
          onUp={() => update({ latencyMs: clamp(latencyMs + 10, 0, 300) })}
        />
        <p className="sd-help">블루투스 스피커처럼 소리가 늦게 나면 키우세요.</p>
      </div>
      <p className="sd-help">예비박·반복·박자 소리·함께 연주 시범음은 아래 줄 '빠르기'에서 바꿉니다. 학습용 합성음입니다.</p>
    </div>
  );
}
