import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { frequency } from '../../src/music/domain';
import { START_LEAD } from '../../src/engine/clocks';
import { audioCounts, countAudio } from '../support/audio';
import type * as Lab from '../support/engine-lab';
import { engineLabScript } from '../support/lab-bundle';

// 엔진 시각 시험 (설계서 N2-2, 11.4): 브라우저 안에서 OfflineAudioContext 로 렌더링해 음이 시작한 시각을 잰다.
// 확인하는 것: 시작 시각(±5ms)·시작 횟수(붙임줄 1번·텅잉 4번)·소리 높이·강세·손연습의 무음 시계.
// 확인하지 못하는 것: 음색, 박자 소리가 귀에 어떻게 들리는지, 실제 스피커로 나가는 시각(출력 지연). 이 셋은 귀·실기기로 본다.
// 화면 크기와 상관없는 시험이라 1920×1080 한 프로젝트에서만 돈다.

const TOLERANCE = 0.005; // ±5ms (설계서 N2-2)
const PARTS = { guide: { guide: true, countIn: false, beat: false }, all: { guide: true, countIn: true, beat: false }, beat: { guide: false, countIn: false, beat: true }, none: { guide: false, countIn: false, beat: false } };
const CLICK_WINDOW: [number, number] = [0.005, 0.03];

const only1080 = (testInfo: TestInfo) => test.skip(testInfo.project.name !== '1920x1080', '화면 크기와 상관없는 시험이라 한 프로젝트에서만');

