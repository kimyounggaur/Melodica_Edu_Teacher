// 답 패널 (설계서 5.8): 선택지 · '정답 보기'(주 버튼, 한 화면에 하나) · 공개 뒤의 정답 글과 설명 · '이전 문제'/'다음 문제'.
//  · 넓은 배치는 세로로, 좁은 배치는 위 줄에 선택지 한 줄, 아래 줄에 정답 보기·설명·이동(check.css).
//  · 해당되지 않는 버튼은 흐리게 두지 않고 숨긴다(4.6): 첫 문제의 '이전 문제'와 마지막 문제의 '다음 문제'는 자리만 두고 보이지 않는다.
//  · 정답 글(answer)은 선택지가 정답을 보여 주지 못하는 문제(건반·오선·가리고 묻기)에서만 공개 뒤에 적는다. 말로 답하는 문제는 그림 자리에 크게 적는다.
import type { CheckItem } from '../../content/checkItems';
import { Button } from '../../ui/Button';
import { ChoiceList } from './ChoiceList';

/** 선택지 하나를 고르는 문제인가(그림 자리에 크게 놓는 글 문제는 선택지가 답 패널에 없다) */
export const hasChoices = (item: CheckItem): item is Extract<CheckItem, { choices: readonly string[] }> => 'choices' in item;

/** 그림이 없는 글 문제의 선택지는 그림 자리에 크게(56) 놓는다 */
export const choicesAreBig = (item: CheckItem): boolean => item.kind === 'text' && item.picture === null;

/** 선택지가 놓이는 곳: 답 패널(panel) · 그림 자리에 크게(visual) · 선택지가 없음(none) */
export const choicesPlace = (item: CheckItem): 'panel' | 'visual' | 'none' =>
  !hasChoices(item) ? 'none' : choicesAreBig(item) ? 'visual' : 'panel';

/** 공개 뒤에 답 패널에 정답 글을 적는 문제 */
const showsAnswerLine = (item: CheckItem): boolean => item.kind === 'keyboard' || item.kind === 'staff' || item.kind === 'conceal';

type Props = {
  item: CheckItem;
  index: number;
  total: number;
  revealed: boolean;
  marked: readonly number[];
  onToggleReveal: () => void;
  onToggleChoice: (choice: number) => void;
  onPrev: () => void;
  onNext: () => void;
};

export function AnswerPanel({ item, index, total, revealed, marked, onToggleReveal, onToggleChoice, onPrev, onNext }: Props) {
  const first = index === 0;
  const last = index === total - 1;
  return (
    <>
      {hasChoices(item) && choicesPlace(item) === 'panel' && (
        <ChoiceList choices={item.choices} correct={item.correct} marked={marked} revealed={revealed} onToggle={onToggleChoice} />
      )}
      <Button
        className="ck-reveal"
        tone="primary"
        label={revealed ? '정답 다시 가리기' : '정답 보기'}
        data-testid="reveal"
        data-must-show
        aria-pressed={revealed}
        onClick={onToggleReveal}
      />
      <div className="ck-feedback" data-testid="check-feedback" data-audience="student" data-must-show>
        {revealed && showsAnswerLine(item) && <p className="ck-answer-line" data-testid="check-answer">{`정답: ${item.answer}`}</p>}
        {revealed && item.explanation && <p className="ck-explanation" data-testid="check-explanation">{item.explanation}</p>}
      </div>
      <div className="ck-nav">
        <Button label="이전 문제" data-testid="check-prev" data-hidden={first} tabIndex={first ? -1 : 0} aria-hidden={first} onClick={onPrev} />
        <Button label="다음 문제" data-testid="check-next" data-hidden={last} tabIndex={last ? -1 : 0} aria-hidden={last} onClick={onNext} />
      </div>
    </>
  );
}
