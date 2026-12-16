import { describe, expect, test } from 'vitest';
import { soundPlan, type Activity, type SoundPlan, type SoundSettings } from '../../src/engine/soundPolicy';

// 설계서 6.3의 표 전체를 확인한다: 활동 5 × 소리 켬/끔 × 예비박·시범음 따르기·박자 소리 켬/끔 = 80가지.
// 아래 TABLE 은 구현의 switch 를 베낀 것이 아니라 표의 칸을 그대로 옮긴 것이다. 각 칸은
// '항상'(소리 켬이면 남) · '안 남' · 그 칸을 정하는 설정 이름 중 하나다.

const ACTIVITIES: Activity[] = ['look', 'hands', 'listen', 'play', 'check'];
type Cell = 'always' | 'never' | 'countIn' | 'followGuide' | 'metronome';
const TABLE: Record<Activity, Record<keyof SoundPlan, Cell>> = {
  //          건반 누름(그림 클릭·숫자키)   앱 시범음        예비박 소리  박자 소리
  look:   { keys: 'always', guide: 'never',       countIn: 'never',   beat: 'never' },     // 보기: 건반은 남, 자동 재생 없음
  hands:  { keys: 'never',  guide: 'never',       countIn: 'never',   beat: 'never' },     // 손연습: 완전 무음
  listen: { keys: 'always', guide: 'always',      countIn: 'countIn', beat: 'metronome' }, // 시범 듣기
  play:   { keys: 'always', guide: 'followGuide', countIn: 'countIn', beat: 'metronome' }, // 함께 연주: 시범음 켬이면
  check:  { keys: 'always', guide: 'always',      countIn: 'never',   beat: 'never' },     // 확인: 들려주기만 시범음
};

const BOOLS = [true, false];
const allSettings = (): SoundSettings[] =>
  BOOLS.flatMap(soundOn => BOOLS.flatMap(countIn => BOOLS.flatMap(followGuide => BOOLS.map(metronome => ({ soundOn, countIn, followGuide, metronome })))));

function expected(activity: Activity, s: SoundSettings): SoundPlan {
  const cell = (c: Cell) => s.soundOn && (c === 'always' || (c !== 'never' && s[c]));
  const row = TABLE[activity];
  return { keys: cell(row.keys), guide: cell(row.guide), countIn: cell(row.countIn), beat: cell(row.beat) };
}

const ON: SoundSettings = { soundOn: true, countIn: true, followGuide: true, metronome: true };

describe('soundPlan: 6.3의 표', () => {
  test('표 전체 80가지가 모두 맞는다', () => {
    expect(allSettings()).toHaveLength(16);
    let checked = 0;
    for (const activity of ACTIVITIES) {
      for (const s of allSettings()) {
        expect(soundPlan(activity, s), `${activity} ${JSON.stringify(s)}`).toEqual(expected(activity, s));
        checked += 1;
      }
    }
    expect(checked).toBe(80);
  });

  test('기본 설정(모두 켬)에서 활동별 모양', () => {
    expect(soundPlan('look', ON)).toEqual({ keys: true, guide: false, countIn: false, beat: false });
    expect(soundPlan('hands', ON)).toEqual({ keys: false, guide: false, countIn: false, beat: false });
    expect(soundPlan('listen', ON)).toEqual({ keys: true, guide: true, countIn: true, beat: true });
    expect(soundPlan('play', ON)).toEqual({ keys: true, guide: true, countIn: true, beat: true });
    expect(soundPlan('check', ON)).toEqual({ keys: true, guide: true, countIn: false, beat: false });
  });

  test('소리 끔이면 어느 활동에서도 소리가 나지 않는다', () => {
    for (const activity of ACTIVITIES) {
      for (const s of allSettings().filter(x => !x.soundOn)) {
        expect(soundPlan(activity, s), `${activity} ${JSON.stringify(s)}`).toEqual({ keys: false, guide: false, countIn: false, beat: false });
      }
    }
  });

  test('손연습은 설정과 상관없이 완전 무음이다', () => {
    for (const s of allSettings()) {
      expect(soundPlan('hands', s), JSON.stringify(s)).toEqual({ keys: false, guide: false, countIn: false, beat: false });
    }
  });

  test('보기에서는 건반만 소리가 나고 시범음·예비박·박자 소리는 없다 (1.x 의 B1 문제)', () => {
    for (const s of allSettings().filter(x => x.soundOn)) {
      expect(soundPlan('look', s), JSON.stringify(s)).toEqual({ keys: true, guide: false, countIn: false, beat: false });
    }
  });

  test('시범 듣기는 시범음을 언제나 내고, 함께 연주는 시범음 따르기 설정을 따른다', () => {
    expect(soundPlan('listen', { ...ON, followGuide: false }).guide).toBe(true);
    expect(soundPlan('play', { ...ON, followGuide: false }).guide).toBe(false);
    expect(soundPlan('play', { ...ON, followGuide: true }).guide).toBe(true);
  });

  test('예비박·박자 소리 설정은 시범 듣기와 함께 연주에만 닿는다', () => {
    for (const activity of ['listen', 'play'] as const) {
      expect(soundPlan(activity, { ...ON, countIn: false }), activity).toMatchObject({ countIn: false, beat: true });
      expect(soundPlan(activity, { ...ON, metronome: false }), activity).toMatchObject({ countIn: true, beat: false });
    }
    for (const activity of ['look', 'check'] as const) {
      expect(soundPlan(activity, ON), activity).toMatchObject({ countIn: false, beat: false });
    }
  });

  test('확인에서는 건반이 소리 나고 예비박·박자 소리는 없다', () => {
    expect(soundPlan('check', ON)).toEqual({ keys: true, guide: true, countIn: false, beat: false });
    expect(soundPlan('check', { ...ON, soundOn: false })).toEqual({ keys: false, guide: false, countIn: false, beat: false });
  });

  test('부를 때마다 새 객체를 돌려준다 (받는 쪽이 고쳐도 다음 호출에 영향 없음)', () => {
    const first = soundPlan('listen', ON);
    first.keys = false;
    first.beat = false;
    expect(soundPlan('listen', ON)).toEqual({ keys: true, guide: true, countIn: true, beat: true });
    expect(soundPlan('hands', ON)).not.toBe(soundPlan('hands', ON));
  });

  test('설정 객체에 다른 항목(음량·빠르기 등)이 더 있어도 네 항목만 본다', () => {
    const full = { ...ON, volume: 0, beatVolume: 0, bpm: 120, repeat: true, latencyMs: 300 };
    expect(soundPlan('play', full)).toEqual(soundPlan('play', ON));
  });
});
