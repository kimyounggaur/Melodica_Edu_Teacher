// 마우스·터치로 건반 누르기 (설계서 6.4 '마우스', 결정 6: 마우스 우선).
// 건반은 누르는 동안 소리, 떼면 끝이다. 건반 밖으로 나가거나 취소되거나 창을 바꾸면 뗀 것으로 본다.
// 누른 채 다른 건반으로 미끄러지는 연주(글리산도)는 만들지 않는다. 소리를 시작하는 것은 pointerdown 뿐이다.
// 끌기·길게 누르기·두 손가락 동작 같은 터치 전용 동작도 없다.
//
// 좌표는 여기서 다루지 않는다. 어느 건반을 눌렀는지는 건반 그림이 정하고(검은건반 먼저),
// 화면 좌표를 무대 좌표로 바꾸는 일은 stage/pointer.ts 가 한다.
import type { Commands } from './commands';

/** 마우스·터치 입력의 이름. 1.x 와 같은 'pointer:번호' 꼴. */
export const pointerSource = (pointerId: number): string => `pointer:${pointerId}`;

/** PointerEvent 의 필요한 부분 */
export type PointerEventLike = { pointerId: number; button: number };

/** 건반 한 개에 달 핸들러. React 의 onPointerDown·onPointerUp·onPointerLeave·onPointerCancel 에 그대로 넘긴다. */
export function pointerKeyHandlers(midi: number, commands: Pick<Commands, 'pressKey' | 'releaseKey'>) {
  const release = (e: PointerEventLike) => commands.releaseKey(pointerSource(e.pointerId));
  return {
    // 마우스 왼쪽 버튼(터치·펜은 접촉)만. 오른쪽·가운데 버튼은 소리를 내지 않는다.
    onPointerDown: (e: PointerEventLike) => {
      if (e.button === 0) commands.pressKey(midi, pointerSource(e.pointerId));
    },
    // 이미 뗀 입력이 다시 올 수 있다(pointerup 뒤의 pointerleave). 명령이 두 번째부터는 아무것도 하지 않는다.
    onPointerUp: release,
    onPointerLeave: release,
    onPointerCancel: release,
  };
}

type Listenable = {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
};

/**
 * 창을 바꾸면 눌린 음을 모두 뗀 것으로 한다. 창이 포커스를 잃으면 keyup·pointerup 이 오지 않아
 * 건반이 눌린 채 소리가 남기 때문이다. 해제 함수를 돌려준다.
 */
export function releaseAllOnLeave(
  commands: Pick<Commands, 'releaseAll'>,
  win: Listenable,
  doc: Listenable & { readonly hidden: boolean },
): () => void {
  const onBlur = () => commands.releaseAll();
  const onVisibility = () => {
    if (doc.hidden) commands.releaseAll();
  };
  win.addEventListener('blur', onBlur);
  doc.addEventListener('visibilitychange', onVisibility);
  return () => {
    win.removeEventListener('blur', onBlur);
    doc.removeEventListener('visibilitychange', onVisibility);
  };
}
