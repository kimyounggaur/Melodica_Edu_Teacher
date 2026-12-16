// 문제 띠 (설계서 5.8): 진행 줄(교사용 22: "확인 2 / 3 · 7차시")과 문제 글(학생용 50).
// 문제 글은 `data-must-show` 라서 잘리면 시험이 잡는다. 자리는 영역(check-question)이 정한다.
import type { Lesson } from '../../content/schema';

type Props = { lesson: Lesson; index: number; total: number; prompt: string };

export function QuestionBand({ lesson, index, total, prompt }: Props) {
  return (
    <>
      <p className="ck-progress" data-testid="check-progress">{`확인 ${index + 1} / ${total} · ${lesson.number}차시`}</p>
      <p className="ck-prompt" data-testid="check-prompt" data-audience="student" data-must-show>{prompt}</p>
    </>
  );
}
