import type { SVGProps } from 'react';
import { GLYPHS, type Glyph as GlyphData } from './glyphs';

/** 기호 하나의 이름 (설계서 부록 F의 11개) */
export type GlyphName = keyof typeof GLYPHS;

/** 윤곽의 단위: 1 오선 칸(staff space) = 250 */
export const GLYPH_UNIT = 250;

/** 화면에 놓는 위치와 크기: (x, y)는 기호의 기준선 원점, space는 오선 한 칸의 화면 크기 */
export type GlyphPlacement = { x: number; y: number; space: number };

export type GlyphBox = { x: number; y: number; width: number; height: number };

/** 기호의 종류 — 화면 테스트가 `data-symbol`로 찾는다(높은음자리표·박자표 겹침 B7, 기호가 path인지 C3) */
export const SYMBOL_KIND = {
  gClef: 'clef',
  noteheadWhole: 'notehead',
  noteheadHalf: 'notehead',
  noteheadBlack: 'notehead',
  restWhole: 'rest',
  restHalf: 'rest',
  restQuarter: 'rest',
  timeSig3: 'time-signature',
  timeSig4: 'time-signature',
  accidentalSharp: 'accidental',
  augmentationDot: 'dot',
} as const satisfies Record<GlyphName, string>;

/** 오선 한 칸이 `space`일 때의 배율: 윤곽 단위 250이 한 칸이 된다 */
export const glyphScale = (space: number) => space / GLYPH_UNIT;

/**
 * 기호가 화면에서 차지하는 상자. <Glyph>와 같은 배율·이동을 적용해서 돌려주므로
 * 가로 배치 계산(높은음자리표 → 0.6칸 → 박자표 → 1.5칸 → 음표)과 겹침 확인에 그대로 쓴다.
 */
export function glyphBox(name: GlyphName, { x, y, space }: GlyphPlacement): GlyphBox {
  const [x0, y0, x1, y1] = (GLYPHS[name] as GlyphData).box;
  const s = glyphScale(space);
  return { x: x + x0 * s, y: y + y0 * s, width: (x1 - x0) * s, height: (y1 - y0) * s };
}

/** 기호의 가로 폭(다음 기호를 놓을 자리를 셈할 때): advance × 배율 */
export const glyphAdvance = (name: GlyphName, space: number) => (GLYPHS[name] as GlyphData).advance * glyphScale(space);

type Props = GlyphPlacement &
  Omit<SVGProps<SVGPathElement>, 'd' | 'transform' | 'x' | 'y' | 'name'> & {
    name: GlyphName;
    /** false 이면 `data-symbol`을 붙이지 않는다. 박자표처럼 숫자 두 개를 한 묶음(<g data-symbol>)으로 셀 때 쓴다. */
    mark?: boolean;
  };

/**
 * 음악 기호를 글꼴이 아니라 SVG path로 그린다: <path d transform="translate(x y) scale(s)">, s = 한 칸 ÷ 250.
 * 글꼴 파일이 없어도 어느 기기에서나 같은 모양이다. 색은 기본으로 글자색(currentColor)을 따른다.
 */
export function Glyph({ name, x, y, space, fill = 'currentColor', style, mark = true, ...rest }: Props) {
  const glyph: GlyphData = GLYPHS[name];
  const s = glyphScale(space);
  return (
    <path
      {...rest}
      data-symbol={mark ? SYMBOL_KIND[name] : undefined}
      data-glyph={mark ? name : undefined}
      d={glyph.d}
      transform={`translate(${x} ${y}) scale(${s})`}
      // 색은 style로 준다: 'var(--ink)' 같은 토큰도 어느 브라우저에서나 먹는다
      style={{ fill, ...style }}
    />
  );
}
