// 수업 화면의 키보드 (설계서 6.4). 키 → 명령은 input/keyboardMap 의 표가, 명령 → 일은 input/commands 가 한다.
// 여기는 둘을 창(window)의 keydown 에 잇고, 일을 시키는 쪽(CommandPorts)을 화면 상태와 재생 조작에 꽂는 곳이다.
// 숫자키(건반)와 그 keyup 은 건반 카드가 생기는 N4-3 에서 이어 붙인다 — 그때까지 숫자키 명령은 무시한다(브라우저에 그대로 둔다).
import { useEffect } from 'react';
import { createCommands, rangeContaining, type Commands } from '../../input/commands';
import { keyCommand, keyInputOf, shouldPreventDefault } from '../../input/keyboardMap';
import { pressActivityButton, pressStopButton } from '../../state/playbackControl';
import { wakeAudio } from '../../state/audioStatus';
import { selectScreen, useLesson } from '../../state/lessonStore';
import { useSession } from '../../state/sessionStore';
import { useSettings } from '../../state/settingsStore';

const noop = () => {};

/** 지금 화면 상태에서 명령을 실행할 곳. 건반·확인 문제 쪽 칸은 그 화면이 생길 때(N4-3·N6-2) 채운다 */
function createLessonCommands(): Commands {
  return createCommands({
    ensureAudio: () => {
      if (useSettings.getState().soundOn) void wakeAudio();
    },
    context: () => {
      const { activity } = useLesson.getState();
      const { soundOn, countIn, followGuide, metronome } = useSettings.getState();
      return { activity, settings: { soundOn, countIn, followGuide, metronome }, range: rangeContaining(60) };
    },
    showRange: noop,
    setPressed: noop,
    audition: noop,
    release: noop,
    stop: pressStopButton,
    activity: (name) => void pressActivityButton(name),
    nextQuestion: noop,
    prevQuestion: noop,
    closeMemo: () => useLesson.getState().setMemoOpen(false),
  });
}

export function useLessonKeys(): void {
  useEffect(() => {
    const commands = createLessonCommands();

    const onKeyDown = (event: KeyboardEvent) => {
      const lesson = useLesson.getState();
      const input = keyInputOf(event);
      const octave = useSession.getState().perLesson[useSession.getState().lessonId]?.octave ?? 0;
      const command = keyCommand(input, {
        screen: selectScreen(lesson),
        overlayOpen: lesson.dialog !== null || lesson.tempoOpen,
        activity: lesson.activity,
        octave,
        ctrlLowOctave: useSettings.getState().ctrlLowOctave,
      });
      if (!command || command.type === 'pressKey') return;
      if (shouldPreventDefault(input)) event.preventDefault();
      commands.run(command);
    };

    // 잡는 단계(capture)에서 듣는다: 빠르기 펼침 같은 Radix 조각은 Esc 를 자기가 먼저 닫는데, 그러면 "펼침이 열려 있었는가"를
    // 못 보고 Esc 가 재생까지 멈춰 버린다. 먼저 보고 나서 조각이 닫게 둔다(keyCommand 가 overlayOpen 이면 Esc 를 무시한다).
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
}
