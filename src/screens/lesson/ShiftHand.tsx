// 9차시의 손 층 (설계서 5.7, 4.7, N5-4): 건반 위의 손과, 출발 손자리·도착 손자리의 윤곽.
// 손의 위치·모양은 단계 목록과 같은 값(shiftSceneOf)에서 온다: 한 단계씩 볼 때는 저장소의 단계, 재생 중에는 엔진 프레임의 cue.
//  · 재생 ↔ 단계별 보기가 바뀌는 순간에는 층을 새로 그려서(key) 진행 중이던 움직임을 취소하고 지금 상태로 바로 맞춘다(4.7).
//  · 한 단계에서 다른 단계로 갈 때만 250ms(--t-shift-step)로 미끄러진다. 모션 줄이기면 시간이 0이라 정지 그림이다.
import type { HandLayerProps } from '../../draw/hand/HandLayer';
import { HandLayer } from '../../draw/hand/HandLayer';
import { HandOutline } from '../../draw/hand/HandOutline';
import { routeOf, shiftSceneOf } from '../../music/shiftModel';
import { useLesson } from '../../state/lessonStore';
import { usePlayback, usePlaybackCue } from '../../state/usePlayback';
import type { LessonView } from './lessonView';

export function ShiftHand({ view, base }: { view: LessonView; base: HandLayerProps }) {
  const stored = useLesson((s) => s.shiftStep);
  const playback = usePlayback();
  const cue = usePlaybackCue();
  const running = playback.state !== 'READY';
  const route = routeOf(view.piece);
  const scene = shiftSceneOf({ running, position: playback.position, cue, step: stored }, route);
  const mode = running ? 'play' : 'steps';
  return (
    <g className="shift-hand" data-mode={mode} key={mode}>
      {!base.hideHand && (
        <>
          <HandOutline role="from" position={route.from} layout={base.layout} />
          <HandOutline role="to" position={route.to} layout={base.layout} />
        </>
      )}
      <HandLayer {...base} position={scene.position} pressed={scene.movement ? null : base.pressed} movement={scene.movement ?? undefined} />
    </g>
  );
}
