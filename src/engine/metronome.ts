// 예비박과 박자 소리 (설계서 N2-2, 원 설계서 22.4). 소리값은 1.x 그대로입니다(결정 2.5 e: 음색을 바꾸지 않음).
// 이 파일은 "언제 어떤 클릭을 낼지"만 계산합니다(순수). 실제 발음은 synth.ts 가 합니다.
// 음량: 박자 소리 = volume × beatVolume, 시범음 = volume (synth.ts 의 두 갈래 음량선). 정지는 두 소리를 함께 끕니다.
import { PPQ } from '../music/domain';

/** 1.x 클릭음: 사인파, 첫 박 1500Hz · 나머지 1000Hz, 예비박 0.045초 · 박자 0.035초 */
export const CLICK = { accentHz: 1500, normalHz: 1000, level: 0.3, countInSec: 0.045, beatSec: 0.035 } as const;

export type ClickItem = { kind: 'click'; role: 'count-in' | 'beat'; at: number; duration: number; accent: boolean };

export const clickHz = (accent: boolean): number => (accent ? CLICK.accentHz : CLICK.normalHz);

/** 예비박: 한 마디의 박 수만큼, 첫 박이 강세. start 는 첫 박이 울리는 시각(초). */
export function countInClicks(meter: number, bpm: number, start: number): ClickItem[] {
  return Array.from({ length: meter }, (_, i) => ({
    kind: 'click' as const, role: 'count-in' as const,
    at: start + (i * 60) / bpm, duration: CLICK.countInSec, accent: i === 0,
  }));
}

/** 박자 소리: 구간 안의 매 박(960 tick)마다, 마디 첫 박이 강세. timeOf 는 tick → 시각 변환(시계가 준다). */
export function beatClicks(meter: number, from: number, to: number, timeOf: (tick: number) => number): ClickItem[] {
  const items: ClickItem[] = [];
  for (let tick = from; tick < to; tick += PPQ)
    items.push({
      kind: 'click', role: 'beat', at: timeOf(tick), duration: CLICK.beatSec,
      accent: Math.floor(tick / PPQ) % meter === 0,
    });
  return items;
}
