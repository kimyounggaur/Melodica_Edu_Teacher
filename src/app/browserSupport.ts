// 지원하지 않는 브라우저를 가린다 (설계서 5.12, 2.5 j). Tailwind 4 가 기대는 CSS 기능 둘이 모두 되는 브라우저만 쓴다:
// color-mix() 와 CSS.registerProperty (대략 Chrome·Edge 111, Safari 16.4, Firefox 128 이상). 화면이 깨진 채 수업에 들어가지 않게 하려는 검사다.
type CssLike = { supports?: (property: string, value: string) => boolean } & object;

/** 이 브라우저가 멜로디카 클래스를 쓸 수 있는가. 시험에서는 CSS 대역을 넘겨 본다 */
export function isBrowserSupported(css: CssLike | undefined = typeof CSS === 'undefined' ? undefined : CSS): boolean {
  if (!css || typeof css.supports !== 'function') return false;
  return css.supports('color', 'color-mix(in srgb, red, blue)') && 'registerProperty' in css;
}
