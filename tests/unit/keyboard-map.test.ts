import { describe, expect, test } from 'vitest';
import type { Activity } from '../../src/engine/soundPolicy';
import {
  DIGIT_NOTES,
  digitMidi,
  keyCommand,
  keyInputOf,
  keySource,
  keyUpCommand,
  shouldPreventDefault,
  type KeyContext,
  type KeyEventLike,
  type KeyInput,
} from '../../src/input/keyboardMap';

// 설계서 6.4의 키 표 전체. 입력(KeyInput)과 상황(KeyContext)을 직접 만들어 넣으므로 브라우저가 필요 없다.

const key = (code: string, extra: Partial<KeyInput> = {}): KeyInput => ({
  code,
  shiftKey: false,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  repeat: false,
  isComposing: false,
  inInput: false,
  onButton: false,
  ...extra,
});
const ctx = (extra: Partial<KeyContext> = {}): KeyContext => ({ screen: 'lesson', overlayOpen: false, activity: 'look', octave: 0, ctrlLowOctave: false, ...extra });

const BASE = [60, 62, 64, 65, 67, 69, 71, 72]; // 도 레 미 파 솔 라 시 높은 도 (C4~C5)
const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8];
const FAMILIES = ['Digit', 'Numpad'] as const;
const OCTAVES = [-1, 0, 1] as const;

describe('숫자키 1~8 (숫자 줄·숫자판)', () => {
  test('음 배열은 도 레 미 파 솔 라 시 높은 도', () => {
    expect([...DIGIT_NOTES]).toEqual(BASE);
  });

  test('지금 옥타브에서 1~8 = 도~높은 도, 이름은 keyboard:코드', () => {
    for (const octave of OCTAVES) {
      for (const family of FAMILIES) {
        for (const n of NUMBERS) {
          const code = `${family}${n}`;
          expect(keyCommand(key(code), ctx({ octave })), `${code} 옥타브 ${octave}`).toEqual({
            type: 'pressKey',
            midi: BASE[n - 1] + octave * 12,
            source: `keyboard:${code}`,
          });
        }
      }
    }
  });

  test('Shift + 1~8 = 도(C4)에서 한 옥타브 위. 지금 옥타브가 달라도 같다 (1.x 와 같음)', () => {
    for (const octave of OCTAVES) {
      for (const n of NUMBERS) {
        const command = keyCommand(key(`Digit${n}`, { shiftKey: true }), ctx({ octave }));
        expect(command, `Shift+${n} 옥타브 ${octave}`).toMatchObject({ type: 'pressKey', midi: BASE[n - 1] + 12 });
      }
    }
  });

  test('설계서의 예: 기본 옥타브에서 Shift+2 = D5', () => {
    expect(keyCommand(key('Digit2', { shiftKey: true }), ctx())).toMatchObject({ type: 'pressKey', midi: 74 });
  });

  test("Ctrl + 1~8 = 한 옥타브 아래. 설정 'Ctrl 낮은 옥타브'를 켰을 때만", () => {
    for (const octave of OCTAVES) {
      for (const n of NUMBERS) {
        const code = `Numpad${n}`;
        expect(keyCommand(key(code, { ctrlKey: true }), ctx({ octave, ctrlLowOctave: true })), `Ctrl+${code}`).toMatchObject({ type: 'pressKey', midi: BASE[n - 1] - 12 });
        expect(keyCommand(key(code, { ctrlKey: true }), ctx({ octave, ctrlLowOctave: false })), `Ctrl+${code} 설정 끔`).toBeNull();
      }
    }
  });

  test('Shift 와 Ctrl 을 함께 누르면 무시 (설정을 켜도)', () => {
    expect(keyCommand(key('Digit1', { shiftKey: true, ctrlKey: true }), ctx({ ctrlLowOctave: true }))).toBeNull();
    expect(keyCommand(key('Numpad1', { shiftKey: true, ctrlKey: true }), ctx({ ctrlLowOctave: false }))).toBeNull();
  });

  test('누를 수 있는 음은 언제나 C3~C6 안이다 (건반 세 범위 밖의 음이 나지 않음)', () => {
    const midis: number[] = [];
    for (const octave of OCTAVES) {
      for (const n of NUMBERS) {
        for (const mod of [{}, { shiftKey: true }, { ctrlKey: true }]) {
          const command = keyCommand(key(`Digit${n}`, mod), ctx({ octave, ctrlLowOctave: true }));
          if (command?.type === 'pressKey') midis.push(command.midi);
        }
      }
    }
    expect(midis.length).toBe(3 * 8 * 3);
    expect(Math.min(...midis)).toBe(48); // C3
    expect(Math.max(...midis)).toBe(84); // C6
  });

  test('확인 화면에서도 같다', () => {
    expect(keyCommand(key('Digit5'), ctx({ screen: 'check', activity: 'check' }))).toEqual({ type: 'pressKey', midi: 67, source: 'keyboard:Digit5' });
    expect(keyCommand(key('Digit5', { shiftKey: true }), ctx({ screen: 'check', activity: 'check' }))).toMatchObject({ midi: 79 });
    expect(keyCommand(key('Digit5', { ctrlKey: true }), ctx({ screen: 'check', activity: 'check', ctrlLowOctave: true }))).toMatchObject({ midi: 55 });
  });

  test('1~8 이 아닌 숫자(0·9)와 다른 키는 숫자키로 보지 않는다', () => {
    for (const code of ['Digit9', 'Numpad9', 'Numpad0', 'Digit10', 'KeyA', 'NumpadAdd', 'Minus']) {
      expect(digitMidi(code, false, false, 0), code).toBeNull();
    }
    expect(digitMidi('Digit1', false, false, 0)).toBe(60);
  });

  test('범위(0~127) 밖의 음은 만들지 않는다', () => {
    // 옥타브 값이 범위 밖으로 들어와도 MIDI 범위를 벗어난 음이 나가지 않게 막는다. 경계: 127 까지는 허용, 128 부터 막음.
    expect(digitMidi('Digit1', false, false, 5 as never)).toBe(120); // 60 + 60
    expect(digitMidi('Digit8', false, false, 5 as never)).toBeNull(); // 72 + 60 = 132
    expect(digitMidi('Digit1', false, false, 6 as never)).toBeNull(); // 60 + 72 = 132
    expect(digitMidi('Digit1', false, false, -5 as never)).toBe(0); // 60 − 60
    expect(digitMidi('Digit1', false, false, -6 as never)).toBeNull(); // 60 − 72 = −12
  });
});

