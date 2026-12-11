// 재생 조작 (설계서 6.1·6.7). 버튼·키보드·펼침이 부르는 곳이다. 무엇을 할지는 activity.ts 의 표가 정하고,
// 여기서는 그 명령을 지금 연습·설정·활동으로 만든 재생 요청과 함께 엔진에 보낸다. 엔진은 React 를 모르므로 알림도 여기서 한다.
import { checkItemCount, currentPiece, lessonById, type LessonId } from '../content';
import { soundPlan, type Activity, type Refusal, type RunRequest, type StartResult, type TransportCommand } from '../engine';
import { PPQ, type Piece } from '../music/domain';
import type { RangeChoice } from '../storage/shapes';
import { pressActivity, pressStop, planChange, type Change, type PressPlan } from './activity';
import { soundState, useAudioStatus, wakeAudio } from './audioStatus';
import { getEngine } from './engineHost';
import { useLesson } from './lessonStore';
import { useSession } from './sessionStore';
import { useSettings, type Settings } from './settingsStore';

/** 재생을 시작하지 못했을 때의 알림 ("무슨 일 + 할 일" 한 문장, 4.9) */
export const REFUSAL_NOTICE: Record<Refusal['reason'], string> = {
  piece: '이 연습을 연주할 수 없어요. 다른 연습을 골라 주세요.',
  bpm: '빠르기가 범위를 벗어났어요. 40에서 120 사이로 맞춰 주세요.',
  range: '연습 구간이 비어 있어요. 구간을 전체로 바꿔 주세요.',
  'tie-boundary': '구간이 붙임줄 가운데에서 시작하거나 끝나요. 다른 구간을 골라 주세요.',
  'instrument-range': '악기 음역 밖의 음이 있어요. 설정에서 음역을 바꿔 주세요.',
};
export const AUDIO_FAILED_NOTICE = '소리를 켤 수 없어요. 스피커 연결을 확인해 주세요.';

/** 연습곡의 구간(전체·1마디·2마디)을 재생할 tick 범위로. 전체는 범위를 정하지 않는다 */
export function rangeTicks(piece: Piece, range: RangeChoice | undefined): { fromTick?: number; toTick?: number } {
  const bar = piece.meter * PPQ;
  if (range === 'first') return { fromTick: 0, toTick: bar };
  if (range === 'second') return { fromTick: bar, toTick: 2 * bar };
  return {};
}

/** 지금 연습·설정·활동으로 엔진에 보낼 재생 요청 (소리는 soundPlan 이 정한다) */
export function buildRunRequest(activity: Activity, lessonId: LessonId, settings: Settings): RunRequest {
  const choice = useSession.getState().perLesson[lessonId] ?? {};
  const piece = currentPiece(lessonById(lessonId), choice);
  const plan = soundPlan(activity, settings);
  const range = activity === 'play' && settings.instrumentLow !== null && settings.instrumentHigh !== null
    ? { low: settings.instrumentLow, high: settings.instrumentHigh }
    : null;
  return {
    piece,
    bpm: settings.bpm,
    ...rangeTicks(piece, choice.range),
    countIn: settings.countIn,
    repeat: settings.repeat,
    sound: { guide: plan.guide, countIn: plan.countIn, beat: plan.beat },
    instrumentRange: range,
  };
}

/** 명령 하나를 엔진에 보낸다. 시작은 이 활동의 재생 요청을 만들어 보내고, 거절되면 알린다 */
function send(command: TransportCommand, activity: Activity): StartResult | null {
  const engine = getEngine();
  switch (command.type) {
    case 'stop':
      engine.stop(command.reason);
      return null;
    case 'pause':
      engine.pause();
      return null;
    case 'configChanged':
      engine.configChanged();
      return null;
    case 'start': {
      const lessonId = useSession.getState().lessonId;
      const result = engine.start(buildRunRequest(activity, lessonId, useSettings.getState()), command.from);
      if (!result.ok && result.reason !== 'running') useLesson.getState().showNotice(REFUSAL_NOTICE[result.reason]);
      return result;
    }
  }
}

