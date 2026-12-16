// 시작 화면 소리 한 줄 시험 (설계서 5.1·6.7): 아직 깨우지 않은 상태와 깨우는 중 상태를 다른 말로 알린다.
import { describe, expect, test } from 'vitest';
import type { AudioStatus } from '../../src/state/audioStatus';
import { startSoundLine } from '../../src/screens/start/soundLine';

describe('startSoundLine', () => {
  test('아직 깨우지 않았으면(처음 연 시작 화면) 누르면 준비된다고 알리고, 준비하는 중이라고 하지 않는다', () => {
    const line = startSoundLine(true, 'idle');
    expect(line).toContain("'수업 시작'을 누르면 준비돼요");
    expect(line).not.toContain('준비하는 중');
  });

  test('깨우는 중에만 "준비하는 중"이라고 한다', () => {
    expect(startSoundLine(true, 'waking')).toBe('소리: 켬 — 준비하는 중이에요');
  });

  test('깨어 있으면 준비됐다고 한다', () => {
    expect(startSoundLine(true, 'ready')).toBe('소리: 켬 — 준비됐어요');
  });

  test('깨우지 못했으면 이 브라우저에서 쓸 수 없다고 한다', () => {
    expect(startSoundLine(true, 'failed')).toBe('소리: 이 브라우저에서는 쓸 수 없어요');
  });

  test('설정에서 소리를 끄면 장치 상태와 상관없이 끔이다', () => {
    const all: AudioStatus[] = ['idle', 'waking', 'ready', 'failed'];
    for (const status of all) expect(startSoundLine(false, status)).toBe('소리: 끔');
  });

  test('다섯 가지 줄이 서로 다르다', () => {
    const lines = [startSoundLine(false, 'idle'), startSoundLine(true, 'idle'), startSoundLine(true, 'waking'), startSoundLine(true, 'ready'), startSoundLine(true, 'failed')];
    expect(new Set(lines).size).toBe(5);
  });
});