/** 엔진 실험실을 넣은 빈 페이지. 발음 수 세기(countAudio)를 먼저 심고, 소리 장치를 깨울 수 있게 한 번 클릭한다. */
async function openLab(page: Page): Promise<void> {
  await countAudio(page);
  await page.route('**/__engine-lab', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>엔진 실험실</title><body></body>' }));
  await page.goto('/__engine-lab');
  await page.addScriptTag({ content: await engineLabScript() });
  await page.mouse.click(5, 5); // 사용자 동작: 브라우저의 자동 재생 규칙이 소리 장치를 깨우게 한다
}
const render = (page: Page, spec: Lab.LabCase) =>
  page.evaluate(arg => (window as unknown as { EngineLab: typeof Lab }).EngineLab.renderCase(arg), spec);
const silentRun = (page: Page, activity: 'hands' | 'listen') =>
  page.evaluate(arg => (window as unknown as { EngineLab: typeof Lab }).EngineLab.silentRun(arg), activity);

/** 시작 시각이 기대와 ±5ms 안인지, 첫 소리가 시작 여유(START_LEAD) 뒤인지 본다 */
function expectOnsets(actual: number[], expected: number[]): void {
  expect(actual.map(time => +time.toFixed(4)), '소리가 시작한 시각(초)').toHaveLength(expected.length);
  expected.forEach((time, i) => {
    expect(Math.abs(actual[i] - time), `${i + 1}번째 소리: 실제 ${actual[i].toFixed(4)}초, 기대 ${time.toFixed(4)}초`).toBeLessThanOrEqual(TOLERANCE);
  });
}
/** 소리 높이 어림: 기대 높이의 3% 안 (0.25초 세어서 ±4Hz 쯤 어림이 나온다) */
function expectPitches(actual: number[], midis: number[]): void {
  midis.forEach((midi, i) => {
    const expected = frequency(midi);
    expect(Math.abs(actual[i] - expected) / expected, `${i + 1}번째 소리 높이 ${actual[i].toFixed(1)}Hz (기대 ${expected.toFixed(1)}Hz)`).toBeLessThan(0.03);
  });
}
const every = (count: number, step: number, offset = START_LEAD) => Array.from({ length: count }, (_, i) => offset + i * step);

test.describe('엔진 시각 (OfflineAudioContext)', () => {
  test('60 BPM 작은 계단: 음 시작이 1초 간격 ±5ms, 음마다 소리 높이가 곡과 같다', async ({ page }, testInfo) => {
    only1080(testInfo);
    await openLab(page);
    const result = await render(page, { piece: 'steps', bpm: 60, sound: PARTS.guide, countIn: false, seconds: 9 });
    expectOnsets(result.onsets, every(8, 1));
    // 설계서의 기준은 "1초 간격": 첫 소리가 어디서 시작하든 서로의 간격이 1초 ±5ms
    result.onsets.slice(1).forEach((time, i) => expect(Math.abs(time - result.onsets[i] - 1), `${i + 1}→${i + 2}번째 간격`).toBeLessThanOrEqual(TOLERANCE));
    expectPitches(result.hertz, [60, 62, 64, 65, 67, 65, 64, 62]);
    expect(result.oscillators).toBe(8);
  });

  test('120 BPM 에서는 0.5초 간격 (빠르기를 따른다)', async ({ page }, testInfo) => {
    only1080(testInfo);
    await openLab(page);
    const result = await render(page, { piece: 'steps', bpm: 120, sound: PARTS.guide, countIn: false, seconds: 6 });
    expectOnsets(result.onsets, every(8, 0.5));
  });

  test('구간 시작 3840(마디 2): 남은 네 음만, 첫 음이 시작 여유 뒤에 울린다', async ({ page }, testInfo) => {
    only1080(testInfo);
    await openLab(page);
    const result = await render(page, { piece: 'steps', bpm: 60, sound: PARTS.guide, countIn: false, fromTick: 3840, seconds: 6 });
    expectOnsets(result.onsets, every(4, 1));
    expectPitches(result.hertz, [67, 65, 64, 62]);
  });

  test('붙임줄: 한 번만 시작하고 두 박 동안 끊기지 않고 이어진다', async ({ page }, testInfo) => {
    only1080(testInfo);
    await openLab(page);
    // 120 BPM: 도(두 박 = 1초) 0.04~1.04, 쉼 한 박, 레는 1.54 에 시작
    const result = await render(page, { piece: 'tiedThenRest', bpm: 120, sound: PARTS.guide, countIn: false, seconds: 3, silenceWindows: [[0.06, 1.0], [1.1, 1.5]] });
    expectOnsets(result.onsets, [START_LEAD, START_LEAD + 1.5]);
    expectPitches(result.hertz, [60, 62]);
    expect(result.oscillators, '붙임줄 두 음이 한 음으로 합쳐져 소리 장치에 음이 둘만 간다').toBe(2);
    expect(result.silences[0], '붙임줄 동안 끊김이 없다(가장 긴 조용한 틈)').toBeLessThan(0.005);
    expect(result.silences[1], '쉼 동안은 조용하다').toBeGreaterThan(0.3);
  });

  test('텅잉(keyHoldGroupId): 같은 높이의 음을 네 번 새로 시작한다', async ({ page }, testInfo) => {
    only1080(testInfo);
    await openLab(page);
    const result = await render(page, { piece: 'tongue4', bpm: 60, sound: PARTS.guide, countIn: false, seconds: 6 });
    expectOnsets(result.onsets, every(4, 1));
    expectPitches(result.hertz, [60, 60, 60, 60]);
    expect(result.oscillators).toBe(4);
  });

  test('예비박: 한 마디 클릭 네 번(첫 박만 높은 소리), 한 마디 뒤 첫 음', async ({ page }, testInfo) => {
    only1080(testInfo);
    await openLab(page);
    // 120 BPM: 예비박 0.04·0.54·1.04·1.54, 첫 음은 한 마디(2초) 뒤 2.04 부터 0.5초 간격
    const result = await render(page, { piece: 'steps', bpm: 120, sound: PARTS.all, countIn: true, seconds: 7, hertzWindow: CLICK_WINDOW });
    expectOnsets(result.onsets, every(12, 0.5));
    expect(result.hertz[0], '첫 박(강세)').toBeGreaterThan(1250);
    result.hertz.slice(1, 4).forEach((hz, i) => expect(hz, `${i + 2}번째 박`).toBeLessThan(1250));
  });

  test('박자 소리: 마디 첫 박만 높은 소리(1500Hz), 나머지는 1000Hz', async ({ page }, testInfo) => {
    only1080(testInfo);
    await openLab(page);
    const result = await render(page, { piece: 'steps', bpm: 120, sound: PARTS.beat, countIn: false, seconds: 6, hertzWindow: CLICK_WINDOW });
    expectOnsets(result.onsets, every(8, 0.5));
    [1500, 1000, 1000, 1000, 1500, 1000, 1000, 1000].forEach((hz, i) => {
      expect(Math.abs(result.hertz[i] - hz), `${i + 1}번째 박 ${result.hertz[i].toFixed(0)}Hz`).toBeLessThan(150);
    });
  });

  test('박자 소리는 구간 시작부터: 마디 2 에서 시작하면 첫 박이 시작 여유 뒤에 높은 소리로 울린다', async ({ page }, testInfo) => {
    only1080(testInfo);
    await openLab(page);
    // 마디 2(tick 3840)부터 곡 끝까지 네 박. 구간 앞의 박자 소리가 한꺼번에 울리면(시각 0) 첫 소리 시각이 틀어진다.
    const result = await render(page, { piece: 'steps', bpm: 120, sound: PARTS.beat, countIn: false, fromTick: 3840, seconds: 4, hertzWindow: CLICK_WINDOW });
    expectOnsets(result.onsets, every(4, 0.5));
    [1500, 1000, 1000, 1000].forEach((hz, i) => {
      expect(Math.abs(result.hertz[i] - hz), `${i + 1}번째 박 ${result.hertz[i].toFixed(0)}Hz`).toBeLessThan(150);
    });
  });

  test('소리 계획이 모두 꺼져 있으면 음을 하나도 만들지 않는다', async ({ page }, testInfo) => {
    only1080(testInfo);
    await openLab(page);
    const result = await render(page, { piece: 'steps', bpm: 120, sound: PARTS.none, countIn: true, seconds: 6 });
    expect(result.onsets).toEqual([]);
    expect(result.oscillators).toBe(0);
  });
});

test.describe('재생 창구와 무음 시계 (실제 AudioContext)', () => {
  test('손연습: 소리 장치가 깨어 있어도 오실레이터 0개, 화면은 시간에 따라 진행한다', async ({ page }, testInfo) => {
    only1080(testInfo);
    await openLab(page);
    const run = await silentRun(page, 'hands');
    expect(run).toMatchObject({ started: true, clock: 'silent', state: 'PLAYING' });
    expect(run.tick, '예비박 한 마디(120 BPM 2초)가 지나 재생 중').toBeGreaterThan(100);
    expect(run.tick).toBeLessThan(1500);
    expect((await audioCounts(page)).oscillators, '손연습은 완전 무음').toBe(0);
  });

  test('대조: 시범 듣기는 같은 조건에서 오디오 시계로 소리를 낸다 (손연습 0개가 헛된 값이 아님을 보인다)', async ({ page }, testInfo) => {
    only1080(testInfo);
    await openLab(page);
    const run = await silentRun(page, 'listen');
    expect(run, '소리 장치가 깨어 있어야 위 시험이 의미가 있다').toMatchObject({ started: true, clock: 'audio', contextState: 'running' });
    // 120 BPM, 2.4초 뒤: 예비박 클릭 4 + 첫 음 1 + 첫 박자 소리 1 = 6. 시작 때 한 번만 예약했다면 1 이다(25ms 타이머가 계속 돌아야 6).
    expect((await audioCounts(page)).oscillators).toBeGreaterThanOrEqual(6);
  });
});
