// 엔진 실험실 (설계서 N2-2, 11.4): 브라우저 안에서 엔진을 OfflineAudioContext 에 돌려 음이 시작한 시각을 잰다.
// engine-timing.spec.ts 가 이 파일을 한 덩어리 스크립트로 묶어 빈 페이지에 넣는다(dist/ 의 앱을 쓰지 않는다).
// 스피커로 듣는 것을 대신하지 않는다: 시작 시각·횟수·높이만 본다. 음색과 박자 소리 크기는 귀로 확인한다(11.4).
import { createEngine } from '../../src/engine/playback';
import { ensureAudio } from '../../src/engine/audioContext';
import { openClock } from '../../src/engine/clocks';
import { buildSchedule, type SoundParts } from '../../src/engine/scheduler';
import { soundPlan, type Activity } from '../../src/engine/soundPolicy';
import { Synth } from '../../src/engine/synth';
import { steps, tiedThenRest, tongue4 } from './pieces';

const SAMPLE_RATE = 44100;
/** 이보다 작은 소리는 "조용함"으로 본다 (시범음 한 음의 크기는 0.1 안팎) */
const QUIET = 1e-4;
/** 이만큼(초) 조용했다가 커지면 새 소리의 시작으로 본다 */
const NEW_SOUND_AFTER = 0.02;

const PIECES = { steps, tiedThenRest, tongue4 } as const;

export type LabCase = {
  piece: keyof typeof PIECES;
  bpm: number;
  sound: SoundParts;
  countIn: boolean;
  fromTick?: number;
  /** 렌더링할 길이(초) */
  seconds: number;
  /** 소리 높이를 어림할 구간: 시작 뒤 이 구간(초)의 위로 가는 영점 통과 수. 기본 [0.05, 0.3] */
  hertzWindow?: [number, number];
  /** 가장 길게 조용했던 시간을 알고 싶은 구간들(초) */
  silenceWindows?: [number, number][];
};

export type LabResult = {
  /** 새 소리가 시작한 시각(초) */
  onsets: number[];
  /** 각 시작 뒤 어림한 소리 높이(Hz) */
  hertz: number[];
  /** silenceWindows 의 구간마다 가장 길게 조용했던 시간(초) */
  silences: number[];
  /** 만든 오실레이터 수 (붙임줄이 한 음으로 합쳐졌는지 보는 데 쓴다) */
  oscillators: number;
};

/** 렌더링 전의 OfflineAudioContext 는 state 가 suspended 라서 합성기가 소리를 만들지 않는다. 시험에서만 running 으로 보이게 한다. */
function runningOffline(context: OfflineAudioContext, counter: { oscillators: number }): AudioContext {
  return new Proxy(context, {
    get(target, key) {
      if (key === 'state') return 'running';
      const value: unknown = Reflect.get(target, key, target);
      if (key === 'createOscillator') return () => { counter.oscillators++; return target.createOscillator(); };
      return typeof value === 'function' ? value.bind(target) : value;
    },
  }) as unknown as AudioContext;
}

function findOnsets(samples: Float32Array): number[] {
  const gap = Math.round(NEW_SOUND_AFTER * SAMPLE_RATE);
  const found: number[] = [];
  let lastLoud = -Infinity;
  for (let i = 0; i < samples.length; i++) {
    if (Math.abs(samples[i]) <= QUIET) continue;
    if (i - lastLoud > gap) found.push(i / SAMPLE_RATE);
    lastLoud = i;
  }
  return found;
}

function hertzAfter(samples: Float32Array, onset: number, [from, to]: [number, number]): number {
  const start = Math.round((onset + from) * SAMPLE_RATE);
  const end = Math.min(samples.length, Math.round((onset + to) * SAMPLE_RATE));
  let crossings = 0;
  for (let i = Math.max(1, start); i < end; i++) if (samples[i - 1] < 0 && samples[i] >= 0) crossings++;
  return crossings / (to - from);
}

function longestSilence(samples: Float32Array, [from, to]: [number, number]): number {
  const start = Math.round(from * SAMPLE_RATE);
  const end = Math.min(samples.length, Math.round(to * SAMPLE_RATE));
  let longest = 0;
  let run = 0;
  for (let i = start; i < end; i++) {
    run = Math.abs(samples[i]) <= QUIET ? run + 1 : 0;
    if (run > longest) longest = run;
  }
  return longest / SAMPLE_RATE;
}

/** 예약 목록을 한꺼번에 OfflineAudioContext 에 올려 렌더링하고, 소리가 시작한 시각들을 돌려준다. */
export async function renderCase(spec: LabCase): Promise<LabResult> {
  const offline = new OfflineAudioContext(1, Math.ceil(SAMPLE_RATE * spec.seconds), SAMPLE_RATE);
  const counter = { oscillators: 0 };
  const context = runningOffline(offline, counter);
  const piece = PIECES[spec.piece]();
  const synth = new Synth(context, 0.25, 0.5);
  const { clock, countInStart } = openClock(
    'audio', { context, perfNow: () => performance.now(), latencyMs: () => 0 },
    { fromTick: spec.fromTick ?? 0, bpm: spec.bpm, generation: 1, countInBeats: spec.countIn ? piece.meter : 0 },
  );
  const items = buildSchedule({ piece, sound: spec.sound, to: piece.totalTicks, withCountIn: spec.countIn }, clock, countInStart);
  for (const item of items) {
    if (item.kind === 'note') synth.note(item, item.at);
    else synth.click(item, item.at);
  }
  const samples = (await offline.startRendering()).getChannelData(0);
  const onsets = findOnsets(samples);
  const window = spec.hertzWindow ?? [0.05, 0.3];
  return {
    onsets,
    hertz: onsets.map(onset => hertzAfter(samples, onset, window)),
    silences: (spec.silenceWindows ?? []).map(range => longestSilence(samples, range)),
    oscillators: counter.oscillators,
  };
}

export type SilentRunResult = {
  started: boolean;
  /** 재생 창구가 고른 시계 */
  clock: 'audio' | 'silent' | null;
  contextState: string;
  state: string;
  /** 시작하고 약 2.4초 뒤 화면 프레임이 가리키는 tick (예비박 한 마디가 지나 재생 중이면 0 보다 크다) */
  tick: number;
};

/**
 * 실제 재생 창구(createEngine)를 이 브라우저의 진짜 AudioContext 로 돌린다. 활동의 소리 계획을 그대로 따른다.
 * 소리 장치를 깨우려면 사용자 동작이 먼저 있어야 하므로 시험이 페이지를 한 번 클릭한 뒤에 부른다.
 * 발음 수는 시험이 페이지 시작 전에 심은 countAudio 가 센다.
 */
export async function silentRun(activity: Activity): Promise<SilentRunResult> {
  const context = await ensureAudio();
  const engine = createEngine();
  const plan = soundPlan(activity, { soundOn: true, countIn: true, followGuide: true, metronome: true });
  const result = engine.start({
    piece: steps(), bpm: 120, countIn: true, repeat: false, sound: { guide: plan.guide, countIn: plan.countIn, beat: plan.beat },
  });
  const clock = engine.clockKind();
  await new Promise(resolve => setTimeout(resolve, 2400));
  engine.frame();
  const out: SilentRunResult = {
    started: result.ok, clock, contextState: context.state, state: engine.getTransport().state, tick: engine.getSnapshot().tick,
  };
  engine.dispose();
  return out;
}
