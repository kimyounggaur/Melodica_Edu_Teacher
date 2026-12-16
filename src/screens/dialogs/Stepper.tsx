// 값 올리고 내리기 (설정의 음량·박자 소리·화면 늦추기·악기 음역). 끌기 없이 버튼만 쓴다(마우스 우선, 설계서 6.4).
// 줄마다: 이름 · [내리기] 값 [올리기]. 버튼 글자는 항목마다 정한다(예: "작게"/"크게").
import { Button } from '../../ui/Button';

type Props = {
  label: string;
  /** 지금 값을 사람이 읽는 글로 */
  display: string;
  downLabel: string;
  upLabel: string;
  onDown: () => void;
  onUp: () => void;
  downDisabled?: boolean;
  upDisabled?: boolean;
  /** 테스트 이름 앞부분: `${id}-down` · `${id}-up` · `${id}-value` */
  id: string;
};

export function Stepper({ label, display, downLabel, upLabel, onDown, onUp, downDisabled, upDisabled, id }: Props) {
  return (
    <div className="sd-row" role="group" aria-label={label}>
      <span className="sd-row-label">{label}</span>
      <Button label={downLabel} data-testid={`${id}-down`} disabled={downDisabled} onClick={onDown} />
      <span className="sd-value" data-testid={`${id}-value`} aria-live="polite">{display}</span>
      <Button label={upLabel} data-testid={`${id}-up`} disabled={upDisabled} onClick={onUp} />
    </div>
  );
}
