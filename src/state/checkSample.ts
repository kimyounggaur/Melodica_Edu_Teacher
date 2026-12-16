// 박 세기(3차시)의 '들려주기' (설계서 5.8·6.3·N6-2): 문제의 연습을 한 번 들려준다.
//  · 소리 켬이면 시범음(guide)이 나고, 소리 끔이면 소리 없이 판만 움직인다(화면의 움직임은 소리와 상관없다, 6.3의 표 '확인' 줄).
//  · 예비박·박자 소리·반복은 없다(soundPlan 의 확인 줄). 빠르기는 설정을 따른다.
//  · 이미 들려주는 중이면 멈춘다(같은 버튼으로 켜고 끈다). 문제를 옮기면 멈춘다(checkControl).
import { soundPlan, type RunRequest } from '../engine';
import type { Piece } from '../music/domain';
import { getEngine } from './engineHost';
import { useLesson } from './lessonStore';
import { REFUSAL_NOTICE, wakeOrNotify } from './playbackControl';
import { useSettings } from './settingsStore';
import { readPlayback } from './usePlayback';

/** 연습 하나를 한 번 들려주는 재생 요청 */
export function sampleRequest(piece: Piece): RunRequest {
  const settings = useSettings.getState();
  const plan = soundPlan('check', settings);
  return {
    piece,
    bpm: settings.bpm,
    countIn: false,
    repeat: false,
    sound: { guide: plan.guide, countIn: false, beat: false },
    instrumentRange: null,
  };
}

/** '들려주기' 버튼: 재생 중이면 멈추고, 아니면 이 연습을 처음부터 들려준다 */
export async function playSample(piece: Piece): Promise<void> {
  const engine = getEngine();
  if (readPlayback().state !== 'READY') {
    engine.stop('manual');
    return;
  }
  if (useSettings.getState().soundOn) await wakeOrNotify();
  const result = engine.start(sampleRequest(piece));
  if (!result.ok && result.reason !== 'running') useLesson.getState().showNotice(REFUSAL_NOTICE[result.reason]);
}

/** 확인 문제를 옮기거나 확인 화면을 나갈 때: 들려주는 중이면 멈춘다 */
export function stopSample(): void {
  if (readPlayback().state !== 'READY') getEngine().stop('manual');
}
