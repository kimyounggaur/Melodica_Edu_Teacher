// 수업 화면의 건반 입력 (설계서 6.4·6.5). 숫자키·마우스·(나중의) 리모컨이 같은 입력 명령(input/commands)을 거치도록
// 명령 한 벌을 앱에 하나만 만들어 쓴다 — "같은 음 두 입력은 마지막 입력이 음을 가진다"(6.5)가 입력 종류를 가리지 않고 맞으려면
// 누른 입력들의 기록(KeyOwnership)이 하나여야 하기 때문이다.
// 명령이 일을 시키는 곳(CommandPorts)을 화면 상태와 엔진에 꽂는 일도 여기서 한다. 소리를 낼지는 soundPlan 이 정한다.
import { createCommands, type Commands, type KeyRange } from '../input/commands';
import { wakeAudio } from './audioStatus';
import { nextQuestion, prevQuestion } from './checkControl';
import { getEngine } from './engineHost';
import { OUTSIDE_INSTRUMENT_NOTICE, outsideInstrument, visibleRangeOf } from './keyRange';
import { selectScreen, useLesson } from './lessonStore';
import { pressActivityButton, pressStopButton } from './playbackControl';
import { useSession } from './sessionStore';
import { useSettings } from './settingsStore';

/** 건반이 지금 보여 주는 범위(옥타브 설정 + 범위 밖 음을 눌러 옮겨 간 곳) */
export function visibleRange(): KeyRange {
  const { lessonId, perLesson } = useSession.getState();
  return visibleRangeOf(perLesson[lessonId]?.octave ?? 0, useLesson.getState().rangeLow);
}

/**
 * 눌린 음이 "보이는 범위 밖"인지 가르는 범위. 확인 화면의 건반은 문제마다 범위가 달라서(Q01 은 C4~C6) 수업 화면의 건반 범위를
 * 옮겨서는 안 된다(돌아왔을 때 건반이 엉뚱한 곳에 있으면 안 된다). 그래서 확인 화면에서는 어떤 음이든 범위 안으로 본다.
 */
const EVERY_KEY: KeyRange = { low: 0, high: 127 };

function createLessonCommands(): Commands {
  return createCommands({
    ensureAudio: () => {
      if (useSettings.getState().soundOn) void wakeAudio();
    },
    context: () => {
      const { soundOn, countIn, followGuide, metronome } = useSettings.getState();
      const lesson = useLesson.getState();
      const range = selectScreen(lesson) === 'check' ? EVERY_KEY : visibleRange();
      return { activity: lesson.activity, settings: { soundOn, countIn, followGuide, metronome }, range };
    },
    showRange: (range) => useLesson.getState().showRange(range.low),
    setPressed: (midi) => {
      useLesson.getState().setPressed(midi);
      // 음역 밖의 음도 누르고 표시하고 소리도 난다(6.5). 알리기만 한다 — 함께 연주를 시작하지 않는 것은 재생 조작이 맡는다
      const { instrumentLow, instrumentHigh } = useSettings.getState();
      if (midi !== null && outsideInstrument(midi, instrumentLow, instrumentHigh)) useLesson.getState().showNotice(OUTSIDE_INSTRUMENT_NOTICE);
    },
    audition: (midi, source) => getEngine().audition(midi, source),
    release: (source) => getEngine().release(source),
    stop: pressStopButton,
    activity: (name) => void pressActivityButton(name),
    nextQuestion,
    prevQuestion,
    closeMemo: () => useLesson.getState().setMemoOpen(false),
  });
}

let commands: Commands | null = null;

/** 수업 화면의 입력 명령. 건반 카드(마우스)와 키보드가 이것 하나를 나눠 쓴다 */
export function lessonCommands(): Commands {
  commands ??= createLessonCommands();
  return commands;
}

/** 눌린 것을 모두 뗀 것으로 하고 명령 한 벌을 버린다(시험에서 처음 상태로 돌릴 때) */
export function resetLessonCommands(): void {
  commands?.releaseAll();
  commands = null;
}
