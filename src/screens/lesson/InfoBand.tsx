// 정보 띠 (좁은 배치, 설계서 4.3·5.6): info 영역(1360×116) 안에 왼쪽부터
//   [큰 계이름 72 + 음 정보 30] · [수행 지시 30, 2줄까지] · [칩 줄 또는 박 표시]
// 칸 폭은 260·600·432(사이 16, 양옆 18). 가리기 토글 셋은 이 띠가 아니라 건반 카드 머리말로 간다. 칩 줄(음 익히기 차시)은 N5-1 이 채운다.
import type { CSSProperties } from 'react';
import { Region } from '../../stage/Region';
import { useSettings } from '../../state/settingsStore';
import { BeatDisplay } from './BeatDots';
import { bigNameOf, fitFont, noteInfo, NO_FINGER_TEXT, type LessonView } from './lessonView';

/** 왼쪽 칸의 폭 (4.3) */
const NAME_COLUMN = 260;

export function InfoBand({ view }: { view: LessonView }) {
  const bpm = useSettings((s) => s.bpm);
  const name = bigNameOf(view.nowMidi);
  const info = noteInfo(view.nowMidi, view.position, view.lesson.display.hand);
  return (
    <Region name="info" className="lc-card ib-band" data-tone="now">
      <div className="ib-name-col" data-long={info.includes(NO_FINGER_TEXT) || undefined}>
        <p
          className="ib-big"
          data-testid="now-note"
          data-must-show
          data-audience="student"
          style={{ '--np-fit': `${fitFont(name, NAME_COLUMN)}px` } as CSSProperties}
        >
          {name}
        </p>
        {/* 손 번호가 없는 음의 긴 안내는 칸 안에서 두 줄이 된다: 그때만 큰 계이름을 줄여 띠 높이 안에 둔다 */}
        <p className="ib-info" data-testid="now-info" data-must-show data-audience="student">
          {info}
        </p>
      </div>
      <p className="ib-instruction" data-testid="now-instruction" data-must-show data-audience="student">
        {view.lesson.instruction}
      </p>
      <div className="ib-side">
        <BeatDisplay meter={view.piece.meter} bpm={bpm} />
      </div>
    </Region>
  );
}
