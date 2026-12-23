// 건반 카드 (설계서 5.5): 머리말(교사용 22, 높이 56) + 건반 그림(멜로디카 본체 + 건반 + 손 + 이름 띠).
//  · 머리말은 "확대 보기 · 도(C4)~높은 도(C5)"(옥타브를 바꾸면 함께 바뀐다). 오른쪽에는 차시 유형의 조작(음 익히기: 손 따로 보기·
//    손자리 바꾸기·옥타브, lesson-kinds)이 오고, 좁은 배치에서는 그 오른쪽에 가리기 토글 셋이 온다.
//  · 손 따로 보기(2차시)가 켜져 있으면 건반 그림 상자에 건반 대신 손 그림(손 1~5)을 보여 준다.
//  · 건반 누르기는 입력 명령(state/lessonInput)으로만 보낸다: 눌림 표시와 소리는 명령이 정하고, 건반 그림은 소리를 모른다.
//  · 손이 보이는 차시는 이름 띠가 건반 위쪽, 아니면 흰건반 아래쪽. 손 번호는 손끝 번호표 한 벌뿐이다.
//  · 눌린 건반·지금 음·손은 재생 값(useShown) 하나에서 온다: 재생 중에는 소리 나는 음을, 아니면 직접 누른 건반을 보여 준다(N4-4).
//    음 익히기에서 가만히 있을 때는 손이 고른 음을 누른 모양이 된다(소리 없음, restingPressOf).
import { HandLayer, type HandLayerProps } from '../../draw/hand/HandLayer';
import { Hand3DKeyboard } from '../../draw/hand3d/Hand3DKeyboard';
import { Keyboard } from '../../draw/keyboard/Keyboard';
import { keyLayout } from '../../draw/keyboard/keyGeometry';
import { kindScreenOf } from '../../lesson-kinds';
import { Region } from '../../stage/Region';
import { KEYBOARD_HEAD, keyboardDrawingBox, keyboardDrawingScale, regionRect } from '../../stage/regions';
import { useStage } from '../../stage/stageContext';
import { lessonCommands } from '../../state/lessonInput';
import { rangeTitle } from '../../state/keyRange';
import { useLesson } from '../../state/lessonStore';
import { useSettings } from '../../state/settingsStore';
import { useReducedMotion } from '../../state/useReducedMotion';
import { ConcealToggles } from './ConcealToggles';
import { HandAlonePicture } from './HandAlone';
import type { LessonView } from './lessonView';
import { restingPressOf } from './playbackShown';
import { useShown } from './useShown';

export function KeyboardCard({ view }: { view: LessonView }) {
  const { width, layout } = useStage();
  const shown = useShown(view);
  const showNames = useSettings((s) => s.showNames);
  const showFingers = useSettings((s) => s.showFingers);
  const keyHints = useSettings((s) => s.keyHints);
  const instrumentLow = useSettings((s) => s.instrumentLow);
  const instrumentHigh = useSettings((s) => s.instrumentHigh);
  const reduced = useReducedMotion();
  const handAlone = useLesson((s) => s.handAlone);
  const card = regionRect('keyboard', width, layout);
  if (!card) return null;
  const box = keyboardDrawingBox(width, layout);
  const scale = keyboardDrawingScale(width, layout);
  const { lesson, range } = view;
  const { KeyboardControls, Hand } = kindScreenOf(lesson.kind);
  const instrument = instrumentLow !== null && instrumentHigh !== null ? { low: instrumentLow, high: instrumentHigh } : null;
  const picture = handAlone && lesson.controls.includes('handAlone');
  const handBase: HandLayerProps = {
    position: shown.position,
    pressed: shown.pressedMidi,
    resting: restingPressOf(view, shown),
    layout: keyLayout(range.low, range.high),
    scale,
    hideHand: !view.handVisible,
    hideNumbers: !showFingers,
    reducedMotion: reduced,
  };
  const drawBox = { left: box.x - card.x, top: box.y - card.y, width: box.width, height: box.height };
  // 2D 건반 (기본). 6차시처럼 display.hand3d 인 차시는 3D 건반이 이 그림을 불러오는 동안·쓸 수 없을 때 대신 보여 준다.
  const flatKeyboard = (
    <div className="kc-draw" style={drawBox}>
      <Keyboard
        low={range.low}
        high={range.high}
        scale={scale}
        lessonMidis={view.notes}
        nowMidi={shown.nowMidi}
        pressedMidi={shown.pressedMidi}
        instrumentRange={instrument}
        nameBand={view.handVisible ? 'top' : 'bottom'}
        concealNames={!showNames}
        groups={lesson.display.groups}
        hints={keyHints}
        commands={lessonCommands()}
        hand={lesson.display.hand ? Hand ? <Hand view={view} base={handBase} /> : <HandLayer {...handBase} /> : undefined}
      />
    </div>
  );
  const use3d = lesson.display.hand3d === true && Hand === undefined;
  return (
    <Region name="keyboard" className="lc-card kc-card">
      <div className="kc-head" data-testid="keyboard-header" style={{ height: KEYBOARD_HEAD }}>
        <span className="kc-title" data-testid="keyboard-title">{rangeTitle(range)}</span>
        <div className="kc-actions">
          {KeyboardControls && <KeyboardControls view={view} />}
          {layout === 'narrow' && <ConcealToggles lesson={lesson} className="kc-toggles" />}
        </div>
      </div>
      {picture ? (
        <div className="kc-draw" style={drawBox}><HandAlonePicture /></div>
      ) : use3d ? (
        <Hand3DKeyboard
          low={range.low}
          high={range.high}
          position={shown.position}
          pressed={shown.pressedMidi}
          nowMidi={shown.nowMidi}
          resting={handBase.resting ?? null}
          lessonMidis={view.notes}
          instrumentRange={instrument}
          handVisible={!handBase.hideHand}
          showFingers={showFingers}
          showNames={showNames}
          nameBand={view.handVisible ? 'top' : 'bottom'}
          reduced={reduced}
          commands={lessonCommands()}
          fallback={flatKeyboard}
        />
      ) : (
        flatKeyboard
      )}
    </Region>
  );
}
