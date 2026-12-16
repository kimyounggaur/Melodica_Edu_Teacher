import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { APP_VERSION } from '../../src/storage/version';

// 앱 판은 package.json 의 version 과 같아야 한다 (시작 화면·설정의 "2.0.0", 백업 파일의 appVersion).
describe('앱 판', () => {
  test('APP_VERSION 이 package.json 의 version 과 같다', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
    expect(APP_VERSION).toBe(pkg.version);
  });
  test('2.0.0 이다', () => {
    expect(APP_VERSION).toBe('2.0.0');
  });
});
