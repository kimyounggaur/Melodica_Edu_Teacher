// 설정 저장소 (설계서 7.4, N4-1). 설계서가 적은 검증된 3개(새로고침 뒤 유지 · 1.x 옮기기와 1.x 키 보존 · 깨진 1.x 값 무시)에,
// 기본값 표·옮기기 규칙·2.0 값 우선·저장 공간이 없는 환경을 더했다.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { soundPlan } from '../../src/engine/soundPolicy';
import { settingsFromV1 } from '../../src/storage/v1Import';
import { MemoryStorage, bootStores, v1Envelope, v2Persisted } from './support/storeLab';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const V1_KEY = 'melodica.settings.v1';
const V2_KEY = 'melodica.v2.settings';

const V1_ALL = {
  bpm: 80, volume: 0.9, showNames: false, showFingers: true, showHand: false,
  reducedMotion: true, ctrlEnabled: true, instrumentLow: 60, instrumentHigh: 84,
};

describe('설정 저장소: 설계서 7.4의 표', () => {
  test('기본값이 표와 같고, 저장 키는 melodica.v2.settings 이다', async () => {
    const { settings } = await bootStores();
    expect(settings.SETTINGS_KEY).toBe(V2_KEY);
    expect(settings.DEFAULT_SETTINGS).toEqual({
      soundOn: true, volume: 0.25, beatVolume: 0.5, countIn: true, followGuide: true, metronome: true, latencyMs: 0,
      bpm: 60, repeat: false,
      showNames: true, showFingers: true, showHand: true,
      contrast: 'normal', motion: 'system', edgeInset: 0, fullscreenOnStart: true,
      keyHints: false, ctrlLowOctave: false, instrumentLow: null, instrumentHigh: null,
    });
    const state = settings.useSettings.getState();
    for (const [key, value] of Object.entries(settings.DEFAULT_SETTINGS)) expect(state[key as keyof typeof state], key).toBe(value);
  });

  test('저장소의 설정을 소리 규칙(soundPlan)에 그대로 넘길 수 있다', async () => {
    const { settings } = await bootStores();
    const s = settings.useSettings.getState();
    expect(soundPlan('play', s)).toEqual({ keys: true, guide: true, countIn: true, beat: true });
    expect(soundPlan('hands', s)).toEqual({ keys: false, guide: false, countIn: false, beat: false });
    settings.useSettings.getState().update({ soundOn: false });
    expect(soundPlan('look', settings.useSettings.getState())).toEqual({ keys: false, guide: false, countIn: false, beat: false });
  });

  test('reset() 은 기본값으로 되돌리고 저장도 되돌린다', async () => {
    const lab = await bootStores();
    lab.settings.useSettings.getState().update({ bpm: 100, contrast: 'high' });
    lab.settings.useSettings.getState().reset();
    expect(lab.settings.useSettings.getState()).toMatchObject(lab.settings.DEFAULT_SETTINGS);
    const reloaded = await bootStores(lab.storage);
    expect(reloaded.settings.useSettings.getState()).toMatchObject(lab.settings.DEFAULT_SETTINGS);
  });
});

