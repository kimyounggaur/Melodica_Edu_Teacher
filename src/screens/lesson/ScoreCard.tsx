// 악보 카드 (설계서 5.4): 머리말(교사용 22, 넓은 배치 44 · 좁은 배치 40) + 악보.
//  · 음 익히기 차시는 음 지도(그 차시의 음을 온음표로 나란히), 그 밖은 지금 연습의 악보.
//  · 머리말은 지금 연습의 이름·박자·빠르기. 연습 고르기·음 쌍 바꾸기·구간 칩은 차시 유형별 화면(N5)이 이 머리말 오른쪽에 더한다.
//  · 계이름 가리기가 켜지면 이름 칸은 빈 둥근 상자가 된다. 악보 그림은 배율 없이 오선 한 칸 20(좁은 배치 16)으로 그린다.
import { useMemo } from 'react';
import { Staff } from '../../draw/staff/Staff';
import type { StaffScore } from '../../draw/staff/layout';
import { Region } from '../../stage/Region';
import { regionRect } from '../../stage/regions';
import { useStage } from '../../stage/stageContext';
import { useSettings } from '../../state/settingsStore';
import type { LessonView } from './lessonView';

/** 머리말 높이와 오선 한 칸 (4.2·4.3) */
const HEAD = { wide: 44, narrow: 40 } as const;
const SPACE = { wide: 20, narrow: 16 } as const;
/** 악보 그림의 왼쪽·오른쪽 여백 */
const SIDE = 24;

export function ScoreCard({ view }: { view: LessonView }) {
  const { width, layout } = useStage();
  const bpm = useSettings((s) => s.bpm);
  const showNames = useSettings((s) => s.showNames);
  const card = regionRect('score', width, layout);
  const { lesson, piece } = view;
  const score = useMemo<StaffScore>(
    () => (view.scoreKind === 'map' ? { kind: 'map', notes: lesson.notes } : { kind: 'piece', piece }),
    [view.scoreKind, lesson.notes, piece],
  );
  if (!card) return null;
  const head = HEAD[layout];
  // 음 지도에서는 고른 음을 지금 음으로 강조한다. 곡은 재생이 정하므로(N4-4) 가만히 있을 때는 커서가 없다.
  const current = view.scoreKind === 'map' ? view.noteIndex : null;
  return (
    <Region name="score" className="lc-card sc-card">
      <div className="sc-head" data-testid="score-header" style={{ height: head }}>
        <span className="sc-title">{`${piece.title} · ${piece.meter}/4 · 빠르기 ${bpm}`}</span>
      </div>
      <div className="sc-staff" style={{ left: SIDE, top: head }}>
        <Staff
          score={score}
          space={SPACE[layout]}
          width={card.width - 2 * SIDE}
          height={card.height - head}
          currentIndex={current}
          hideNames={!showNames}
          label={view.scoreKind === 'map' ? '음 지도' : '악보'}
        />
      </div>
    </Region>
  );
}
