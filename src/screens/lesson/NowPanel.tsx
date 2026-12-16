// 지금 패널 (넓은 배치, 설계서 5.6): 학생이 가장 많이 보는 곳. 위에서 아래로
//   소제목 · 큰 계이름 · 음 정보 · 수행 지시 · (칩 줄: 음 익히기 차시, N5-1) · 박 표시 · 가리기 토글
// 숨 차시(3·4차시)는 소제목이 "지금 숨", 큰 자리가 숨 상태(96), 음 정보 자리가 "4박 중 2박째"이고 칩 줄·토글은 없다(N5-2).
// 높이는 5.6의 예산표(합계 827 / 840)를 따른다. 큰 계이름·음 정보·수행 지시는 잘리면 안 되고(data-must-show) 학생이 읽는다(data-audience).
// 재생 중에는 큰 계이름 자리가 지금 음·"쉼"·예비박 숫자로 바뀐다(N4-4): 예비박은 이 자리를 쓰고 다른 영역 위로 뜨지 않는다.
// 손자리 이동 차시(9차시, N5-4)는 가만히 있을 때 큰 자리가 이동 길 "도 자리 → 파 자리"(48)이고, 음 정보와 수행 지시 사이에 단계 목록과
// 두 버튼이 선다. 음 정보는 한 줄(44)로 줄어 그 자리를 만든다(5.6의 예산: 28·140·44·46·56·173·92·114 + 줄 사이 7×12 = 777 / 792).
import { kindScreenOf } from '../../lesson-kinds';
import { Region } from '../../stage/Region';
import { BeatDisplay } from './BeatDots';
import { BigSlot } from './CountIn';
import { ConcealToggles } from './ConcealToggles';
import { bigIdleOf, nowSubtitleOf, type LessonView } from './lessonView';
import { useShown } from './useShown';

/** 지금 패널의 안쪽 폭: 패널 416 − 양옆 여백 24·24 */
const INNER_WIDTH = 368;

export function NowPanel({ view }: { view: LessonView }) {
  const shown = useShown(view);
  const { Chips, Steps } = kindScreenOf(view.lesson.kind);
  return (
    <Region name="now" className="lc-card np-panel" data-tone="now" data-lesson-kind={view.lesson.kind}>
      <p className="np-sub">{nowSubtitleOf(view.lesson.kind)}</p>
      <BigSlot shown={shown} className="np-big" available={INNER_WIDTH} word={view.lesson.kind === 'breath'} idleParts={bigIdleOf(view)} />
      <p className="np-info" data-testid="now-info" data-must-show data-audience="student">
        {shown.info}
      </p>
      {Steps && <Steps view={view} />}
      <p className="np-instruction" data-testid="now-instruction" data-must-show data-audience="student">
        {view.instruction}
      </p>
      {Chips && (
        <div className="np-chips" data-testid="chip-row">
          <Chips view={view} />
        </div>
      )}
      <BeatDisplay meter={view.piece.meter} shown={shown} />
      <ConcealToggles lesson={view.lesson} className="np-toggles" />
    </Region>
  );
}
