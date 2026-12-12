// 악보 카드 (설계서 5.4): 머리말(교사용 22, 넓은 배치 44 · 좁은 배치 40) + 악보.
//  · 음 익히기 차시는 음 지도(그 차시의 음을 온음표로 나란히), 그 밖은 지금 연습의 악보.
//  · 머리말은 지금 연습의 이름·박자·빠르기. 연습 고르기·음 쌍 바꾸기는 차시 유형별 화면(lesson-kinds, N5)이 이 머리말 이름 오른쪽에 더한다(구간 칩은 N5-5).
//  · 계이름 가리기 토글이 없는 차시(숨 차시)는 가리기 설정이 남아 있어도 이름을 보인다 — 켜진 채로 풀 수 없게 되는 일을 막는다.
//  · 계이름 가리기가 켜지면 이름 칸은 빈 둥근 상자가 된다. 악보 그림은 배율 없이 오선 한 칸 20(좁은 배치 16)으로 그린다.
//  · 커서는 재생 값(useShown) 하나에서 온다: 건반·손·큰 계이름과 같은 순간의 같은 음을 가리킨다(N4-4).
import { useMemo } from 'react';
import { Staff } from '../../draw/staff/Staff';
import type { StaffScore } from '../../draw/staff/layout';
import { kindScreenOf } from '../../lesson-kinds';
import { Region } from '../../stage/Region';
import { regionRect } from '../../stage/regions';
import { useStage } from '../../stage/stageContext';
import { useSettings } from '../../state/settingsStore';
import { togglesOf, type LessonView } from './lessonView';
import { useShown } from './useShown';

/** 머리말 높이와 오선 한 칸 (4.2·4.3) */
const HEAD = { wide: 44, narrow: 40 } as const;
const SPACE = { wide: 20, narrow: 16 } as const;
/** 악보 그림의 왼쪽·오른쪽 여백 */
const SIDE = 24;

export function ScoreCard({ view }: { view: LessonView }) {
  const { width, layout } = useStage();
  const bpm = useSettings((s) => s.bpm);
  const showNames = useSettings((s) => s.showNames);
  const shown = useShown(view);
  const card = regionRect('score', width, layout);
  const { lesson, piece } = view;
  const { ScoreControls } = kindScreenOf(lesson.kind);
  const score = useMemo<StaffScore>(
    () => (view.scoreKind === 'map' ? { kind: 'map', notes: lesson.notes } : { kind: 'piece', piece }),
    [view.scoreKind, lesson.notes, piece],
  );
  if (!card) return null;
  const head = HEAD[layout];
  // 커서(5.4): 곡은 재생이 정한 지금 사건(쉼표 포함)과 지금 박, 가만히 있을 때는 없다. 음 지도는 고른 음에 서고 쉬는 박에는 꺼진다.
  const { index, beat } = shown.cursor;
  return (
    <Region name="score" className="lc-card sc-card">
      <div className="sc-head" data-testid="score-header" style={{ height: head }}>
        <span className="sc-title" data-testid="score-title">{`${piece.title} · ${piece.meter}/4 · 빠르기 ${bpm}`}</span>
        {ScoreControls && (
          <div className="sc-actions">
            <ScoreControls view={view} />
          </div>
        )}
      </div>
      <div className="sc-staff" style={{ left: SIDE, top: head }}>
        <Staff
          score={score}
          space={SPACE[layout]}
          width={card.width - 2 * SIDE}
          height={card.height - head}
          currentIndex={index}
          currentBeat={beat}
          hideNames={!showNames && togglesOf(lesson).names}
          label={view.scoreKind === 'map' ? '음 지도' : '악보'}
        />
      </div>
    </Region>
  );
}
