// 엔진 한 개를 앱 전체가 나눠 쓰는 자리 (설계서 6.2·6.8). 엔진은 React 와 저장소를 모르므로, 연결은 여기서 한다.
//  · 재생 상태(TransportSnapshot)가 바뀌면 lessonStore.transport 에 옮겨 적는다(버튼 상태는 거기서 계산한다).
//  · 일시정지의 이유와 다시 시작 지점이 앞 마디로 옮겨진 이유를 위 줄 알림으로 알린다(6.2·6.6).
//  · 음량·화면 늦추기 설정이 바뀌면 바로 엔진에 알린다(재생을 멈추지 않는다, 6.7).
//  · 손자리 이동 차시는 재생이 멈추거나 끝날 때 손이 남을 자리(출발·도착)를 정한다(shiftHold.ts, 18.6-6).
import { createEngine, type Engine, type TransportSnapshot } from '../engine';
import { useLesson } from './lessonStore';
import { useSettings } from './settingsStore';
import { bindShiftHold } from './shiftHold';

let engine: Engine | null = null;
let unbind: (() => void) | null = null;

/** 일시정지의 이유 → 알림. 사용자가 누른 것(user)·설정을 바꾼 것(config)·창 전환(blur)·탭 숨김(hidden)은 알리지 않는다 */
export const PAUSE_NOTICE = {
  late: '소리가 늦어져 멈췄어요. 다시 시작해 주세요.',
  error: '소리 장치에 문제가 있어서 멈췄어요. 소리를 확인하고 다시 시작해 주세요.',
} as const;
/** 다시 시작 지점이 앞 마디로 옮겨진 이유 → 알림 (6.6의 6번) */
export const RESTART_NOTICE = {
  tie: '붙임줄 시작부터 다시 해요',
  cue: '손자리 옮기기 전부터 다시 해요',
} as const;

/** 재생 상태가 한 걸음 바뀐 것에서 알릴 문장. 알릴 것이 없으면 null */
export function noticeFor(before: TransportSnapshot, after: TransportSnapshot): string | null {
  if (after.state !== 'PAUSED' || before.state === 'PAUSED') return null;
  if (after.pauseReason === 'late' || after.pauseReason === 'error') return PAUSE_NOTICE[after.pauseReason];
  return after.restartReason ? RESTART_NOTICE[after.restartReason] : null;
}

function bind(target: Engine): () => void {
  const sync = () => {
    const { volume, beatVolume, latencyMs } = useSettings.getState();
    target.setVolume(volume, beatVolume);
    target.setLatency(latencyMs);
  };
  sync();
  let last = target.getTransport();
  useLesson.getState().setTransport(last);
  const offTransport = target.subscribeTransport(() => {
    const next = target.getTransport();
    const text = noticeFor(last, next);
    last = next;
    useLesson.getState().setTransport(next);
    if (text) useLesson.getState().showNotice(text);
  });
  const offSettings = useSettings.subscribe(sync);
  const offShift = bindShiftHold(target);
  return () => {
    offTransport();
    offSettings();
    offShift();
  };
}

/** 엔진을 처음 부를 때 만든다(브라우저 창에 blur·visibilitychange 를 걸므로 불러올 때가 아니라 쓸 때 만든다) */
export function getEngine(): Engine {
  if (!engine) {
    engine = createEngine();
    unbind = bind(engine);
  }
  return engine;
}

/** 시험에서 가짜 엔진을 끼우거나(넘김) 치운다(null). 쓰던 엔진은 연결을 풀고 정리한다 */
export function setEngineForTests(next: Engine | null): void {
  unbind?.();
  engine?.dispose();
  engine = next;
  unbind = next ? bind(next) : null;
}
