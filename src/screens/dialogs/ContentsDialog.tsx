// 목차 대화상자 (설계서 5.9): 단원 카드 배치(LessonGrid)를 대화상자 안에서 쓴다. 맨 위에 '첫 화면으로'(수업 화면에서 시작 화면으로 돌아가는 길)가 있다.
// 차시 버튼마다 작은 글자: "지금"(지금 연 차시) · "확인 n문항" · "관찰 n/5"(기록한 항목 수).
// 열면 재생은 이미 일시정지돼 있다(위 줄 '목차' 버튼이 연다). 차시를 누르면 재생을 멈추고 대화상자를 닫고 그 차시를 '보기'로 연다.
import { useMemo } from 'react';
import { House } from 'lucide-react';
import { checkItems } from '../../content/checkItems';
import { lessonById, type LessonId } from '../../content';
import { OBSERVATION_ITEMS } from '../../content/observations';
import { useStage } from '../../stage/stageContext';
import { useLesson } from '../../state/lessonStore';
import { observationKey, useObservations } from '../../state/observationStore';
import { goToStart, openLesson } from '../../state/playbackControl';
import { useSession } from '../../state/sessionStore';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { LessonGrid } from '../start/LessonGrid';

const ALL = Array.from({ length: 12 }, (_, i) => `L${String(i + 1).padStart(2, '0')}` as LessonId);

export function ContentsDialog() {
  const open = useLesson((s) => s.dialog === 'contents');
  const { layout } = useStage();
  const current = useSession((s) => s.lessonId);
  const items = useObservations((s) => s.items);
  const questionCounts = useMemo(() => new Map(ALL.map((id) => [id, checkItems(lessonById(id)).length])), []);

  const note = (id: LessonId): string => {
    const parts: string[] = [];
    if (id === current) parts.push('지금');
    const questions = questionCounts.get(id) ?? 0;
    if (questions > 0) parts.push(`확인 ${questions}문항`);
    const seen = OBSERVATION_ITEMS.filter((label) => (items[observationKey(id, label)] ?? '미확인') !== '미확인').length;
    parts.push(`관찰 ${seen}/${OBSERVATION_ITEMS.length}`);
    return parts.join(' · ');
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && useLesson.getState().closeDialog()} title="목차" testId="contents-dialog">
      <div className="cd-home">
        <Button label="첫 화면으로" icon={House} data-testid="contents-home" onClick={goToStart} />
        <p>지금 하던 차시는 그대로 저장돼 있어요</p>
      </div>
      <LessonGrid className="st-in-dialog" columns={layout === 'wide' ? 3 : 2} lastId={null} extra={note} onPick={openLesson} />
    </Dialog>
  );
}
