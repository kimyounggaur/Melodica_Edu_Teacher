// 확인 화면 (설계서 5.8): 문제 띠(check-question) · 그림(check-visual) · 답(check-answers). 위 줄·아래 줄은 수업 화면과 같다(LessonScreen).
//  · 문제 목록은 차시의 확인 연결(CheckRef)에서 만든다(content/checkItems). 문제 번호·공개 여부·표시한 답은 checkStore 에 있고,
//    그 차시에 머무는 동안 기억한다(다른 활동으로 갔다 와도 그대로, 차시를 새로 열면 처음으로).
//  · 공개 전에는 정답을 암시하는 것이 없다: 그림은 가려져 있고(건반 이름·손 번호·소리 줄), 표시는 선생님이 고른 답뿐이다.
//  · 이 화면에는 useState 가 없다(저장소가 상태를 가진다).
import { useMemo } from 'react';
import { checkItems } from '../../content/checkItems';
import type { Lesson } from '../../content/schema';
import { Region } from '../../stage/Region';
import { nextQuestion, prevQuestion } from '../../state/checkControl';
import { selectMarks, selectRevealed, useCheck } from '../../state/checkStore';
import { useLesson } from '../../state/lessonStore';
import { useSession } from '../../state/sessionStore';
import { AnswerPanel, choicesPlace } from './AnswerPanel';
import { QuestionBand } from './QuestionBand';
import { CheckPicture } from './items/CheckPicture';

export function CheckScreen({ lesson }: { lesson: Lesson }) {
  const pairId = useSession((s) => s.perLesson[lesson.id]?.pairId);
  const items = useMemo(() => checkItems(lesson, { pairId }), [lesson, pairId]);
  const index = useCheck((s) => Math.max(0, Math.min(items.length - 1, s.index)));
  const item = items[index];
  const revealed = useCheck(selectRevealed(item?.key ?? ''));
  const marked = useCheck(selectMarks(item?.key ?? ''));
  // 지도 메모가 열려 있으면 그 자리(check-answers)를 메모가 쓴다(5.11: 다른 영역 위에 뜨지 않는다)
  const memoOpen = useLesson((s) => s.memoOpen);
  if (!item) return null;
  const toggleChoice = (choice: number) => useCheck.getState().toggleMark(item.key, choice, false);
  const toggleKey = (midi: number) => useCheck.getState().toggleMark(item.key, midi, true);
  return (
    <>
      <Region name="check-question" className="ck-card ck-question" data-testid="check-question">
        <QuestionBand lesson={lesson} index={index} total={items.length} prompt={item.prompt} />
      </Region>
      <Region name="check-visual" className="ck-card ck-visual" data-testid="check-visual">
        <CheckPicture item={item} revealed={revealed} marked={marked} onToggleChoice={toggleChoice} onToggleKey={toggleKey} />
      </Region>
      {!memoOpen && (
        <Region name="check-answers" className="ck-card ck-answers" data-tone="now" data-testid="check-answers" data-choices={choicesPlace(item)}>
          <AnswerPanel
            item={item}
            index={index}
            total={items.length}
            revealed={revealed}
            marked={marked}
            onToggleReveal={() => useCheck.getState().toggleReveal(item.key)}
            onToggleChoice={toggleChoice}
            onPrev={prevQuestion}
            onNext={nextQuestion}
          />
        </Region>
      )}
    </>
  );
}
