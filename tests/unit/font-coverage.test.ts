import { readFileSync, statSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { collectGlyphs, EXTRA_CHARS, textsOf } from '../../scripts/collect-glyphs.mjs';
import { GLYPHS_JSON, inspectWoff2, WEIGHT_RANGE, WOFF2 } from '../../scripts/subset-font.mjs';

// 설계서 N1-1: 앱에 쓰이는 글자가 모두 내장 글꼴 안에 있는지. 빠진 글자는 교실 컴퓨터의 기기 글꼴로 나온다(C2).
// 글꼴은 이 테스트가 돌기 전에 globalSetup 이 새로 만든다.

const root = new URL('../../', import.meta.url);
const inFont: string[] = JSON.parse(readFileSync(new URL(GLYPHS_JSON, root), 'utf8'));

describe('글자 모으기 (collect-glyphs)', () => {
  test('문자열·템플릿 글자·JSX 글자·JSX 속성을 모으고, 주석은 모으지 않는다', () => {
    const code = `
      // 한줄주석뺌
      /* 블록주석뺌 */
      const a = '문자열가';
      const b = \`템플릿나 \${a} 끝\`;
      export const C = () => <button aria-label="속성다">JSX글자라</button>;
    `;
    const all = textsOf(code, 'x.tsx').join('');
    for (const ch of '문자열가템플릿나끝속성다JSX글자라') expect(all, ch).toContain(ch);
    for (const ch of '한줄주석뺌블록') expect(all, ch).not.toContain(ch);
  });

  test('.ts 파일은 JSX 없이 읽는다(타입 단정 <T>x 가 JSX로 오해되지 않는다)', () => {
    expect(textsOf("const n = <number>(<unknown>'가나');", 'x.ts').join('')).toContain('가나');
  });

  test('줄바꿈·탭 같은 제어 문자는 글자로 치지 않는다', () => {
    const { used } = collectGlyphs();
    for (const ch of used) expect(ch >= ' ' && ch !== '\u007f', JSON.stringify(ch)).toBe(true);
  });

  test('ASCII 전체와 설계서의 덧붙이는 기호가 늘 들어 있다', () => {
    const { chars } = collectGlyphs();
    for (const ch of EXTRA_CHARS) expect(chars.has(ch), ch).toBe(true);
    expect(EXTRA_CHARS).toContain('~');
    for (const ch of '·–—↔→←♯♭…“”‘’×①⑧') expect(EXTRA_CHARS, ch).toContain(ch);
  });
});

describe('내장 글꼴 (subset-font)', () => {
  test('src/ 에서 모은 글자가 모두 글꼴에 있다 (빠진 글자 = 기기 글꼴로 나오는 글자)', () => {
    const { chars } = collectGlyphs();
    const set = new Set(inFont);
    expect([...chars].filter((ch) => !set.has(ch))).toEqual([]);
  });

  test('glyphs.json 은 woff2 파일 안의 문자 대응표와 같다', async () => {
    const info = await inspectWoff2(readFileSync(new URL(WOFF2, root)));
    expect(info.chars).toEqual(inFont);
  });

  test('woff2 형식이고, 굵기 400~800 가변 축이 한 파일에 들어 있다', async () => {
    const info = await inspectWoff2(readFileSync(new URL(WOFF2, root)));
    expect(info.magic).toBe('wOF2');
    expect(info.axes.wght).toMatchObject({ min: WEIGHT_RANGE.min, max: WEIGHT_RANGE.max });
  });

  test('글꼴 파일은 200KB 이하', () => {
    expect(statSync(new URL(WOFF2, root)).size).toBeLessThanOrEqual(200 * 1024);
  });
});
