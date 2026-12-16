// 수업 화면의 키보드 (설계서 6.4). 키 → 명령은 input/keyboardMap 의 표가, 명령 → 일은 input/commands 가 한다.
// 여기는 둘을 창(window)의 keydown·keyup 에 잇는 곳이다. 명령 한 벌(state/lessonInput)은 건반 카드의 마우스 입력과 나눠 쓴다.
import { useEffect } from 'react';
import { keyCommand, keyInputOf, keyUpCommand, shouldPreventDefault } from '../../input/keyboardMap';
import { releaseAllOnLeave } from '../../input/pointer';
import { lessonCommands } from '../../state/lessonInput';
import { selectScreen, useLesson } from '../../state/lessonStore';
import { useSession } from '../../state/sessionStore';
import { useSettings } from '../../state/settingsStore';

export function useLessonKeys(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const lesson = useLesson.getState();
      const input = keyInputOf(event);
      const { lessonId, perLesson } = useSession.getState();
      const command = keyCommand(input, {
        screen: selectScreen(lesson),
        overlayOpen: lesson.dialog !== null || lesson.tempoOpen,
        activity: lesson.activity,
        octave: perLesson[lessonId]?.octave ?? 0,
        ctrlLowOctave: useSettings.getState().ctrlLowOctave,
      });
      if (!command) return;
      if (shouldPreventDefault(input)) event.preventDefault();
      lessonCommands().run(command);
    };

    // 숫자키를 떼면 언제나 그 입력을 뗀다(누른 뒤 Shift 를 놓았거나 펼침이 열렸어도 눌린 음이 남지 않게)
    const onKeyUp = (event: KeyboardEvent) => {
      const command = keyUpCommand(event.code);
      if (command) lessonCommands().run(command);
    };

    // 잡는 단계(capture)에서 듣는다: 빠르기 펼침 같은 Radix 조각은 Esc 를 자기가 먼저 닫는데, 그러면 "펼침이 열려 있었는가"를
    // 못 보고 Esc 가 재생까지 멈춰 버린다. 먼저 보고 나서 조각이 닫게 둔다(keyCommand 가 overlayOpen 이면 Esc 를 무시한다).
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    // 창을 바꾸거나 탭이 숨으면 keyup·pointerup 이 오지 않으니 눌린 음을 모두 뗀 것으로 한다
    const stopWatching = releaseAllOnLeave(lessonCommands(), window, document);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      stopWatching();
    };
  }, []);
}
