// 시작 화면 소리·오프라인 한 줄 시험 (설계서 5.1·6.7): 아직 깨우지 않은 상태와 깨우는 중 상태를 다른 말로 알린다.
import { describe, expect, test } from 'vitest';
import type { AudioStatus } from '../../src/state/audioStatus';
import { startOfflineLine } from '../../src/screens/start/offlineLine';
import { canCheckSound, startSoundLine } from '../../src/screens/start/soundLine';

const text = (line: { head: string; detail: string }) => `${line.head} · ${line.detail}`;

describe('startSoundLine', () => {
  test('아직 깨우지 않았으면(처음 연 시작 화면) 시작하면 준비된다고 알리고, 준비하는 중이라고 하지 않는다', () => {
    const line = startSoundLine(true, 'idle');
    expect(line).toEqual({ head: '소리 켬', detail: '시작하면 준비돼요' });
    expect(text(line)).not.toContain('준비하는 중');
  });

  test('깨우는 중에만 "준비하는 중"이라고 한다', () => {
    expect(startSoundLine(true, 'waking')).toEqual({ head: '소리 켬', detail: '준비하는 중이에요' });
  });

  test('깨어 있으면 준비됐다고 한다', () => {
    expect(startSoundLine(true, 'ready')).toEqual({ head: '소리 켬', detail: '준비됐어요' });
  });

  test('깨우지 못했으면 이 브라우저에서 쓸 수 없다고 한다', () => {
    expect(startSoundLine(true, 'failed')).toEqual({ head: '소리를 켤 수 없음', detail: '이 브라우저에서는 쓸 수 없어요' });
  });

  test('설정에서 소리를 끄면 장치 상태와 상관없이 끔이고, 어디서 켜는지 알린다', () => {
    const all: AudioStatus[] = ['idle', 'waking', 'ready', 'failed'];
    for (const status of all) expect(startSoundLine(false, status)).toEqual({ head: '소리 끔', detail: '설정에서 켤 수 있어요' });
  });

  test('다섯 가지 줄이 서로 다르다', () => {
    const lines = [startSoundLine(false, 'idle'), startSoundLine(true, 'idle'), startSoundLine(true, 'waking'), startSoundLine(true, 'ready'), startSoundLine(true, 'failed')].map(text);
    expect(new Set(lines).size).toBe(5);
  });
});

describe('canCheckSound', () => {
  test("'소리 확인'은 소리를 켜 두고 장치가 막히지 않았을 때만 보인다", () => {
    expect(canCheckSound(true, 'idle')).toBe(true);
    expect(canCheckSound(true, 'waking')).toBe(true);
    expect(canCheckSound(true, 'ready')).toBe(true);
    expect(canCheckSound(true, 'failed')).toBe(false);
    expect(canCheckSound(false, 'idle')).toBe(false);
    expect(canCheckSound(false, 'ready')).toBe(false);
  });
});

describe('startOfflineLine', () => {
  test('준비됨만 준비된 모양(ready)이고 나머지는 아니다', () => {
    expect(startOfflineLine('ready')).toEqual({ head: '오프라인 준비됨', detail: '인터넷 없이도 수업해요', ready: true });
    expect(startOfflineLine('preparing')).toEqual({ head: '오프라인 준비 중', detail: '잠시만요', ready: false });
    expect(startOfflineLine('checking').ready).toBe(false);
    expect(startOfflineLine('unsupported').ready).toBe(false);
  });

  test('네 가지 줄이 서로 다르다', () => {
    const lines = (['ready', 'preparing', 'checking', 'unsupported'] as const).map((s) => text(startOfflineLine(s)));
    expect(new Set(lines).size).toBe(4);
  });
});