export function runCommands(commands: TransportCommand[], activity: Activity): void {
  for (const command of commands) send(command, activity);
}

/** 소리가 필요한 시작인가: 소리 켬이고 손연습(완전 무음)이 아닐 때 */
const needsAudio = (activity: Activity, settings: Settings): boolean => settings.soundOn && activity !== 'hands';

/** 소리 장치가 이 시간 안에 깨어나지 않으면 기다리지 않고 소리 없이 시작한다(허용을 받지 못한 브라우저는 깨우는 일이 끝나지 않을 수 있다) */
export const WAKE_WAIT_MS = 800;

/**
 * 소리 장치를 깨운다. 깨우지 못하면 알린다(수업은 무음으로 계속한다, 6.7). 시간이 걸리면 알리지 않고 그냥 넘어간다:
 * 소리 단추가 '준비 중'으로 남고, 나중에 깨어나면 다음 시작부터 소리가 난다.
 */
async function wakeOrNotify(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<'slow'>((resolve) => {
    timer = setTimeout(() => resolve('slow'), WAKE_WAIT_MS);
  });
  try {
    const result = await Promise.race([wakeAudio(), slow]);
    if (result === false) useLesson.getState().showNotice(AUDIO_FAILED_NOTICE);
  } finally {
    clearTimeout(timer);
  }
}

function apply(plan: PressPlan): void {
  useLesson.getState().setActivity(plan.next);
  runCommands(plan.commands, plan.next);
}

/**
 * 활동 버튼(또는 Space)을 눌렀다. 시작이면 먼저 소리 장치를 깨운다(사용자 동작 안에서 부른다).
 * 깨우는 동안 상태가 바뀔 수 있어서(두 번 빠르게 누름) 표는 깨운 뒤에 다시 본다.
 */
export async function pressActivityButton(name: Activity): Promise<void> {
  const before = pressActivity(useLesson.getState().activity, getEngine().getTransport(), name);
  if (before.commands.some((c) => c.type === 'start') && needsAudio(before.next, useSettings.getState())) await wakeOrNotify();
  apply(pressActivity(useLesson.getState().activity, getEngine().getTransport(), name));
  useLesson.getState().setMemoOpen(false); // 활동 버튼을 누르면 지도 메모는 저절로 닫히고 지금 패널로 돌아온다(5.11)
}

/** 정지 버튼 · 숫자 0 · Esc: 재생을 멈추고 구간 처음으로. 활동은 그대로 */
export function pressStopButton(): void {
  apply(pressStop(useLesson.getState().activity));
}

/** 6.1의 둘째 표: 재생을 멈추게 하는 다른 일 */
export function applyChange(change: Change): void {
  runCommands(planChange(change), useLesson.getState().activity);
}

/** 설정(빠르기·반복·예비박·박자 소리·시범음)을 바꾼다: 재생 중이면 일시정지하고 다음 시작부터 적용 */
export function changeSetting(patch: Partial<Settings>): void {
  useSettings.getState().update(patch);
  applyChange('setting');
}

/** 차시를 연다: 재생을 멈추고 마지막 차시로 기록하고 활동을 '보기'(12차시만 '확인')로 둔다 */
export function openLesson(id: LessonId): void {
  applyChange('lesson');
  useLesson.getState().enterLesson(id);
}

/** 소리 켜고 끄기. 켜는 것은 사용자 동작이라 소리 장치를 깨운다. 재생 중이었다면 일시정지하고 다음 시작부터 적용한다 */
export async function toggleSound(): Promise<void> {
  const turningOn = !useSettings.getState().soundOn;
  changeSetting({ soundOn: turningOn });
  if (turningOn) await wakeOrNotify();
}

/** 소리 단추가 보여 줄 상태 */
export const currentSoundState = () => soundState(useSettings.getState().soundOn, useAudioStatus.getState().status);

/** 아래 줄 확인 버튼의 "문제 n개" */
export const questionCountOf = (id: LessonId): number => checkItemCount(lessonById(id));
