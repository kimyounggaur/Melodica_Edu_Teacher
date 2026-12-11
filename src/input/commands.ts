// 입력 명령 (설계서 6.4, N2-3). 키보드·마우스·리모컨의 입력은 모두 여기 명령으로 바뀐다.
// 화면 컴포넌트는 명령만 부르고, 소리를 낼지는 soundPlan() 이 정한다(화면이 스스로 판단하지 않는다).
// 엔진(N2-2)과 화면 상태(N4-x)는 CommandPorts 로 꽂는다. 그 전에도 순서를 시험할 수 있다.
import { soundPlan, type Activity, type SoundSettings } from '../engine/soundPolicy';
import { KeyOwnership } from './ownership';

/** 건반·악보에 보이는 범위. 1.x 와 같이 낮은 도에서 한 옥타브 위 도까지(low ~ low+12). */
export type KeyRange = { low: number; high: number };

/** 이 음이 들어 있는 범위. 도(C4=60)에서 시작하는 옥타브 단위로 잡는다(1.x 와 같음). */
export function rangeContaining(midi: number): KeyRange {
  const low = Math.floor((midi - 60) / 12) * 12 + 60;
  return { low, high: low + 12 };
}

export function inRange(midi: number, range: KeyRange): boolean {
  return midi >= range.low && midi <= range.high;
}

/** 명령. 키 표(keyboardMap)가 만들고 createCommands().run 이 실행한다. */
export type Command =
  | { type: 'pressKey'; midi: number; source: string }
  | { type: 'releaseKey'; source: string }
  | { type: 'activity'; name: Activity }
  | { type: 'stop' }
  /** 수업 화면의 Esc: 정지 + 지도 메모 닫기(설계서 6.4). 확인 화면의 Esc 는 stop. */
  | { type: 'escape' }
  | { type: 'nextQuestion' }
  | { type: 'prevQuestion' };

/** 건반을 누르는 순간 읽는 값. 부를 때마다 최신 값이어야 한다. */
export type PressContext = { activity: Activity; settings: SoundSettings; range: KeyRange };

/** 명령이 일을 시키는 쪽. 엔진(N2-2)과 화면 상태(N4-x)가 채운다. */
export type CommandPorts = {
  /** 소리 장치를 깨운다(설계서 6.7). 사용자 동작 안에서만 부르고, 이미 깨어 있으면 아무것도 안 한다. */
  ensureAudio(): void;
  context(): PressContext;
  /** 건반·악보 범위를 옮긴다(옥타브 명령, 원 설계서 18.6-4). 소리보다 먼저 부른다. */
  showRange(range: KeyRange): void;
  /** 눌림 표시. null 이면 지운다. 소리 설정과 상관없이 누를 때마다 부른다. */
  setPressed(midi: number | null): void;
  /** 손으로 누른 음을 낸다. 같은 source 의 release 로 끝난다. */
  audition(midi: number, source: string): void;
  /** source 가 가진 음을 끝낸다. 주인이 아니면 엔진이 아무것도 안 한다(원 설계서 18.6-5). */
  release(source: string): void;
  /** 재생 정지. 예약된 음·박자 소리·손으로 누른 음을 모두 끈다(설계서 22.4). */
  stop(): void;
  activity(name: Activity): void;
  nextQuestion(): void;
  prevQuestion(): void;
  closeMemo(): void;
};

export type Commands = {
  pressKey(midi: number, source: string): void;
  releaseKey(source: string): void;
  /** 눌려 있는 입력을 모두 뗀 것으로 한다(창을 바꾸거나 keyup 이 오지 않을 때). */
  releaseAll(): void;
  activity(name: Activity): void;
  stop(): void;
  escape(): void;
  nextQuestion(): void;
  prevQuestion(): void;
  run(command: Command): void;
};

export function createCommands(ports: CommandPorts, ownership: KeyOwnership = new KeyOwnership()): Commands {
  const pressKey = (midi: number, source: string) => {
    ports.ensureAudio(); // 1. 사용자 동작 안에서 소리 장치를 깨운다
    const { activity, settings, range } = ports.context();
    if (!inRange(midi, range)) ports.showRange(rangeContaining(midi)); // 2. 보이는 범위 밖이면 소리보다 먼저 범위를 옮긴다
    ownership.press(source, midi); // 3. 마지막 입력이 음을 가진다
    ports.setPressed(midi); //        눌림 표시는 소리와 상관없이 언제나
    if (soundPlan(activity, settings).keys) ports.audition(midi, source); // 4. 소리
  };

  const releaseKey = (source: string) => {
    const { held, clearsPressed } = ownership.release(source);
    if (!held) return;
    ports.release(source);
    if (clearsPressed) ports.setPressed(null);
  };

  const releaseAll = () => {
    for (const source of ownership.sources) releaseKey(source);
  };

  const stop = () => {
    ports.stop();
    ownership.clear();
    ports.setPressed(null);
  };

  const escape = () => {
    stop();
    ports.closeMemo();
  };

  const run = (command: Command) => {
    switch (command.type) {
      case 'pressKey':
        return pressKey(command.midi, command.source);
      case 'releaseKey':
        return releaseKey(command.source);
      case 'activity':
        return ports.activity(command.name);
      case 'stop':
        return stop();
      case 'escape':
        return escape();
      case 'nextQuestion':
        return ports.nextQuestion();
      case 'prevQuestion':
        return ports.prevQuestion();
    }
  };

  return {
    pressKey,
    releaseKey,
    releaseAll,
    activity: name => ports.activity(name),
    stop,
    escape,
    nextQuestion: () => ports.nextQuestion(),
    prevQuestion: () => ports.prevQuestion(),
    run,
  };
}
