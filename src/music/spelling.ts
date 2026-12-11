// 음높이 → 오선 위치 (설계서 N3-3, 원 설계서 22.7).
// 오선에는 MIDI 반음 차가 아니라 '온음계 단계'로 음표를 놓는다: 도와 도♯는 같은 자리(♯만 붙음)이고, 도와 레는 한 단계 차이다.
// 고정도법이다. 흰건반은 제 이름의 자리에, 검은건반은 바로 아래 흰건반의 올림(♯)으로 쓴다. 이 앱의 음은 C4~C6과 F♯ 뿐이다.
import { solfege } from './domain';

/** 음 이름 하나의 순서: 0=도(C) 1=레(D) 2=미(E) 3=파(F) 4=솔(G) 5=라(A) 6=시(B) */
export type LetterStep = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type Accidental = 'sharp' | null;
/** `step`은 음 이름의 순서(0~6), `octave`는 가온도(C4)가 4인 옥타브 번호 */
export type Spelling = { step: LetterStep; octave: number; accidental: Accidental };

/** 반음 번호(0=도 … 11=시) → 음 이름의 순서. 검은건반은 아래 흰건반의 순서를 쓴다 */
const LETTER_OF_SEMITONE: readonly LetterStep[] = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const SHARP_OF_SEMITONE: readonly boolean[] = [false, true, false, true, false, false, true, false, true, false, true, false];

/** 가온도(C4 = MIDI 60)의 번호 */
const MIDDLE_C = 60;

export function spelling(midi: number): Spelling {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) throw new RangeError(`MIDI 음 번호가 아니에요: ${midi}`);
  const semitone = midi % 12;
  return {
    step: LETTER_OF_SEMITONE[semitone],
    octave: Math.floor(midi / 12) - 1,
    accidental: SHARP_OF_SEMITONE[semitone] ? 'sharp' : null,
  };
}

/**
 * 가온도(C4)를 0으로 센 온음계 단계: C4=0 · D4=1 · E4=2 · G4=4 · B4=6 · C5=7 · C6=14.
 * 오선 위 높이는 이 값으로만 정한다(`y = 맨 아랫줄 y − (단계 − 2) × 한 칸 ÷ 2`: E4가 단계 2, 맨 아랫줄).
 */
export const diatonicStep = (s: Spelling): number => s.step + 7 * (s.octave - 4);

/** MIDI 번호에서 바로 단계를 구한다 */
export const diatonicStepOf = (midi: number): number => diatonicStep(spelling(midi));

/** 오선 아래에 적는 계이름: 가온도(C4)는 '도', 그보다 높은 도는 '높은 도'(5.4 · Q05). 검은건반은 '파♯'처럼 쓴다. */
export function staffSolfege(midi: number): string {
  return midi % 12 === 0 && midi > MIDDLE_C ? '높은 도' : solfege(midi);
}
