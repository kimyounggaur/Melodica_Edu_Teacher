import { describe, expect, test } from 'vitest';
import type { Activity, SoundSettings } from '../../src/engine/soundPolicy';
import { createCommands, inRange, rangeContaining, type Command, type CommandPorts, type KeyRange } from '../../src/input/commands';
import { keyCommand, keyUpCommand, type KeyContext, type KeyInput } from '../../src/input/keyboardMap';
import { KeyOwnership } from '../../src/input/ownership';
import { pointerKeyHandlers, pointerSource, releaseAllOnLeave } from '../../src/input/pointer';

// 입력 명령의 흐름(설계서 N2-3): 소리 장치 깨우기 → 범위 확인 → 소유권 기록 → 소리.
// 엔진·화면 상태는 아직 없으므로 CommandPorts 를 기록 장치로 꽂아 호출 순서를 본다.

type State = { activity: Activity; settings: SoundSettings; range: KeyRange };
const ON: SoundSettings = { soundOn: true, countIn: true, followGuide: true, metronome: true };

function harness(init: Partial<State> = {}) {
  const state: State = { activity: 'look', settings: ON, range: { low: 60, high: 72 }, ...init };
  const log: string[] = [];
  const ports: CommandPorts = {
    ensureAudio: () => void log.push('ensureAudio'),
    context: () => ({ activity: state.activity, settings: state.settings, range: state.range }),
    showRange: r => void log.push(`showRange ${r.low}-${r.high}`),
    setPressed: m => void log.push(`setPressed ${m}`),
    audition: (m, s) => void log.push(`audition ${m} ${s}`),
    release: s => void log.push(`release ${s}`),
    stop: () => void log.push('stop'),
    activity: n => void log.push(`activity ${n}`),
    nextQuestion: () => void log.push('nextQuestion'),
    prevQuestion: () => void log.push('prevQuestion'),
    closeMemo: () => void log.push('closeMemo'),
  };
  const ownership = new KeyOwnership();
  const commands = createCommands(ports, ownership);
  const take = () => log.splice(0, log.length);
  return { state, log, take, ownership, commands };
}

