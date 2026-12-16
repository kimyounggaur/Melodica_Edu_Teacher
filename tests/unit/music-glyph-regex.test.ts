import { describe, expect, it } from 'vitest';
import { MUSIC_GLYPH } from '../support/hooks';

// C3·부품 모음 시험이 함께 쓰는 기호 문자 검사식(이스케이프로 적은 것). 설계서 부록 C: U+1D100~1D1FF, U+E000~F8FF
describe('MUSIC_GLYPH (C3: 악보 영역에 음악 기호 문자가 없어야 한다)', () => {
  it('악보 글꼴 기호 영역(U+1D100~1D1FF)의 문자를 잡는다', () => {
    expect(MUSIC_GLYPH.test('\u{1D100}')).toBe(true);
    expect(MUSIC_GLYPH.test('\u{1D11E}')).toBe(true); // 높은음자리표
    expect(MUSIC_GLYPH.test('\u{1D1FF}')).toBe(true);
  });

  it('사용자 지정 영역(U+E000~F8FF)의 문자를 잡는다: 악보 글꼴이 기호를 놓는 자리(높은음자리표 U+E050 등)', () => {
    expect(MUSIC_GLYPH.test('')).toBe(true);
    expect(MUSIC_GLYPH.test('')).toBe(true); // Bravura gClef
    expect(MUSIC_GLYPH.test('')).toBe(true); // Bravura noteheadBlack
    expect(MUSIC_GLYPH.test('')).toBe(true);
  });

  it('영역 밖 문자는 잡지 않는다: 한글·숫자·하이픈·경계 바로 밖', () => {
    for (const text of ['도 레 미', '가', 'C4', '1=C', '-', '--', 'a-b', '\u{1D0FF}', '\u{1D200}', '\uDFFF', '豈']) {
      expect(MUSIC_GLYPH.test(text), JSON.stringify(text)).toBe(false);
    }
  });

  it('글 속에 하나라도 끼어 있으면 잡는다', () => {
    expect(MUSIC_GLYPH.test('악보  높은음자리표')).toBe(true);
  });
});
