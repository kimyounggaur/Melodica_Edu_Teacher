// 차시 고르기 시트 (설계서 5.1): 첫 화면의 '다른 차시 고르기'가 여는 대화상자. 12개 차시를 타일로 보이고, 누르면 바로 그 차시로 시작한다.
// 타일 한 장: 차시 번호 · (지난번/다음 표시) · 단원 번호 · 차시 이름 · 단원 이름. 넓은 배치 4열×3줄, 좁은 배치 3열×4줄.
// 목차 대화상자(수업 중)는 단원별 카드(LessonGrid)를 그대로 쓴다 — 거기에는 확인 문항 수·관찰 기록이 함께 보여야 해서다.
import { content, type LessonId } from '../../content';
import { useStage } from '../../stage/stageContext';
import { Dialog } from '../../ui/Dialog';
import { nextLessonId } from './startModel';
import { TitleText } from './TitleText';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 지난번에 한 차시(저장된 것이 없으면 null: 표시도 '다음'도 붙이지 않는다) */
  lastId: LessonId | null;
  onPick: (id: LessonId) => void;
};

export function LessonSheet({ open, onOpenChange, lastId, onPick }: Props) {
  const { layout } = useStage();
  const columns = layout === 'wide' ? 4 : 3;
  const nextId = lastId ? nextLessonId(lastId) : null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="차시 고르기" testId="lesson-sheet">
      <p className="st-sheet-sub">누르면 바로 그 차시로 시작해요</p>
      <div className="st-tiles" data-columns={columns} data-testid="lesson-grid">
        {content.lessons.map((lesson) => {
          const unitIndex = content.units.findIndex((u) => u.id === lesson.unitId);
          const unit = content.units[unitIndex];
          const isLast = lesson.id === lastId;
          const isNext = lesson.id === nextId;
          return (
            <button
              key={lesson.id}
              type="button"
              className="ui-ctl st-tile"
              data-testid={`lesson-${lesson.id}`}
              data-last={isLast ? 'true' : undefined}
              data-next={isNext ? 'true' : undefined}
              onClick={() => onPick(lesson.id)}
            >
              <span className="st-tile-top">
                <span className="st-tile-no">{lesson.number}<span className="sr-only">차시</span></span>
                {(isLast || isNext) && <span className="st-tile-tag">{isLast ? '지난번' : '다음'}</span>}
                <span className="st-tile-unit" data-odd={unitIndex % 2 === 0 ? 'true' : undefined}>{`${unitIndex + 1}단원`}</span>
              </span>
              <span className="st-tile-title"><TitleText text={lesson.title} /></span>
              <span className="st-tile-cap">{unit?.title}</span>
            </button>
          );
        })}
      </div>
    </Dialog>
  );
}
