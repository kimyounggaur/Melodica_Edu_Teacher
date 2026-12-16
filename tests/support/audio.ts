// 소리 횟수 세기 (설계서 N0-3, 11.4 — 검증됨)
// 스피커로 들을 필요 없이, 페이지가 열리기 전에 AudioContext를 감싸 만든 수와 createOscillator 호출 수를 센다.
import type { Page } from '@playwright/test';

export type AudioCounts = { contexts: number; oscillators: number };

/** 페이지를 열기 전에 부른다. 이후 열리는 모든 문서에서 센다. */
export async function countAudio(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __audio: { contexts: number; oscillators: number } };
    w.__audio = { contexts: 0, oscillators: 0 };
    const Original = window.AudioContext;
    class Counting extends Original {
      constructor(options?: AudioContextOptions) { super(options); w.__audio.contexts++; }
      createOscillator() { w.__audio.oscillators++; return super.createOscillator(); }
    }
    window.AudioContext = Counting;
  });
}

export function audioCounts(page: Page): Promise<AudioCounts> {
  return page.evaluate(() => {
    const w = window as unknown as { __audio?: { contexts: number; oscillators: number } };
    if (!w.__audio) throw new Error('countAudio(page)를 페이지를 열기 전에 불러야 합니다');
    return { ...w.__audio };
  });
}

/** 발음 횟수만 0으로 되돌린다(소리 장치 수는 그대로). "그 뒤로 몇 번 났나"를 잴 때 쓴다. */
export function resetOscillators(page: Page): Promise<void> {
  return page.evaluate(() => {
    const w = window as unknown as { __audio?: { contexts: number; oscillators: number } };
    if (!w.__audio) throw new Error('countAudio(page)를 페이지를 열기 전에 불러야 합니다');
    w.__audio.oscillators = 0;
  });
}
