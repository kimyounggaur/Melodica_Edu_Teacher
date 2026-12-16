// 재생 상태 기계 (설계서 6.2, 원 설계서 22.2). 표의 한 줄이 transition() 의 한 갈래입니다.
// 상태는 엔진만 바꾸고, 화면은 명령만 보냅니다. 이 파일은 소리·시계·React 를 모르는 순수 함수입니다.

export type TransportState = 'READY' | 'COUNT_IN' | 'PLAYING' | 'PAUSED';
/** 앞 마디로 옮겨진 이유 (알림용): "붙임줄 시작부터" / "손자리 옮기기 전부터" */
export type RestartReason = 'tie' | 'cue';
/** 일시정지가 된 이유. user=누름, config=설정 바꿈, hidden=탭 숨김, blur=창 전환, late=예약이 크게 늦음, error=소리 장치 문제 */
export type PauseReason = 'user' | 'config' | 'hidden' | 'blur' | 'late' | 'error';

/** 화면이 엔진에 보내는 명령 (설계서 6.2). start 에 필요한 곡·빠르기는 엔진의 start(request, from) 가 함께 받는다. */
export type TransportCommand =
  | { type: 'start'; from: 'range-start' | 'restart-point' }
  | { type: 'pause' }
  | { type: 'stop'; reason?: string }
  | { type: 'configChanged' }; // 빠르기·반복 등을 바꿈 → 재생 중이면 pause

export type TransportSnapshot = {
  state: TransportState;
  generation: number;
  /** 일시정지 때 저장한 다시 시작 지점 */
  restartTick: number | null;
  /** 다시 시작 지점이 앞 마디로 옮겨진 이유 */
  restartReason: RestartReason | null;
  /** 끝까지 연주하고 멈췄는가 ('한 번 더' 문구용). 정지 버튼으로 멈추면 false */
  ended: boolean;
  /** (설계서 표에 없는 필드) 일시정지의 이유. 6.2 표의 "이유를 알림"을 상태로 전하려고 더했다. */
  pauseReason: PauseReason | null;
};

export const INITIAL_TRANSPORT: TransportSnapshot = {
  state: 'READY', generation: 0, restartTick: null, restartReason: null, ended: false, pauseReason: null,
};

/** 일시정지 순간에 엔진이 계산해 넘기는 다시 시작 지점 */
export type Restart = { tick: number; reason: RestartReason | null };

/** 엔진 안에서 일어나는 사건 (명령이 아님) */
export type TransportEvent =
  | { type: 'countInEnd' }
  | { type: 'rangeEnd'; repeat: boolean }
  | { type: 'interrupted'; reason: 'hidden' | 'blur' | 'late' | 'error'; restart: Restart };

export type TransportInput =
  | { type: 'start'; from: 'range-start' | 'restart-point'; countIn: boolean }
  | { type: 'pause'; restart: Restart }
  | { type: 'stop'; reason?: string }
  | { type: 'configChanged'; restart: Restart }
  | TransportEvent;

/** 6.2 표의 '꼭 할 일' 열 */
export type TransportAction =
  | 'cleanManual'     // 손으로 누르던 음 정리
  | 'checkRange'      // 음역 확인(엔진이 start 에서 한다)
  | 'cancelSchedules' // 예약 취소 (타이머·앞서 예약한 것)
  | 'voicesOff'       // 재생 음(시범음·박자 소리) 모두 끄기
  | 'releaseAll'      // 손으로 누르던 음까지 모두 놓기
  | 'rewind'          // 구간 처음(또는 저장한 마디 처음)으로
  | 'notify';         // 이유를 알림

export type Transition = { snapshot: TransportSnapshot; actions: TransportAction[] };

export const isRunning = (state: TransportState): boolean => state === 'COUNT_IN' || state === 'PLAYING';

/**
 * 입력 하나를 적용한 다음 상태와 꼭 할 일. 표에 없는 조합(예: 재생 중 start)은 null 로 무시한다.
 * 세대 번호: start·pause·정지·끝에서 바뀌고(늦게 온 예약을 무시), 예비박 끝·반복에서는 같다(같은 재생).
 */
export function transition(snap: TransportSnapshot, input: TransportInput): Transition | null {
  const halt: TransportAction[] = ['cancelSchedules', 'voicesOff'];
  const next = (patch: Partial<TransportSnapshot>): TransportSnapshot => ({ ...snap, ...patch });

  switch (input.type) {
    case 'start': {
      // READY: 구간 처음에서. PAUSED: 저장한 마디 처음에서(예비박은 언제나 한 마디). 재생 중에는 무시.
      if (isRunning(snap.state)) return null;
      const resume = snap.state === 'PAUSED' && input.from === 'restart-point' && snap.restartTick != null;
      const state: TransportState = resume || input.countIn ? 'COUNT_IN' : 'PLAYING';
      const actions: TransportAction[] = ['cleanManual', 'checkRange'];
      if (resume) actions.push('rewind');
      return {
        snapshot: next({ state, generation: snap.generation + 1, restartTick: null, restartReason: null, ended: false, pauseReason: null }),
        actions,
      };
    }
    case 'pause':
    case 'configChanged': {
      if (!isRunning(snap.state)) return null;
      return {
        snapshot: next({
          state: 'PAUSED', generation: snap.generation + 1, restartTick: input.restart.tick,
          restartReason: input.restart.reason, pauseReason: input.type === 'pause' ? 'user' : 'config',
        }),
        actions: halt,
      };
    }
    case 'interrupted': {
      if (!isRunning(snap.state)) return null;
      return {
        snapshot: next({
          state: 'PAUSED', generation: snap.generation + 1, restartTick: input.restart.tick,
          restartReason: input.restart.reason, pauseReason: input.reason,
        }),
        actions: [...halt, 'notify'],
      };
    }
    case 'countInEnd': {
      // 같은 시계로 첫 음을 시작한다. 새 일은 없다.
      if (snap.state !== 'COUNT_IN') return null;
      return { snapshot: next({ state: 'PLAYING' }), actions: [] };
    }
    case 'rangeEnd': {
      if (snap.state !== 'PLAYING') return null;
      const actions: TransportAction[] = [...halt, 'rewind'];
      if (input.repeat) return { snapshot: next({ state: 'COUNT_IN' }), actions };
      return {
        snapshot: next({ state: 'READY', generation: snap.generation + 1, restartTick: null, restartReason: null, ended: true, pauseReason: null }),
        actions,
      };
    }
    case 'stop':
      // 모든 상태에서. 세대를 바꿔 늦게 도착한 예약을 무시하고, 모든 음·입력을 놓는다.
      return {
        snapshot: next({ state: 'READY', generation: snap.generation + 1, restartTick: null, restartReason: null, ended: false, pauseReason: null }),
        actions: [...halt, 'releaseAll'],
      };
  }
}
