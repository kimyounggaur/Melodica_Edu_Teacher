// 소리 장치 흉내 (엔진 단위 시험용). 실제로 소리를 내지 않고, 만든 오실레이터와 예약 호출을 기록한다.
// 시험이 currentTime 을 직접 움직여 시간을 흐르게 한다. 스피커로 듣는 것을 대신하지 않는다(설계서 11.4).

export class FakeParam {
  value = 0;
  targets: number[] = [];
  /** setValueAtTime·linearRampToValueAtTime 호출 기록: [값, 시각] */
  sets: [number, number][] = [];
  ramps: [number, number][] = [];
  setValueAtTime(value: number, time = 0) { this.value = value; this.sets.push([value, time]); }
  linearRampToValueAtTime(value: number, time = 0) { this.value = value; this.ramps.push([value, time]); }
  setTargetAtTime(value: number) { this.value = value; this.targets.push(value); }
  cancelScheduledValues() { /* 기록하지 않음 */ }
}
export class FakeGain {
  gain = new FakeParam();
  /** connect() 로 이어 준 곳 (음의 게인 → 음량선 확인용) */
  outputs: unknown[] = [];
  connect(target: unknown) { this.outputs.push(target); }
  disconnect() { /* 기록하지 않음 */ }
}
export class FakeOscillator {
  type = 'sine';
  frequency = new FakeParam();
  onended: (() => void) | null = null;
  starts: number[] = [];
  stops: number[] = [];
  outputs: unknown[] = [];
  connect(target: unknown) { this.outputs.push(target); }
  disconnect() { /* 기록하지 않음 */ }
  start(at: number) { this.starts.push(at); }
  stop(at: number) { this.stops.push(at); }
  /** 이 음이 이어진 음량선(합성기가 만든 두 게인 중 하나)과 음 자신의 게인 */
  get voiceGain(): FakeGain { return this.outputs[0] as FakeGain; }
  get bus(): unknown { return this.voiceGain.outputs[0]; }
}
export class FakeContext {
  static last: FakeContext | null = null;
  currentTime = 0;
  state: 'running' | 'suspended' | 'closed' = 'running';
  destination = {};
  oscillators: FakeOscillator[] = [];
  /** 만든 순서대로: 0번은 시범음선, 1번은 박자 소리선, 그 뒤는 음마다 하나 */
  gains: FakeGain[] = [];
  constructor() { FakeContext.last = this; }
  createGain() { const gain = new FakeGain(); this.gains.push(gain); return gain; }
  createOscillator() { const node = new FakeOscillator(); this.oscillators.push(node); return node; }
  async resume() { if (this.state === 'suspended') this.state = 'running'; }
  async close() { this.state = 'closed'; }
}

/** window·document 흉내: 이벤트를 모아 두었다가 dispatch 로 보낸다 */
export class FakeTarget {
  hidden = false;
  private listeners = new Map<string, Set<() => void>>();
  addEventListener(type: string, listener: () => void) { this.listeners.set(type, (this.listeners.get(type) ?? new Set()).add(listener)); }
  removeEventListener(type: string, listener: () => void) { this.listeners.get(type)?.delete(listener); }
  dispatch(type: string) { for (const listener of [...(this.listeners.get(type) ?? [])]) listener(); }
  count(type: string) { return this.listeners.get(type)?.size ?? 0; }
}

/** 전역 AudioContext·rAF 를 흉내로 바꾼다. 돌려받은 restore 로 되돌린다. */
export function installFakeAudio(): { restore(): void } {
  const globals = globalThis as unknown as Record<string, unknown>;
  const keys = ['AudioContext', 'requestAnimationFrame', 'cancelAnimationFrame'];
  const originals = Object.fromEntries(keys.map(key => [key, globals[key]]));
  FakeContext.last = null;
  globals.AudioContext = FakeContext;
  let rafId = 0;
  globals.requestAnimationFrame = () => ++rafId; // 프레임은 시험이 engine.frame() 으로 직접 만든다
  globals.cancelAnimationFrame = () => {};
  return {
    restore() {
      for (const [key, value] of Object.entries(originals)) {
        if (value === undefined) delete globals[key];
        else globals[key] = value;
      }
    },
  };
}