describe('설정 저장소: 검증된 3개', () => {
  test('1. 바꾼 설정은 새로고침한 뒤에도 그대로다', async () => {
    const lab = await bootStores();
    lab.settings.useSettings.getState().update({
      bpm: 90, volume: 0.4, showNames: false, contrast: 'high', motion: 'reduce', edgeInset: 5, instrumentLow: 55, instrumentHigh: 80,
    });
    const saved = JSON.parse(lab.storage.getItem(V2_KEY) ?? 'null') as { state: Record<string, unknown>; version: number };
    expect(saved.version).toBe(2);
    // 저장되는 것은 설정 20개뿐이다(update·reset 같은 동작 함수는 빠진다)
    expect(Object.keys(saved.state).sort()).toEqual(Object.keys(lab.settings.DEFAULT_SETTINGS).sort());

    const reloaded = await bootStores(lab.storage);
    expect(reloaded.settings.useSettings.getState()).toMatchObject({
      bpm: 90, volume: 0.4, showNames: false, contrast: 'high', motion: 'reduce', edgeInset: 5, instrumentLow: 55, instrumentHigh: 80,
      soundOn: true, countIn: true,
    });
  });

  test('2. 첫 실행에서 1.x 값을 옮기고, 1.x 키는 지우지도 바꾸지도 않는다', async () => {
    const storage = new MemoryStorage({ [V1_KEY]: v1Envelope(V1_ALL) });
    const v1Text = storage.getItem(V1_KEY);
    const lab = await bootStores(storage);
    expect(lab.settings.useSettings.getState()).toMatchObject({
      bpm: 80,
      volume: 0.6, // 1.x 의 0.9 는 0.6 으로
      showNames: false, showFingers: true, showHand: false,
      motion: 'reduce', ctrlLowOctave: true,
      instrumentLow: 60, instrumentHigh: 84,
      // 1.x 가 저장하지 않던 것은 기본값
      soundOn: true, countIn: true, metronome: true, repeat: false, contrast: 'normal',
    });
    expect(storage.getItem(V1_KEY)).toBe(v1Text);

    // 설정을 바꾸면 2.0 키에 저장되고, 1.x 키는 여전히 그대로다. 다음 실행부터는 2.0 값이 이긴다.
    lab.settings.useSettings.getState().update({ bpm: 100 });
    expect(storage.getItem(V1_KEY)).toBe(v1Text);
    const reloaded = await bootStores(storage);
    expect(reloaded.settings.useSettings.getState()).toMatchObject({ bpm: 100, showNames: false, instrumentLow: 60 });
    expect(storage.getItem(V1_KEY)).toBe(v1Text);
  });

  test.each([
    ['JSON 이 깨졌다', '{not json'],
    ['다른 schemaVersion', v1Envelope({ bpm: 80, showNames: false }, 2)],
    ['data 가 객체가 아니다', v1Envelope('설정')],
    ['data 가 배열이다', v1Envelope([80])],
    ['data 가 없다', JSON.stringify({ schemaVersion: 1 })],
    ['봉투가 아니라 값만 있다', JSON.stringify({ bpm: 80 })],
    ['비어 있다', ''],
  ])('3. 깨진 1.x 값은 무시한다 — %s', async (_name, raw) => {
    const lab = await bootStores(new MemoryStorage({ [V1_KEY]: raw }));
    expect(lab.settings.useSettings.getState()).toMatchObject(lab.settings.DEFAULT_SETTINGS);
  });

  test('3. 값이 틀린 항목만 건너뛰고 맞는 항목은 옮긴다', async () => {
    const data = {
      bpm: 47, // 5 단위가 아니다
      volume: 7, // 범위 밖
      showNames: 'yes', // 참·거짓이 아니다
      showFingers: false, // 맞다
      reducedMotion: 'true', // 참·거짓이 아니다
      ctrlEnabled: 1, // 참·거짓이 아니다
      instrumentLow: 60, instrumentHigh: 40, // 낮은 음이 더 높다
    };
    const lab = await bootStores(new MemoryStorage({ [V1_KEY]: v1Envelope(data) }));
    const s = lab.settings.useSettings.getState();
    expect(s).toMatchObject({ ...lab.settings.DEFAULT_SETTINGS, showFingers: false });
  });
});

