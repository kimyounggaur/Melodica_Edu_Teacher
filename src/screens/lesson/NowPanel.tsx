// 지금 패널 (넓은 배치, 설계서 5.6): 학생이 가장 많이 보는 곳. 위에서 아래로
//   소제목 · 큰 계이름 · 음 정보 · 수행 지시 · (칩 줄: 음 익히기 차시, N5-1) · 박 표시 · 가리기 토글
// 높이는 5.6의 예산표(합계 827 / 840)를 따른다. 큰 계이름·음 정보·수행 지시는 잘리면 안 되고(data-must-show) 학생이 읽는다(data-audience).
import { Region } from '../../stage/Region';
import { useSettings } from '../../state/settingsStore';
import { BeatDisplay } from './BeatDots';
import { ConcealToggles } from './ConcealToggles';
import { bigNameOf, fitFont, noteInfo, type LessonView } from './lessonView';
import type { CSSProperties } from 'react';

/** 지금 패널의 안쪽 폭: 패널 416 − 양옆 여백 24·24 */
const INNER_WIDTH = 368;

export function NowPanel({ view }: { view: LessonView }) {
  const bpm = useSettings((s) => s.bpm);
  const name = bigNameOf(view.nowMidi);
  return (
    <Region name="now" className="lc-card np-panel" data-tone="now">
      <p className="np-sub">지금 배우는 음</p>
      <p
        className="np-big"
        data-testid="now-note"
        data-must-show
        data-audience="student"
        style={{ '--np-fit': `${fitFont(name, INNER_WIDTH)}px` } as CSSProperties}
      >
        {name}
      </p>
      <p className="np-info" data-testid="now-info" data-must-show data-audience="student">
        {noteInfo(view.nowMidi, view.position, view.lesson.display.hand)}
      </p>
      <p className="np-instruction" data-testid="now-instruction" data-must-show data-audience="student">
        {view.lesson.instruction}
      </p>
      <BeatDisplay meter={view.piece.meter} bpm={bpm} />
      <ConcealToggles lesson={view.lesson} className="np-toggles" />
    </Region>
  );
}
