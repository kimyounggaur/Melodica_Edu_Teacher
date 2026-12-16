// 차시 고르기 (설계서 5.1·5.9): 단원 카드마다 그 단원의 차시 버튼. 시작 화면과 목차 대화상자가 함께 쓴다.
// 마지막 차시에는 "지난번" 표시를 붙인다. 단원 이름 26 · 차시 버튼 24(두 줄까지).
import type { CSSProperties } from 'react';
import { content, type LessonId } from '../../content';
import { cx } from '../../ui/cx';

type Props = {
  columns: 2 | 3;
  /** 지난번에 연 차시(없으면 표시 없음) */
  lastId: LessonId | null;
  onPick: (id: LessonId) => void;
  /** 차시 버튼 아래에 덧붙일 글(목차의 "지금"·"확인 n문항"·"관찰 n/5") */
  extra?: (id: LessonId) => string | null;
  className?: string;
  style?: CSSProperties;
};

export function LessonGrid({ columns, lastId, onPick, extra, className, style }: Props) {
  return (
    <div className={cx('st-grid', className)} style={style} data-columns={columns} data-testid="lesson-grid">
      {content.units.map((unit, i) => (
        <section key={unit.id} className="st-unit" aria-label={`${i + 1}단원 ${unit.title}`}>
          <h2 className="st-unit-name">{`${i + 1}단원 ${unit.title}`}</h2>
          {unit.lessons.map((id) => {
            const lesson = content.lessons.find((l) => l.id === id);
            if (!lesson) return null;
            const note = extra?.(id) ?? null;
            return (
              <button key={id} type="button" className="st-lesson" data-testid={`lesson-${id}`} data-last={id === lastId ? 'true' : undefined} onClick={() => onPick(id)}>
                <span className="st-lesson-text">{`${lesson.number}차시 · ${lesson.shortTitle}`}</span>
                {id === lastId && <span className="st-lesson-tag">지난번</span>}
                {note && <span className="st-lesson-note">{note}</span>}
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}