const input = (code: string, extra: Partial<KeyInput> = {}): KeyInput => ({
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
const keyContext = (extra: Partial<KeyContext> = {}): KeyContext => ({ screen: 'lesson', overlayOpen: false, activity: 'look', octave: 0, ctrlLowOctave: false, ...extra });

describe('KeyOwnership: 같은 음 두 입력 (원 설계서 18.6-5, 1.x 계약 테스트의 규칙)', () => {
  test('마지막에 누른 입력이 음을 가진다', () => {
    const o = new KeyOwnership();
    o.press('keyboard:Digit1', 60);
    expect(o.pressed).toBe(60);
    o.press('pointer:7', 62);
    expect(o.pressed).toBe(62);
  });

  test('앞 입력을 놓아도 새 입력의 눌림이 그대로 남는다', () => {
    const o = new KeyOwnership();
    o.press('keyboard:Digit1', 60);
    o.press('pointer:7', 62);
    expect(o.release('keyboard:Digit1')).toEqual({ held: true, clearsPressed: false });
    expect(o.pressed).toBe(62);
    expect(o.release('pointer:7')).toEqual({ held: true, clearsPressed: true });
    expect(o.pressed).toBeNull();
  });

  test('새 입력을 놓아도 옛 입력의 눌림이 되살아나지 않는다 (옛 입력은 아직 눌려 있어도)', () => {
    const o = new KeyOwnership();
    o.press('keyboard:Digit1', 60);
    o.press('pointer:7', 62);
    expect(o.release('pointer:7')).toEqual({ held: true, clearsPressed: true });
    expect(o.pressed).toBeNull();
    expect(o.sources).toEqual(['keyboard:Digit1']);
    // 옛 입력을 놓으면 아무것도 지우지 않는다(이미 비어 있음)
    expect(o.release('keyboard:Digit1')).toEqual({ held: true, clearsPressed: false });
    expect(o.pressed).toBeNull();
  });

  test('같은 음을 두 입력이 누른 경우도 같다', () => {
    const o = new KeyOwnership();
    o.press('keyboard:Digit1', 60);
    o.press('pointer:3', 60);
    expect(o.release('keyboard:Digit1').clearsPressed).toBe(false);
    expect(o.pressed).toBe(60);
    expect(o.release('pointer:3').clearsPressed).toBe(true);
    expect(o.pressed).toBeNull();
  });

  test('누르지 않던 입력을 놓으면 아무 일도 없다 (pointerup 뒤의 pointerleave)', () => {
    const o = new KeyOwnership();
    o.press('pointer:7', 62);
    expect(o.release('pointer:7')).toEqual({ held: true, clearsPressed: true });
    expect(o.release('pointer:7')).toEqual({ held: false, clearsPressed: false });
    expect(o.release('keyboard:Digit9')).toEqual({ held: false, clearsPressed: false });
  });

  test('같은 입력이 다시 누르면 음을 바꾼다', () => {
    const o = new KeyOwnership();
    o.press('pointer:7', 62);
    o.press('pointer:7', 64);
    expect(o.pressed).toBe(64);
    expect(o.sources).toEqual(['pointer:7']);
  });

  test('clear 는 모두 뗀 것으로 한다', () => {
    const o = new KeyOwnership();
    o.press('keyboard:Digit1', 60);
    o.press('pointer:7', 62);
    o.clear();
    expect(o.pressed).toBeNull();
    expect(o.sources).toEqual([]);
    expect(o.release('pointer:7').held).toBe(false);
  });
});

describe('범위: 1.x 와 같은 옥타브 단위', () => {
  test('rangeContaining 은 도(C4=60)에서 시작하는 한 옥타브 + 1', () => {
    expect(rangeContaining(60)).toEqual({ low: 60, high: 72 });
    expect(rangeContaining(71)).toEqual({ low: 60, high: 72 });
    expect(rangeContaining(72)).toEqual({ low: 72, high: 84 });
    expect(rangeContaining(74)).toEqual({ low: 72, high: 84 });
    expect(rangeContaining(59)).toEqual({ low: 48, high: 60 });
    expect(rangeContaining(48)).toEqual({ low: 48, high: 60 });
    expect(rangeContaining(47)).toEqual({ low: 36, high: 48 });
  });

  test('inRange 는 양 끝을 포함한다', () => {
    const r = { low: 60, high: 72 };
    expect([59, 60, 66, 72, 73].map(m => inRange(m, r))).toEqual([false, true, true, true, false]);
  });
});

describe('pressKey: ensureAudio → 범위 확인 → 소유권 → 소리', () => {
  test('범위 안의 숫자키: 소리 장치를 깨우고 눌림을 표시하고 소리를 낸다', () => {
    const { commands, take } = harness();
    commands.run(keyCommand(input('Digit1'), keyContext()) as Command);
    expect(take()).toEqual(['ensureAudio', 'setPressed 60', 'audition 60 keyboard:Digit1']);
  });

  test('범위 밖 숫자키(기본 옥타브에서 Shift+2 = D5): 옥타브(범위) 이동이 소리보다 먼저', () => {
    const { commands, take } = harness();
    const command = keyCommand(input('Digit2', { shiftKey: true }), keyContext());
    expect(command).toEqual({ type: 'pressKey', midi: 74, source: 'keyboard:Digit2' });
    commands.run(command as Command);
    const log = take();
    expect(log).toEqual(['ensureAudio', 'showRange 72-84', 'setPressed 74', 'audition 74 keyboard:Digit2']);
    expect(log.indexOf('showRange 72-84')).toBeLessThan(log.indexOf('audition 74 keyboard:Digit2'));
  });

  test('낮은 쪽으로 벗어나도 같다 (Ctrl+1 = C3, 범위 C4~C5)', () => {
    const { commands, take } = harness();
    commands.run(keyCommand(input('Digit1', { ctrlKey: true }), keyContext({ ctrlLowOctave: true })) as Command);
    expect(take()).toEqual(['ensureAudio', 'showRange 48-60', 'setPressed 48', 'audition 48 keyboard:Digit1']);
  });

  test('범위 안이면 범위를 옮기지 않는다 (양 끝 포함)', () => {
    const { commands, take } = harness();
    commands.pressKey(60, 'pointer:1');
    commands.pressKey(72, 'pointer:2');
    expect(take().filter(x => x.startsWith('showRange'))).toEqual([]);
  });

  test('소리 장치 깨우기는 언제나 맨 처음 (소리가 안 나는 경우에도)', () => {
    for (const init of [{ activity: 'hands' as const }, { settings: { ...ON, soundOn: false } }, { activity: 'play' as const }]) {
      const { commands, take } = harness(init);
      commands.pressKey(74, 'pointer:1');
      expect(take()[0], JSON.stringify(init)).toBe('ensureAudio');
    }
  });

  test('손연습이나 소리 끔에서도 범위 이동과 눌림 표시는 그대로, 소리만 없다', () => {
    for (const init of [{ activity: 'hands' as const }, { settings: { ...ON, soundOn: false } }]) {
      const { commands, take } = harness(init);
      commands.pressKey(74, 'keyboard:Digit2');
      expect(take(), JSON.stringify(init)).toEqual(['ensureAudio', 'showRange 72-84', 'setPressed 74']);
    }
  });

  test('활동별로 소리가 나는지는 soundPlan 을 따른다 (보기·시범 듣기·함께 연주·확인은 남, 손연습은 안 남)', () => {
    const heard = (activity: Activity) => {
      const { commands, take } = harness({ activity });
      commands.pressKey(62, 'pointer:1');
      return take().some(x => x.startsWith('audition'));
    };
    expect(['look', 'hands', 'listen', 'play', 'check'].map(a => heard(a as Activity))).toEqual([true, false, true, true, true]);
  });

  test('지금 활동·소리 설정·범위는 누를 때마다 새로 읽는다', () => {
    const { state, commands, take } = harness();
    commands.pressKey(60, 'pointer:1');
    expect(take()).toContain('audition 60 pointer:1');
    state.settings = { ...ON, soundOn: false };
    commands.pressKey(62, 'pointer:2');
    expect(take().some(x => x.startsWith('audition'))).toBe(false);
    state.settings = ON;
    state.range = { low: 72, high: 84 };
    commands.pressKey(60, 'pointer:3');
    expect(take()).toContain('showRange 60-72');
  });
});

describe('releaseKey · 같은 음 두 입력 · stop', () => {
  test('누른 입력을 놓으면 소리를 끝내고 눌림 표시를 지운다', () => {
    const { commands, take } = harness();
    commands.run(keyCommand(input('Digit3'), keyContext()) as Command);
    take();
    commands.run(keyUpCommand('Digit3') as Command);
    expect(take()).toEqual(['release keyboard:Digit3', 'setPressed null']);
  });

  test('앞 입력을 놓아도 새 입력의 눌림 표시를 지우지 않고, 새 입력을 놓으면 지운다', () => {
    const { commands, take } = harness();
    commands.pressKey(60, 'keyboard:Digit1');
    commands.pressKey(60, 'pointer:7'); // 같은 음을 마우스로도 누름
    take();
    commands.releaseKey('keyboard:Digit1');
    expect(take()).toEqual(['release keyboard:Digit1']); // 눌림 표시는 그대로(setPressed 없음)
    commands.releaseKey('pointer:7');
    expect(take()).toEqual(['release pointer:7', 'setPressed null']);
  });

  test('새 입력을 놓아도 옛 입력은 되살아나지 않는다', () => {
    const { commands, take, ownership } = harness();
    commands.pressKey(60, 'keyboard:Digit1');
    commands.pressKey(62, 'pointer:7');
    take();
    commands.releaseKey('pointer:7');
    expect(take()).toEqual(['release pointer:7', 'setPressed null']);
    expect(ownership.pressed).toBeNull();
    commands.releaseKey('keyboard:Digit1');
    expect(take()).toEqual(['release keyboard:Digit1']);
  });

  test('누르지 않은 입력을 놓으면 엔진도 화면도 건드리지 않는다', () => {
    const { commands, log } = harness();
    commands.releaseKey('keyboard:Digit5');
    commands.releaseKey('pointer:9');
    expect(log).toEqual([]);
  });

  test('정지: 재생과 소리를 끄고 눌림을 모두 지운다. 그 뒤 keyup 은 아무 일도 하지 않는다', () => {
    const { commands, take } = harness();
    commands.pressKey(60, 'keyboard:Digit1');
    commands.pressKey(62, 'pointer:7');
    take();
    commands.run({ type: 'stop' });
    expect(take()).toEqual(['stop', 'setPressed null']);
    commands.releaseKey('keyboard:Digit1');
    commands.releaseKey('pointer:7');
    expect(take()).toEqual([]);
  });

  test('Esc(수업 화면)는 정지한 다음 메모를 닫는다', () => {
    const { commands, take } = harness();
    commands.run(keyCommand(input('Escape'), keyContext()) as Command);
    expect(take()).toEqual(['stop', 'setPressed null', 'closeMemo']);
  });

  test('Esc(확인 화면)는 정지만 한다', () => {
    const { commands, take } = harness();
    commands.run(keyCommand(input('Escape'), keyContext({ screen: 'check', activity: 'check' })) as Command);
    expect(take()).toEqual(['stop', 'setPressed null']);
  });

  test('releaseAll 은 눌려 있는 입력을 눌린 순서대로 모두 떼고, 두 번째는 아무 일도 없다', () => {
    const { commands, take } = harness();
    commands.pressKey(60, 'keyboard:Digit1');
    commands.pressKey(62, 'pointer:7');
    commands.pressKey(64, 'keyboard:Digit3');
    take();
    commands.releaseAll();
    expect(take()).toEqual(['release keyboard:Digit1', 'release pointer:7', 'release keyboard:Digit3', 'setPressed null']);
    commands.releaseAll();
    expect(take()).toEqual([]);
  });
});

describe('run: 명령이 알맞은 곳으로 간다', () => {
  test('활동 · 다음 문제 · 이전 문제', () => {
    const { commands, take } = harness();
    commands.run({ type: 'activity', name: 'play' });
    commands.run({ type: 'nextQuestion' });
    commands.run({ type: 'prevQuestion' });
    expect(take()).toEqual(['activity play', 'nextQuestion', 'prevQuestion']);
  });

  test('키 표가 만든 명령으로 끝까지 간다 (Space, PageDown, ←)', () => {
    const { commands, take } = harness();
    commands.run(keyCommand(input('Space'), keyContext({ activity: 'look' })) as Command);
    commands.run(keyCommand(input('PageDown'), keyContext({ screen: 'check', activity: 'check' })) as Command);
    commands.run(keyCommand(input('ArrowLeft'), keyContext({ screen: 'check', activity: 'check' })) as Command);
    expect(take()).toEqual(['activity listen', 'nextQuestion', 'prevQuestion']);
  });
});

describe('마우스 (pointer.ts)', () => {
  test('입력 이름은 1.x 와 같은 pointer:번호', () => {
    expect(pointerSource(7)).toBe('pointer:7');
  });

  test('왼쪽 버튼으로 누르면 소리, 떼거나 건반 밖으로 나가거나 취소하면 끝', () => {
    for (const end of ['onPointerUp', 'onPointerLeave', 'onPointerCancel'] as const) {
      const { commands, take } = harness();
      const handlers = pointerKeyHandlers(64, commands);
      handlers.onPointerDown({ pointerId: 7, button: 0 });
      expect(take(), end).toEqual(['ensureAudio', 'setPressed 64', 'audition 64 pointer:7']);
      handlers[end]({ pointerId: 7, button: 0 });
      expect(take(), end).toEqual(['release pointer:7', 'setPressed null']);
    }
  });

  test('오른쪽·가운데 버튼은 소리를 내지 않는다', () => {
    const { commands, log } = harness();
    const handlers = pointerKeyHandlers(64, commands);
    handlers.onPointerDown({ pointerId: 1, button: 2 });
    handlers.onPointerDown({ pointerId: 1, button: 1 });
    expect(log).toEqual([]);
  });

  test('pointerup 뒤에 pointerleave 가 와도 한 번만 뗀다', () => {
    const { commands, take } = harness();
    const handlers = pointerKeyHandlers(64, commands);
    handlers.onPointerDown({ pointerId: 7, button: 0 });
    take();
    handlers.onPointerUp({ pointerId: 7, button: 0 });
    handlers.onPointerLeave({ pointerId: 7, button: 0 });
    expect(take()).toEqual(['release pointer:7', 'setPressed null']);
  });

  test('글리산도 없음: 건반 핸들러에는 누르기·떼기·나가기·취소 네 개뿐이고 pointerenter·pointermove 가 없다', () => {
    const { commands } = harness();
    expect(Object.keys(pointerKeyHandlers(60, commands)).sort()).toEqual(['onPointerCancel', 'onPointerDown', 'onPointerLeave', 'onPointerUp']);
  });

  test('누른 채 다른 건반으로 가면: 앞 건반은 떼고, 다음 건반은 새로 누르기 전에는 소리가 없다', () => {
    const { commands, take } = harness();
    const c4 = pointerKeyHandlers(60, commands);
    c4.onPointerDown({ pointerId: 1, button: 0 });
    take();
    c4.onPointerLeave({ pointerId: 1, button: 0 }); // D4 위로 미끄러져 감
    expect(take()).toEqual(['release pointer:1', 'setPressed null']); // D4 에는 pointerdown 이 없으므로 이어지는 소리가 없다
  });

  test('다른 손가락(다른 pointerId)의 입력은 서로 독립이다', () => {
    const { commands, take } = harness();
    pointerKeyHandlers(60, commands).onPointerDown({ pointerId: 1, button: 0 });
    pointerKeyHandlers(64, commands).onPointerDown({ pointerId: 2, button: 0 });
    take();
    pointerKeyHandlers(60, commands).onPointerUp({ pointerId: 1, button: 0 });
    expect(take()).toEqual(['release pointer:1']); // 마지막에 누른 입력(pointer:2)의 눌림 표시는 그대로
  });
});

describe('창을 바꾸면 눌린 음을 뗀다 (releaseAllOnLeave)', () => {
  const setup = () => {
    const win = new EventTarget();
    const doc = Object.assign(new EventTarget(), { hidden: false });
    let calls = 0;
    const off = releaseAllOnLeave({ releaseAll: () => void (calls += 1) }, win, doc);
    return { win, doc, off, calls: () => calls };
  };

  test('창이 포커스를 잃으면(blur) 모두 뗀다', () => {
    const { win, calls } = setup();
    win.dispatchEvent(new Event('blur'));
    expect(calls()).toBe(1);
  });

  test('탭이 가려질 때만(visibilitychange 에서 hidden) 모두 뗀다', () => {
    const { doc, calls } = setup();
    doc.dispatchEvent(new Event('visibilitychange')); // 다시 보이게 됨
    expect(calls()).toBe(0);
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(calls()).toBe(1);
  });

  test('해제하면 더는 부르지 않는다', () => {
    const { win, doc, off, calls } = setup();
    off();
    doc.hidden = true;
    win.dispatchEvent(new Event('blur'));
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(calls()).toBe(0);
  });
});
