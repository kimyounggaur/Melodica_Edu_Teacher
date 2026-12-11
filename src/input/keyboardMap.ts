// 키보드·발표용 리모컨 → 명령 (설계서 6.4의 표). 1.x 단축키를 유지하고 리모컨 키를 더했다.
// 브라우저 이벤트를 몰라도 표 전체를 시험할 수 있게 순수 함수로 만들었다. 판단은 KeyboardEvent.code 로 한다
// (한글·영문 자판과 상관없이 같은 키. 숫자 줄과 숫자판은 다른 source 로 구분한다).
import type { Activity } from '../engine/soundPolicy';
import type { Command } from './commands';

/** 숫자키 1~8 이 내는 음: 도 레 미 파 솔 라 시 높은 도 (옥타브 0 일 때 C4~C5) */
export const DIGIT_NOTES = [60, 62, 64, 65, 67, 69, 71, 72] as const;

const DIGIT_CODE = /^(?:Digit|Numpad)([1-8])$/;
const INPUT_SELECTOR = 'input,textarea,select,[contenteditable=true]';
const BUTTON_SELECTOR = 'button,[role="button"],a[href],summary';

export type Screen = 'start' | 'lesson' | 'check';
export type OctaveStep = -1 | 0 | 1;

export type KeyInput = {
  /** KeyboardEvent.code */
  code: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  /** 윈도·커맨드 키 */
  metaKey: boolean;
  /** 키를 누르고 있어 반복되는 입력 */
  repeat: boolean;
  /** 한글 입력 중 */
  isComposing: boolean;
  /** 입력 칸(input·textarea·select·contenteditable) 안에 포커스가 있음 */
  inInput: boolean;
  /** 버튼 위에 포커스가 있음. Space 는 브라우저가 그 버튼을 누른 것으로 처리한다. */
  onButton: boolean;
};

export type KeyContext = {
  screen: Screen;
  /** 대화상자나 펼침(팝오버)이 열려 있음. 이때는 모든 키를 무시한다(닫기·포커스된 버튼 누르기는 부품이 한다). */
  overlayOpen: boolean;
  /** 지금 활동 */
  activity: Activity;
  /** 지금 옥타브(낮게 −1 · 기본 0 · 높게 +1) */
  octave: OctaveStep;
  /** 설정 'Ctrl 낮은 옥타브' */
  ctrlLowOctave: boolean;
};

/** 건반을 누른 입력의 이름. 같은 이름으로 keyup 이 와서 그 음을 뗀다. 1.x 와 같은 'keyboard:코드' 꼴. */
export const keySource = (code: string): string => `keyboard:${code}`;

/**
 * 숫자키가 내는 음. 숫자 줄·숫자판의 1~8 이 아니면 null.
 * Shift 는 도(C4)에서 한 옥타브 위, Ctrl 은 한 옥타브 아래로 정해 둔다(1.x 와 같음): 지금 옥타브에 더하지 않는다.
 * 그래서 누를 수 있는 음은 언제나 C3~C6(옥타브 −1·0·+1 세 범위) 안에 있고, 건반에 없는 음이 나지 않는다.
 */
export function digitMidi(code: string, shiftKey: boolean, ctrlKey: boolean, octave: OctaveStep): number | null {
  const match = DIGIT_CODE.exec(code);
  if (!match) return null;
  const step = shiftKey ? 1 : ctrlKey ? -1 : octave;
  const midi = DIGIT_NOTES[Number(match[1]) - 1] + step * 12;
  return midi >= 0 && midi <= 127 ? midi : null;
}

/**
 * keydown 한 번 → 명령. 처리하지 않는 키(null)는 브라우저가 평소대로 다룬다(Tab 포커스 이동 등).
 * 명령을 돌려받았으면 호출하는 쪽이 shouldPreventDefault() 에 따라 기본 동작을 막고 실행한다.
 */
export function keyCommand(key: KeyInput, ctx: KeyContext): Command | null {
  if (key.isComposing || key.inInput || key.repeat) return null;
  if (ctx.screen === 'start') return null;

  if (key.code === 'Escape') {
    if (ctx.overlayOpen) return null; // 대화상자·펼침은 Esc 로 스스로 닫힌다(설계서 6.4의 셋째 열)
    return ctx.screen === 'check' ? { type: 'stop' } : { type: 'escape' };
  }
  if (ctx.overlayOpen || key.altKey || key.metaKey) return null;

  const plain = !key.shiftKey && !key.ctrlKey;
  switch (key.code) {
    case 'Space':
      // 지금 활동 버튼을 누른 것과 같다. 보기일 때는 시범 듣기. 확인 화면에는 없다.
      // Shift·Ctrl 과 함께 누른 Space 는 한글 전환 키로 쓰는 PC 가 있어 처리하지 않는다.
      if (!plain || key.onButton || ctx.screen !== 'lesson' || ctx.activity === 'check') return null;
      return { type: 'activity', name: ctx.activity === 'look' ? 'listen' : ctx.activity };
    case 'Digit0':
      return plain && ctx.screen === 'lesson' ? { type: 'stop' } : null;
    case 'PageUp':
    case 'ArrowLeft':
      return plain && ctx.screen === 'check' ? { type: 'prevQuestion' } : null;
    case 'PageDown':
    case 'ArrowRight':
      return plain && ctx.screen === 'check' ? { type: 'nextQuestion' } : null;
  }

  // 숫자키 1~8
  if (key.shiftKey && key.ctrlKey) return null;
  if (key.ctrlKey && !ctx.ctrlLowOctave) return null;
  const midi = digitMidi(key.code, key.shiftKey, key.ctrlKey, ctx.octave);
  return midi === null ? null : { type: 'pressKey', midi, source: keySource(key.code) };
}

/**
 * keyup → 명령. 숫자키를 뗄 때는 언제나 그 입력을 뗀다. 누른 뒤에 Shift 를 놓았거나 대화상자가 열렸어도
 * 눌린 음이 남지 않도록, 일부러 keyCommand 의 무시 규칙을 거치지 않는다.
 */
export function keyUpCommand(code: string): Command | null {
  return DIGIT_CODE.test(code) ? { type: 'releaseKey', source: keySource(code) } : null;
}

/** Esc 는 기본 동작을 막지 않는다(1.x 와 같음). 나머지 처리한 키는 막는다(Space 가 버튼을 누르거나 화면이 밀리지 않게). */
export const shouldPreventDefault = (key: Pick<KeyInput, 'code'>): boolean => key.code !== 'Escape';

/** KeyboardEvent 의 필요한 부분. 시험에서는 가짜 객체를 쓴다. */
export type KeyEventLike = {
  code: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  repeat: boolean;
  isComposing: boolean;
  target: unknown;
};

/** 브라우저 KeyboardEvent → KeyInput */
export function keyInputOf(e: KeyEventLike): KeyInput {
  const target = e.target as { closest?: (selector: string) => unknown } | null;
  const inside = (selector: string) => typeof target?.closest === 'function' && target.closest(selector) !== null;
  return {
    code: e.code,
    shiftKey: e.shiftKey,
    ctrlKey: e.ctrlKey,
    altKey: e.altKey,
    metaKey: e.metaKey,
    repeat: e.repeat,
    isComposing: e.isComposing,
    inInput: inside(INPUT_SELECTOR),
    onButton: inside(BUTTON_SELECTOR),
  };
}