describe('0 · Space · Esc · 문제 이동', () => {
  test('0 = 정지 (수업 화면). 확인 화면에는 없고, Shift·Ctrl 과 함께면 무시. 숫자판 0 도 아님', () => {
    expect(keyCommand(key('Digit0'), ctx())).toEqual({ type: 'stop' });
    expect(keyCommand(key('Digit0'), ctx({ screen: 'check', activity: 'check' }))).toBeNull();
    expect(keyCommand(key('Digit0', { shiftKey: true }), ctx())).toBeNull();
    expect(keyCommand(key('Digit0', { ctrlKey: true }), ctx({ ctrlLowOctave: true }))).toBeNull();
    expect(keyCommand(key('Numpad0'), ctx())).toBeNull();
  });

  test('Space = 지금 활동 버튼을 누른 것과 같음. 보기일 때는 시범 듣기', () => {
    const expectations: Array<[Activity, Activity]> = [
      ['look', 'listen'],
      ['hands', 'hands'],
      ['listen', 'listen'],
      ['play', 'play'],
    ];
    for (const [now, pressed] of expectations) {
      expect(keyCommand(key('Space'), ctx({ activity: now })), now).toEqual({ type: 'activity', name: pressed });
    }
  });

  test('Space: 확인 화면에는 없음 · 버튼에 포커스면 브라우저가 그 버튼을 누름 · Shift·Ctrl 과 함께면 무시', () => {
    expect(keyCommand(key('Space'), ctx({ screen: 'check', activity: 'check' }))).toBeNull();
    expect(keyCommand(key('Space'), ctx({ activity: 'check' }))).toBeNull();
    expect(keyCommand(key('Space'), ctx({ screen: 'check', activity: 'play' }))).toBeNull(); // 화면이 정한다: 확인 화면에는 Space 가 없음
    expect(keyCommand(key('Space', { onButton: true }), ctx({ activity: 'play' }))).toBeNull();
    expect(keyCommand(key('Space', { shiftKey: true }), ctx({ activity: 'play' }))).toBeNull();
    expect(keyCommand(key('Space', { ctrlKey: true }), ctx({ activity: 'play' }))).toBeNull();
  });

  test('Esc: 수업 화면 = 정지 + 메모 닫기, 확인 화면 = 정지, 대화상자·펼침이 열려 있으면 부품이 스스로 닫음', () => {
    expect(keyCommand(key('Escape'), ctx())).toEqual({ type: 'escape' });
    expect(keyCommand(key('Escape'), ctx({ screen: 'check', activity: 'check' }))).toEqual({ type: 'stop' });
    expect(keyCommand(key('Escape'), ctx({ overlayOpen: true }))).toBeNull();
    expect(keyCommand(key('Escape'), ctx({ screen: 'check', activity: 'check', overlayOpen: true }))).toBeNull();
  });

  test('PageUp · ← = 이전 문제, PageDown · → = 다음 문제 (확인 화면만)', () => {
    const check = ctx({ screen: 'check', activity: 'check' });
    for (const code of ['PageUp', 'ArrowLeft']) expect(keyCommand(key(code), check), code).toEqual({ type: 'prevQuestion' });
    for (const code of ['PageDown', 'ArrowRight']) expect(keyCommand(key(code), check), code).toEqual({ type: 'nextQuestion' });
    for (const code of ['PageUp', 'ArrowLeft', 'PageDown', 'ArrowRight']) {
      expect(keyCommand(key(code), ctx()), `${code} 수업 화면`).toBeNull();
    }
  });

  test('문제 이동·정지 키는 Shift·Ctrl·Alt·Meta 와 함께면 무시 (Alt+← 는 브라우저 뒤로 가기)', () => {
    const check = ctx({ screen: 'check', activity: 'check' });
    for (const mod of [{ shiftKey: true }, { ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      for (const code of ['PageUp', 'PageDown', 'ArrowLeft', 'ArrowRight']) {
        expect(keyCommand(key(code, mod), check), `${code} ${JSON.stringify(mod)}`).toBeNull();
      }
      expect(keyCommand(key('Digit0', mod), ctx()), `0 ${JSON.stringify(mod)}`).toBeNull();
    }
  });

  test('표에 없는 키는 처리하지 않는다 (Tab 은 브라우저가 포커스를 옮김)', () => {
    for (const code of ['Tab', 'Enter', 'KeyA', 'KeyP', 'F5', 'Backspace', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Digit9', 'Numpad9']) {
      expect(keyCommand(key(code), ctx()), code).toBeNull();
      expect(keyCommand(key(code), ctx({ screen: 'check', activity: 'check' })), `${code} 확인`).toBeNull();
    }
  });
});

describe('모든 키에 공통인 무시 규칙', () => {
  // 처리되는 키들(기준 입력·상황). 각 규칙을 하나씩 걸어서 모두 무시되는지 확인한다.
  const lesson = ctx({ activity: 'play' });
  const check = ctx({ screen: 'check', activity: 'check' });
  const live: Array<{ name: string; input: KeyInput; context: KeyContext; modifiers: boolean }> = [
    { name: '1', input: key('Digit1'), context: lesson, modifiers: true },
    { name: 'Shift+2', input: key('Digit2', { shiftKey: true }), context: lesson, modifiers: true },
    { name: '숫자판 3', input: key('Numpad3'), context: check, modifiers: true },
    { name: '0', input: key('Digit0'), context: lesson, modifiers: true },
    { name: 'Space', input: key('Space'), context: lesson, modifiers: true },
    { name: 'PageDown', input: key('PageDown'), context: check, modifiers: true },
    { name: '→', input: key('ArrowRight'), context: check, modifiers: true },
    { name: 'Esc(수업)', input: key('Escape'), context: lesson, modifiers: false },
    { name: 'Esc(확인)', input: key('Escape'), context: check, modifiers: false },
  ];

  test('기준 입력은 모두 명령이 된다', () => {
    for (const { name, input, context } of live) expect(keyCommand(input, context), name).not.toBeNull();
  });

  test('한글 입력 중(isComposing)이면 무시', () => {
    for (const { name, input, context } of live) expect(keyCommand({ ...input, isComposing: true }, context), name).toBeNull();
  });

  test('입력 칸에 포커스가 있으면 무시', () => {
    for (const { name, input, context } of live) expect(keyCommand({ ...input, inInput: true }, context), name).toBeNull();
  });

  test('키를 누르고 있어 반복되는 입력(repeat)은 무시', () => {
    for (const { name, input, context } of live) expect(keyCommand({ ...input, repeat: true }, context), name).toBeNull();
  });

  test('대화상자·펼침이 열려 있으면 모두 무시', () => {
    for (const { name, input, context } of live) expect(keyCommand(input, { ...context, overlayOpen: true }), name).toBeNull();
  });

  test('Alt·Meta 와 함께 누르면 무시', () => {
    // Esc 는 1.x 처럼 Alt·Meta 확인보다 먼저 처리된다(Alt+Esc 는 창 전환이라 어차피 창이 포커스를 잃음). 표 밖이라 제외.
    for (const { name, input, context } of live.filter(x => x.modifiers)) {
      expect(keyCommand({ ...input, altKey: true }, context), `${name} +Alt`).toBeNull();
      expect(keyCommand({ ...input, metaKey: true }, context), `${name} +Meta`).toBeNull();
    }
  });

  test('시작 화면에서는 모두 무시 (누를 건반이 없음)', () => {
    for (const { name, input, context } of live) expect(keyCommand(input, { ...context, screen: 'start' }), name).toBeNull();
  });
});

describe('keyup · 기본 동작 · DOM 이벤트 바꾸기', () => {
  test('숫자키를 떼면 같은 이름의 입력을 뗀다 (누를 때와 같은 source)', () => {
    for (const family of FAMILIES) {
      for (const n of NUMBERS) {
        const code = `${family}${n}`;
        const down = keyCommand(key(code), ctx());
        expect(keyUpCommand(code), code).toEqual({ type: 'releaseKey', source: keySource(code) });
        expect(down).toMatchObject({ source: keySource(code) });
      }
    }
  });

  test('숫자키가 아닌 키를 떼도 명령이 없다', () => {
    for (const code of ['Space', 'Digit0', 'Numpad0', 'Digit9', 'Numpad9', 'Escape', 'PageDown', 'ArrowRight', 'KeyA', 'Tab']) expect(keyUpCommand(code), code).toBeNull();
  });

  test('Esc 만 기본 동작을 막지 않는다', () => {
    expect(shouldPreventDefault({ code: 'Escape' })).toBe(false);
    for (const code of ['Space', 'Digit0', 'Digit1', 'Numpad8', 'PageDown', 'ArrowLeft']) expect(shouldPreventDefault({ code }), code).toBe(true);
  });

  const event = (target: unknown, extra: Partial<KeyEventLike> = {}): KeyEventLike => ({
    code: 'Space',
    shiftKey: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    repeat: false,
    isComposing: false,
    target,
    ...extra,
  });
  // closest 에 어떤 선택자가 오는지만 보는 가짜 요소. 선택자 문자열이 실제 DOM 에서 맞게 걸리는지는
  // 여기서 확인하지 않는다(브라우저가 필요함): 화면 테스트(N4-3)에서 입력 칸·버튼에 포커스를 두고 확인한다.
  const element = (matches: (selector: string) => boolean) => ({ closest: (selector: string) => (matches(selector) ? {} : null) });

  test('KeyboardEvent 의 값을 그대로 옮기고, 입력 칸·버튼 안인지는 target.closest 로 안다', () => {
    const none = keyInputOf(event(element(() => false), { code: 'Digit3', shiftKey: true, repeat: true, isComposing: true }));
    expect(none).toEqual({ code: 'Digit3', shiftKey: true, ctrlKey: false, altKey: false, metaKey: false, repeat: true, isComposing: true, inInput: false, onButton: false });

    const inInput = keyInputOf(event(element(s => s.includes('input') && s.includes('textarea'))));
    expect(inInput).toMatchObject({ inInput: true, onButton: false });

    const onButton = keyInputOf(event(element(s => s.startsWith('button'))));
    expect(onButton).toMatchObject({ inInput: false, onButton: true });
  });

  test('target 이 요소가 아니어도(문서·창·없음) 오류 없이 입력 칸·버튼이 아닌 것으로 본다', () => {
    for (const target of [null, undefined, {}, { closest: 'x' }, 42]) {
      expect(keyInputOf(event(target)), String(target)).toMatchObject({ inInput: false, onButton: false });
    }
  });
});
