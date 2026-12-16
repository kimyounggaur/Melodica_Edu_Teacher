// 손자리 이동의 단계 목록과 두 버튼 (설계서 5.7 9차시, N5-4): "떼기 · 들기 · 이동 · 준비 · 완료"에서 지금 단계를 강조하고,
// "한 단계 앞으로"·"처음으로"로 한 단계씩 본다. 단계별 보기와 재생(쉬는 박의 cue)이 같은 값(shiftSceneOf)을 읽는다:
// 재생 중에는 엔진의 프레임이, 아니면 저장소의 단계(lessonStore.shiftStep)가 지금 단계를 정한다.
import { useLayoutEffect, useRef } from 'react';
import { SHIFT_LAST, SHIFT_STEP_NAMES, routeOf, shiftSceneOf, type ShiftStep } from '../../music/shiftModel';
import { useLesson } from '../../state/lessonStore';
import { usePlayback, usePlaybackCueStep } from '../../state/usePlayback';
import { shiftForward, shiftReset } from '../../state/shiftControl';
import { Button } from '../../ui/Button';
import type { LessonView } from './lessonView';

/** 지금 화면이 가리키는 단계: 재생 중이면 프레임의 단계(이동 중)나 도착 여부, 아니면 단계별 보기의 단계. 단계는 바뀔 때만 다시 그린다 */
export function useShiftStep(view: LessonView): ShiftStep | null {
  const stored = useLesson((s) => s.shiftStep);
  const playback = usePlayback();
  const cueStep = usePlaybackCueStep();
  const cue = cueStep === null ? null : { step: cueStep, progress: 0 };
  return shiftSceneOf({ running: playback.state !== 'READY', position: playback.position, cue, step: stored }, routeOf(view.piece)).step;
}

/**
 * 단계 목록 (5.7): 떼기 · 들기 · 이동 · 준비 · 완료. 지금 단계는 노란 바탕 + 굵은 테두리 + 굵은 글자로 강조한다(색만으로 알리지 않는다).
 * 조작이 아니라 보여 주는 목록이다(버튼이 아니므로 조작 수에 들지 않는다).
 */
export function ShiftSteps({ view }: { view: LessonView }) {
  const step = useShiftStep(view);
  return (
    <ol className="shift-steps" data-testid="shift-steps" data-must-show aria-label="손자리 이동 단계">
      {SHIFT_STEP_NAMES.map((name, index) => (
        <li
          key={name}
          className="shift-step"
          data-testid={`shift-step-${index}`}
          data-current={step === index}
          aria-current={step === index ? 'step' : undefined}
          data-must-show
          data-audience="student"
        >
          {name}
        </li>
      ))}
    </ol>
  );
}

/**
 * "한 단계 앞으로"와 "처음으로" (5.7). 눌러도 재생이 이어지지 않는다: 재생 중이면 멈추고, 정지 규칙(18.6-6)이 정한 자리에서 이어 간다.
 * 완료(마지막 단계)에서는 앞으로 갈 곳이 없어 "한 단계 앞으로"를 흐리게 두지 않고 숨긴다(4.6) — 자리는 그대로 비워 두어 "처음으로"가 밀리지 않는다.
 * 숨은 단추는 초점을 잃으므로(키보드로 다섯 번 누른 사람의 초점이 화면 맨 위로 사라진다), 숨기는 순간 초점이 거기 있었으면 "처음으로"로 옮긴다.
 */
export function ShiftButtons({ view }: { view: LessonView }) {
  const step = useShiftStep(view);
  const nextRef = useRef<HTMLButtonElement>(null);
  const resetRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (step === SHIFT_LAST && nextRef.current !== null && document.activeElement === nextRef.current) resetRef.current?.focus();
  }, [step]);
  return (
    <div className="shift-buttons" data-testid="shift-buttons">
      <Button ref={nextRef} label="한 단계 앞으로" data-testid="shift-next" data-na={step === SHIFT_LAST} data-must-show onClick={shiftForward} />
      <Button ref={resetRef} label="처음으로" data-testid="shift-reset" data-must-show onClick={shiftReset} />
    </div>
  );
}
