// 건반 카드 (설계서 5.5): 머리말(교사용 22, 높이 56) + 건반 그림(멜로디카 본체 + 건반 + 손 + 이름 띠).
//  · 머리말은 "확대 보기 · 도(C4)~높은 도(C5)"(옥타브를 바꾸면 함께 바뀐다). 좁은 배치에서는 오른쪽에 가리기 토글 셋이 온다.
//    손자리 바꾸기·옥타브·손 따로 보기는 차시 유형별 화면(N5-1)이 머리말 오른쪽에 더한다.
//  · 건반 누르기는 입력 명령(state/lessonInput)으로만 보낸다: 눌림 표시와 소리는 명령이 정하고, 건반 그림은 소리를 모른다.
//  · 손이 보이는 차시는 이름 띠가 건반 위쪽, 아니면 흰건반 아래쪽. 손 번호는 손끝 번호표 한 벌뿐이다.
//  · 눌린 건반·지금 음·손은 재생 값(useShown) 하나에서 온다: 재생 중에는 소리 나는 음을, 아니면 직접 누른 건반을 보여 준다(N4-4).
import { HandLayer } from '../../draw/hand/HandLayer';
import { Keyboard } from '../../draw/keyboard/Keyboard';
import { keyLayout } from '../../draw/keyboard/keyGeometry';
import { Region } from '../../stage/Region';
import { keyboardDrawingBox, keyboardDrawingScale, regionRect } from '../../stage/regions';
import { useStage } from '../../stage/stageContext';
import { lessonCommands } from '../../state/lessonInput';
import { rangeTitle } from '../../state/keyRange';
import { useSettings } from '../../state/settingsStore';
import { useReducedMotion } from '../../state/useReducedMotion';
import { ConcealToggles } from './ConcealToggles';
import type { LessonView } from './lessonView';
import { useShown } from './useShown';

/** 머리말 높이 (5.5) */
const HEAD = 56;

export function KeyboardCard({ view }: { view: LessonView }) {
  const { width, layout } = useStage();
  const shown = useShown(view);
  const showNames = useSettings((s) => s.showNames);
  const showFingers = useSettings((s) => s.showFingers);
  const keyHints = useSettings((s) => s.keyHints);
  const instrumentLow = useSettings((s) => s.instrumentLow);
  const instrumentHigh = useSettings((s) => s.instrumentHigh);
  const reduced = useReducedMotion();
  const card = regionRect('keyboard', width, layout);
  if (!card) return null;
  const box = keyboardDrawingBox(width, layout);
  const scale = keyboardDrawingScale(width, layout);
  const { lesson, range } = view;
  const instrument = instrumentLow !== null && instrumentHigh !== null ? { low: instrumentLow, high: instrumentHigh } : null;
  return (
    <Region name="keyboard" className="lc-card kc-card">
      <div className="kc-head" data-testid="keyboard-header" style={{ height: HEAD }}>
        <span className="kc-title" data-testid="keyboard-title">{rangeTitle(range)}</span>
        {layout === 'narrow' && <ConcealToggles lesson={lesson} className="kc-toggles" />}
      </div>
      <div className="kc-draw" style={{ left: box.x - card.x, top: box.y - card.y, width: box.width, height: box.height }}>
        <Keyboard
          low={range.low}
          high={range.high}
          scale={scale}
          lessonMidis={lesson.notes}
          nowMidi={shown.nowMidi}
          pressedMidi={shown.pressedMidi}
          instrumentRange={instrument}
          nameBand={view.handVisible ? 'top' : 'bottom'}
          concealNames={!showNames}
          groups={lesson.display.groups}
          hints={keyHints}
          commands={lessonCommands()}
          hand={
            lesson.display.hand ? (
              <HandLayer
                position={shown.position}
                pressed={shown.pressedMidi}
                layout={keyLayout(range.low, range.high)}
                scale={scale}
                hideHand={!view.handVisible}
                hideNumbers={!showFingers}
                reducedMotion={reduced}
              />
            ) : undefined
          }
        />
      </div>
    </Region>
  );
}
