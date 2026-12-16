// 엔진 흉내 (화면 연결 단위 시험용). 받은 명령을 기록하고, 재생 상태를 아주 단순하게 흉내 낸다:
// 시작 → 예비박(COUNT_IN) 또는 재생(PLAYING), 일시정지 → PAUSED, 정지 → READY. 진짜 상태 기계는 transport.test.ts 가 시험한다.
import { IDLE_FRAME, INITIAL_TRANSPORT, type Engine, type PlaybackFrame, type RunRequest, type StartResult, type TransportSnapshot } from '../../../src/engine';

export type Call =
  | ['start', RunRequest, 'range-start' | 'restart-point']
  | ['pause']
  | ['stop', string | undefined]
  | ['configChanged']
  | ['setVolume', number, number]
  | ['setLatency', number];

export class FakeEngine implements Engine {
  calls: Call[] = [];
  /** 손으로 누른 음(audition)과 뗀 입력(release) 기록. calls 와 따로 둔다 */
  auditions: Array<[midi: number, source: string]> = [];
  releases: string[] = [];
  transport: TransportSnapshot = INITIAL_TRANSPORT;
  /** start 가 돌려줄 값(거절을 시험할 때 바꾼다) */
  startResult: StartResult = { ok: true };
  disposed = false;
  private transportListeners = new Set<() => void>();

  /** 재생 상태를 바꾸고 구독자에게 알린다(시험이 엔진 안의 일을 흉내 낼 때도 쓴다) */
  set(patch: Partial<TransportSnapshot>): void {
    this.transport = { ...this.transport, ...patch };
    for (const listener of [...this.transportListeners]) listener();
  }

  names(): string[] {
    return this.calls.map((call) => call[0]);
  }

  start(request: RunRequest, from: 'range-start' | 'restart-point' = 'range-start'): StartResult {
    this.calls.push(['start', request, from]);
    if (this.startResult.ok) this.set({ state: request.countIn ? 'COUNT_IN' : 'PLAYING', ended: false, pauseReason: null });
    return this.startResult;
  }
  pause(): void {
    this.calls.push(['pause']);
    if (this.transport.state === 'COUNT_IN' || this.transport.state === 'PLAYING') this.set({ state: 'PAUSED', restartTick: 0, pauseReason: 'user' });
  }
  stop(reason?: string): void {
    this.calls.push(['stop', reason]);
    this.set({ state: 'READY', restartTick: null, restartReason: null, pauseReason: null });
  }
  configChanged(): void {
    this.calls.push(['configChanged']);
    if (this.transport.state === 'COUNT_IN' || this.transport.state === 'PLAYING') this.set({ state: 'PAUSED', restartTick: 0, pauseReason: 'config' });
  }
  audition(midi: number, source: string): void {
    this.auditions.push([midi, source]);
  }
  release(source: string): void {
    this.releases.push(source);
  }
  setVolume(volume: number, beatVolume: number): void {
    this.calls.push(['setVolume', volume, beatVolume]);
  }
  setLatency(ms: number): void {
    this.calls.push(['setLatency', ms]);
  }
  clockKind(): 'audio' | 'silent' | null {
    return null;
  }
  getTransport(): TransportSnapshot {
    return this.transport;
  }
  getSnapshot(): PlaybackFrame {
    return IDLE_FRAME;
  }
  subscribe(): () => void {
    return () => {};
  }
  subscribeTransport(listener: () => void): () => void {
    this.transportListeners.add(listener);
    return () => this.transportListeners.delete(listener);
  }
  pump(): void {}
  frame(): void {}
  dispose(): void {
    this.disposed = true;
  }
}
