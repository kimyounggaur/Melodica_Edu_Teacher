// 합성음 (설계서 N2-2, 원 설계서 22.4 · 22.6). 음색·음량 값은 1.x 그대로입니다(결정 2.5 e: 음색을 바꾸지 않음).
//  시범음·손으로 누른 음: 삼각파, 음량 0.4, 어택 8ms, 해제 12ms (1.x 값. 22.6-6 의 5~10ms 와 2ms 차이 → PR 설명에 적음)
//  박자 소리: 사인파(metronome.ts 의 CLICK)
// 두 갈래 음량선: 시범음·손으로 누른 음 = volume, 박자 소리 = volume × beatVolume. stop 은 두 소리를 함께 끕니다.
import { frequency } from '../music/domain';
import { CLICK, clickHz, type ClickItem } from './metronome';
import type { NoteItem } from './scheduler';

type Voice = { oscillator: OscillatorNode; gain: GainNode; ending: boolean };
type Bus = 'guide' | 'beat';
type VoiceSpec = { type: OscillatorType; hz: number; level: number; bus: Bus; at: number; duration?: number };

const NOTE_LEVEL = 0.4;
const ATTACK = 0.008;
const RELEASE = 0.012;

export class Synth {
  readonly context: AudioContext;
  private readonly buses: Record<Bus, GainNode>;
  /** 시범음·박자 소리(예약된 것 포함). 손으로 누른 음은 따로 둔다. */
  private readonly playback = new Set<Voice>();
  /** 손으로 누른 음: 한 번에 하나, 마지막에 누른 입력이 주인(6.5, 원 설계서 18.6-5) */
  private held: { source: string; voice: Voice } | null = null;

  constructor(context: AudioContext, volume: number, beatVolume: number) {
    this.context = context;
    this.buses = { guide: context.createGain(), beat: context.createGain() };
    this.buses.guide.gain.value = volume;
    this.buses.beat.gain.value = volume * beatVolume;
    this.buses.guide.connect(context.destination);
    this.buses.beat.connect(context.destination);
  }

  /** 음량을 바로 바꾼다(재생을 멈추지 않음). */
  setVolume(volume: number, beatVolume: number): void {
    const now = this.context.currentTime;
    this.buses.guide.gain.setTargetAtTime(volume, now, 0.015);
    this.buses.beat.gain.setTargetAtTime(volume * beatVolume, now, 0.015);
  }

  /** 시범음 하나 (예약기가 부른다). 붙임줄 묶음은 이미 한 음으로 합쳐 들어온다. */
  note(item: NoteItem, at: number): void {
    this.voice({ type: 'triangle', hz: frequency(item.midi), level: NOTE_LEVEL, bus: 'guide', at, duration: item.duration }, true);
  }

  /** 예비박·박자 소리 하나 */
  click(item: ClickItem, at: number): void {
    this.voice({ type: 'sine', hz: clickHz(item.accent), level: CLICK.level, bus: 'beat', at, duration: item.duration }, true);
  }

  /** 손으로 누른 음. 앞에 누른 음은 끊고, 이 음은 release(source) 로 끝난다. */
  hold(midi: number, source: string): void {
    if (!Number.isInteger(midi) || midi < 0 || midi > 127) return;
    if (this.held) this.endVoice(this.held.voice);
    const voice = this.voice({ type: 'triangle', hz: frequency(midi), level: NOTE_LEVEL, bus: 'guide', at: this.context.currentTime }, false);
    this.held = voice ? { source, voice } : null;
  }

  /** source 가 가진 음만 끝낸다. 주인이 아니면 아무것도 안 한다. source 를 주지 않으면 누르고 있는 음을 모두 놓는다. */
  releaseHeld(source?: string): void {
    if (!this.held || (source !== undefined && this.held.source !== source)) return;
    this.endVoice(this.held.voice);
    this.held = null;
  }

  /** 시범음·박자 소리를 모두 끈다: 울리는 음과 앞서 예약한 음 모두(22.6-8). 손으로 누른 음은 그대로. */
  stopPlayback(): void {
    for (const voice of [...this.playback]) this.endVoice(voice);
  }

  /** 정지: 두 소리와 손으로 누른 음까지 모두 */
  stopAll(): void {
    this.stopPlayback();
    this.releaseHeld();
  }

  private voice(spec: VoiceSpec, scheduled: boolean): Voice | null {
    const ctx = this.context;
    if (ctx.state !== 'running') return null;
    const { at, duration, level } = spec;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = spec.type;
    oscillator.frequency.value = spec.hz;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + ATTACK);
    if (duration != null) {
      gain.gain.setValueAtTime(level, at + Math.max(0.01, duration - RELEASE));
      gain.gain.linearRampToValueAtTime(0, at + Math.max(0.02, duration));
    }
    oscillator.connect(gain);
    gain.connect(this.buses[spec.bus]);
    const voice: Voice = { oscillator, gain, ending: false };
    if (scheduled) this.playback.add(voice);
    oscillator.onended = () => { this.playback.delete(voice); oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(at);
    if (duration != null) oscillator.stop(at + Math.max(0.02, duration) + 0.01);
    return voice;
  }

  /** 한 음을 12ms 에 걸쳐 끈다. 이미 끄는 중이면 다시 하지 않는다(정지가 두 번 불러도 한 번만 끈다). */
  private endVoice(voice: Voice): void {
    if (voice.ending) return;
    voice.ending = true;
    this.playback.delete(voice);
    const now = this.context.currentTime;
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(0, voice.gain.gain.value), now);
      voice.gain.gain.linearRampToValueAtTime(0, now + RELEASE);
      voice.oscillator.stop(now + 0.015);
    } catch { /* 이미 끝난 음 */ }
  }
}
