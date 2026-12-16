import { describe, expect, test } from 'vitest';
import { pitchName, solfege } from '../../src/music/domain';
import { diatonicStep, diatonicStepOf, spelling, staffSolfege } from '../../src/music/spelling';

// 설계서 N3-3: 오선 위치는 MIDI 반음 차가 아니라 온음계 단계(고정도법)로 정한다.

const LETTERS = 'CDEFGAB';

describe('spelling: MIDI → 음 이름의 순서·옥타브·올림', () => {
  test.each([
    [60, 0, 4, null], [62, 1, 4, null], [64, 2, 4, null], [65, 3, 4, null], [67, 4, 4, null], [69, 5, 4, null], [71, 6, 4, null],
    [72, 0, 5, null], [84, 0, 6, null],
  ])('흰건반 %i → 순서 %i · 옥타브 %i', (midi, step, octave, accidental) => {
    expect(spelling(midi)).toEqual({ step, octave, accidental });
  });

  test.each([
    [61, 0, 'C♯4'], [63, 1, 'D♯4'], [66, 3, 'F♯4'], [68, 4, 'G♯4'], [70, 5, 'A♯4'],
  ])('검은건반 %i는 아래 흰건반의 올림이다 (%s)', (midi, step, name) => {
    expect(spelling(midi)).toEqual({ step, octave: 4, accidental: 'sharp' });
    expect(pitchName(midi)).toBe(name);
  });

  test('1.x의 영문 이름(pitchName)과 모든 음에서 맞는다: 글자·올림·옥타브', () => {
    for (let midi = 24; midi <= 108; midi++) {
      const name = pitchName(midi);
      const s = spelling(midi);
      expect(LETTERS[s.step], `${midi} 글자`).toBe(name[0]);
      expect(s.accidental === 'sharp', `${midi} 올림`).toBe(name.includes('♯'));
      expect(s.octave, `${midi} 옥타브`).toBe(Number(name.slice(-1)));
    }
  });

  test.each([60.5, -1, 128, Number.NaN, Number.POSITIVE_INFINITY])('MIDI 음 번호가 아니면 오류: %s', (bad) => {
    expect(() => spelling(bad)).toThrow(RangeError);
  });
});

describe('diatonicStep: 가온도를 0으로 센 온음계 단계', () => {
  test('C4=0 · D4=1 · E4=2 · F4=3 · G4=4 · A4=5 · B4=6 · C5=7 · C6=14', () => {
    expect([60, 62, 64, 65, 67, 69, 71, 72, 84].map(diatonicStepOf)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 14]);
  });

  test('올림은 단계를 바꾸지 않는다: C♯4=C4, F♯4=F4', () => {
    expect(diatonicStepOf(61)).toBe(diatonicStepOf(60));
    expect(diatonicStepOf(66)).toBe(diatonicStepOf(65));
  });

  test('반음 차가 아니라 단계로 센다: 도→레(2반음)=1, 미→파(1반음)=1, 도→높은 도(12반음)=7', () => {
    expect(diatonicStepOf(62) - diatonicStepOf(60)).toBe(1);
    expect(diatonicStepOf(65) - diatonicStepOf(64)).toBe(1);
    expect(diatonicStepOf(72) - diatonicStepOf(60)).toBe(7);
  });

  test('낮은 옥타브는 음수: C3=−7', () => {
    expect(diatonicStep(spelling(48))).toBe(-7);
  });
});

describe('staffSolfege: 오선 아래에 적는 계이름', () => {
  test('가온도는 도, 그보다 높은 도는 높은 도 (Q05의 정답 "도 · 미 · 솔 · 높은 도")', () => {
    expect([60, 64, 67, 72].map(staffSolfege)).toEqual(['도', '미', '솔', '높은 도']);
    expect(staffSolfege(84)).toBe('높은 도');
  });

  test('도가 아닌 음은 1.x의 계이름 그대로이고 검은건반은 파♯처럼 쓴다', () => {
    for (const midi of [62, 64, 65, 67, 69, 71, 66]) expect(staffSolfege(midi)).toBe(solfege(midi));
    expect(staffSolfege(66)).toBe('파♯');
  });
});