describe('1.x 설정 옮기기 규칙 (settingsFromV1)', () => {
  test('모든 항목의 옮김', () => {
    expect(settingsFromV1(V1_ALL)).toEqual({
      bpm: 80, volume: 0.6, showNames: false, showFingers: true, showHand: false, motion: 'reduce', ctrlLowOctave: true,
      instrumentLow: 60, instrumentHigh: 84,
    });
  });

  test.each([
    [{ bpm: 40 }, { bpm: 40 }],
    [{ bpm: 120 }, { bpm: 120 }],
    [{ bpm: 125 }, {}],
    [{ bpm: 35 }, {}],
    [{ bpm: 62 }, {}],
    [{ bpm: Number.NaN }, {}],
    [{ volume: 0 }, { volume: 0 }],
    [{ volume: 0.3 }, { volume: 0.3 }],
    [{ volume: 0.6 }, { volume: 0.6 }],
    [{ volume: 1 }, { volume: 0.6 }],
    [{ volume: 1.01 }, {}],
    [{ volume: -0.01 }, {}],
    [{ reducedMotion: true }, { motion: 'reduce' }],
    [{ reducedMotion: false }, { motion: 'system' }], // 꺼 둔 것은 '기기 설정 따름'으로
    [{ ctrlEnabled: true }, { ctrlLowOctave: true }],
    [{ ctrlEnabled: false }, { ctrlLowOctave: false }],
    [{ instrumentLow: 60, instrumentHigh: 60 }, { instrumentLow: 60, instrumentHigh: 60 }],
    [{ instrumentLow: 0, instrumentHigh: 127 }, { instrumentLow: 0, instrumentHigh: 127 }],
    [{ instrumentLow: 61, instrumentHigh: 60 }, {}],
    [{ instrumentLow: 60 }, {}], // 둘 다 있거나 둘 다 없어야 한다
    [{ instrumentLow: null, instrumentHigh: null }, {}],
    [{ instrumentLow: 60.5, instrumentHigh: 70 }, {}],
    [{ instrumentLow: 60, instrumentHigh: 128 }, {}],
    [{ unknownKey: true, showHand: true }, { showHand: true }], // 모르는 항목은 건너뛴다
  ])('%j → %j', (v1, expected) => {
    expect(settingsFromV1(v1)).toEqual(expected);
  });

  test.each([[null], [undefined], ['설정'], [7], [[1, 2]]])('객체가 아니면 아무것도 옮기지 않는다: %j', (value) => {
    expect(settingsFromV1(value)).toEqual({});
  });
});

describe('설정 저장소: 2.0 저장값과 저장 공간', () => {
  test('2.0 저장값이 있으면 1.x 값을 다시 옮기지 않고, 빠진 항목은 기본값으로 채운다', async () => {
    const storage = new MemoryStorage({
      [V1_KEY]: v1Envelope(V1_ALL),
      [V2_KEY]: v2Persisted({ bpm: 70, contrast: 'high' }),
    });
    const lab = await bootStores(storage);
    expect(lab.settings.useSettings.getState()).toMatchObject({
      ...lab.settings.DEFAULT_SETTINGS, bpm: 70, contrast: 'high', // 1.x 의 80·showNames:false 는 쓰지 않는다
    });
  });

  test('저장소 판이 다르면(예: 판 1) 옛 값을 쓰지 않고 첫 실행처럼 연다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined); // zustand 가 "옮길 방법이 없다"고 알린다
    const storage = new MemoryStorage({ [V2_KEY]: v2Persisted({ bpm: 70 }, 1), [V1_KEY]: v1Envelope({ bpm: 85 }) });
    const lab = await bootStores(storage);
    expect(lab.settings.useSettings.getState().bpm).toBe(85); // 2.0 판 1 값이 아니라 1.x 값
  });

  test('저장 공간을 못 쓰는 환경(브라우저가 localStorage 접근을 막은 경우)에서도 설정은 메모리에서 동작한다', async () => {
    vi.resetModules();
    // 쿠키·사이트 데이터를 막은 브라우저는 localStorage 를 읽는 순간 SecurityError 를 던진다
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('접근할 수 없어요', 'SecurityError');
      },
    });
    try {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { useSettings } = await import('../../src/state/settingsStore');
      expect(useSettings.getState().bpm).toBe(60);
      useSettings.getState().update({ bpm: 95 });
      expect(useSettings.getState().bpm).toBe(95);
      expect(warn).toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });
});
