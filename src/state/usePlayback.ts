// 화면이 읽는 재생 표시 (설계서 6.8). 오선 커서·건반 눌림·손·지금 패널·박 표시는 모두 이 훅 하나로 엔진의 프레임을 읽는다.
//  · 화면 쪽에서 setInterval 로 박을 세지 않는다(구조 검사가 막는다). 박·음·예비박 숫자는 엔진이 만든 프레임에서만 온다.
//  · 카드마다 따로 구독해도 같은 엔진을 같은 때에 읽으므로 서로 다른 순간을 보지 않는다(React 가 한 번에 묶어서 그린다).
//  · 이 파일이 src/engine 이 아니라 src/state 에 있는 것은 구조 검사가 engine 에서 React 를 못 불러오게 하기 때문이다.
import { useSyncExternalStore } from 'react';
import type { PlaybackFrame } from '../engine';
import { getEngine } from './engineHost';
import { IDLE_PLAYBACK, playbackViewOf, type PlaybackView } from './playbackView';

export { IDLE_PLAYBACK, type PlaybackView } from './playbackView';

let current: PlaybackView = IDLE_PLAYBACK;

/** 지금 재생 값. 바뀐 것이 없으면 앞의 값(같은 객체)을 돌려준다 */
export function readPlayback(): PlaybackView {
  const engine = getEngine();
  current = playbackViewOf(engine.getTransport().state, engine.getSnapshot(), current);
  return current;
}

/** 재생 상태나 프레임이 바뀔 때마다 알린다(음·박이 바뀌지 않았어도 알리지만, 읽는 쪽이 같은 값이면 다시 그리지 않는다) */
export function subscribePlayback(listener: () => void): () => void {
  const engine = getEngine();
  const offTransport = engine.subscribeTransport(listener);
  const offFrame = engine.subscribe(listener);
  return () => {
    offTransport();
    offFrame();
  };
}

/** 지금 재생 표시 */
export function usePlayback(): PlaybackView {
  return useSyncExternalStore(subscribePlayback, readPlayback);
}

/** 프레임만 구독한다(재생 상태는 따로 구독한다). 프레임이 새로 나올 때마다 알린다 */
function subscribeFrame(listener: () => void): () => void {
  return getEngine().subscribe(listener);
}

/**
 * 손자리 이동 중의 장면(단계와 단계 안의 진행). 이동 중이 아니면 null — null 인 동안은 프레임이 바뀌어도 다시 그리지 않는다.
 * 이동 중에는 프레임마다(1초에 약 60번) 새 값이라서, 손 그림처럼 진행값이 필요한 곳만 읽는다(9차시, N5-4).
 */
export function usePlaybackCue(): PlaybackFrame['cue'] {
  return useSyncExternalStore(subscribeFrame, () => getEngine().getSnapshot().cue);
}

/** 손자리 이동의 지금 단계(0~3)만: 단계가 바뀔 때만 알아서, 단계 목록 같은 곳이 프레임마다 다시 그려지지 않는다 */
export function usePlaybackCueStep(): 0 | 1 | 2 | 3 | null {
  return useSyncExternalStore(subscribeFrame, () => getEngine().getSnapshot().cue?.step ?? null);
}
