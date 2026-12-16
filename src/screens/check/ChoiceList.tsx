// 선택지 (설계서 5.8 "공개와 표시"): 누르면 "고른 답" 표시(선생님이 학생들이 고른 답을 표시한다), 다시 누르면 지운다.
// 정답을 공개하면 정답은 "✓ 정답", 정답이 아닌데 고른 답은 "고른 답". 색(테두리)만으로 알리지 않고 늘 글자가 같이 간다.
// 공개 전에는 data-result 가 none 이나 chosen 뿐이고, 접근성 이름에도 정답이 없다(버튼 글자 = 선택지 글자).
import { Check } from 'lucide-react';
import type { CSSProperties } from 'react';
import { PartIcon } from '../../ui/PartIcon';
import { CHOSEN_TEXT, CORRECT_TEXT, resultOf } from './checkModel';

type Props = {
  choices: readonly string[];
  correct: number;
  /** 선생님이 "고른 답"으로 표시한 선택지 번호 */
  marked: readonly number[];
  revealed: boolean;
  onToggle: (index: number) => void;
  /** 그림 자리에 크게(56) 놓는 선택지인가 */
  big?: boolean;
};

export function ChoiceList({ choices, correct, marked, revealed, onToggle, big = false }: Props) {
  const style = { '--ck-count': choices.length } as CSSProperties;
  return (
    <div className={big ? 'ck-big' : 'ck-choices'} data-count={choices.length} data-testid={big ? 'choices-big' : 'choices'} role="group" aria-label="선택지" style={style}>
      {choices.map((text, index) => {
        const chosen = marked.includes(index);
        const result = resultOf(index === correct, chosen, revealed);
        const answer = result === 'correct' || result === 'chosen-correct';
        return (
          <button
            key={text}
            type="button"
            className="ck-choice"
            data-testid={`choice-${index}`}
            data-result={result}
            data-audience="student"
            aria-pressed={chosen}
            onClick={() => onToggle(index)}
          >
            <span className="ck-choice-text">{text}</span>
            <span className="ck-choice-mark">
              {answer && (
                <span className="ck-tag-correct" data-audience="teacher">
                  <PartIcon icon={Check} size={26} />
                  {CORRECT_TEXT}
                </span>
              )}
              {(result === 'chosen' || result === 'chosen-wrong') && CHOSEN_TEXT}
            </span>
          </button>
        );
      })}
    </div>
  );
}
