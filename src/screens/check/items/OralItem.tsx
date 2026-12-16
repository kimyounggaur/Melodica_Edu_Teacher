// 말로 답하는 문제 (NQ01, 설계서 5.8): 그림이 없다. 학생들이 말로 답하고, 공개하면 정답 글이 그림 자리에 크게 나온다.
import type { CheckItem } from '../../../content/checkItems';
import { DrawBox } from './DrawBox';

type Props = { item: Extract<CheckItem, { kind: 'oral' }>; revealed: boolean };

export function OralItem({ item, revealed }: Props) {
  return (
    <DrawBox className="ck-visual-center">
      {revealed ? (
        <p className="ck-oral-answer" data-testid="oral-answer" data-audience="student" data-must-show>{item.answer}</p>
      ) : (
        <p className="ck-oral-hint" data-testid="oral-hint">말로 답해 보세요</p>
      )}
    </DrawBox>
  );
}
