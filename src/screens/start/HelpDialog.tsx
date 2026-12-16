// 사용 안내 (설계서 5.12): 2.0 동작에 맞춘 네 단계와 그림 2장(대체 글 포함).
import { Dialog } from '../../ui/Dialog';

const BASE = import.meta.env.BASE_URL;
const STEPS = [
  "'수업 시작'을 누르면 소리가 준비되고 지난번 차시가 열려요.",
  '활동 버튼(보기 · 손연습 · 시범 듣기 · 함께 연주 · 확인)을 한 번 누르면 바로 시작해요. 같은 버튼을 다시 누르면 일시정지, 한 번 더 누르면 그 마디 처음부터예요.',
  '숫자키 1=도, 2=레 … 8=높은 도. Shift를 함께 누르면 한 옥타브 위예요. 손가락 번호와는 다른 뜻이에요.',
  '0 또는 정지 버튼은 모든 소리를 멈춰요. 쉬고, 반복하고, 천천히.',
] as const;

type Props = { open: boolean; onOpenChange: (open: boolean) => void };

export function HelpDialog({ open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="사용 안내" testId="help-dialog">
      <ol className="st-help-steps">
        {STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="st-help-pictures">
        <figure>
          <img src={`${BASE}illustrations/04_fingers.svg`} alt="오른손 엄지부터 새끼손가락까지 손 1~5" />
          <figcaption>오른손 엄지부터 새끼손가락까지 손 1~5</figcaption>
        </figure>
        <figure>
          <img src={`${BASE}illustrations/05_posture.svg`} alt="편안한 손모양 참고 도식" />
          <figcaption>편안한 손모양 참고 도식</figcaption>
        </figure>
      </div>
      <p>오른손 기준 · 고정도법 · 학습용 합성음. 호흡이 불편하면 연주를 멈추고 편히 쉬세요.</p>
    </Dialog>
  );
}
