import { describe, expect, it } from 'vitest';
import { isBrowserSupported } from '../../src/app/browserSupport';

const css = (ok: boolean, register: boolean) => {
  const base = { supports: () => ok } as { supports: () => boolean; registerProperty?: () => void };
  if (register) base.registerProperty = () => undefined;
  return base;
};

describe('isBrowserSupported', () => {
  it('color-mix 와 registerProperty 가 모두 있어야 쓸 수 있다', () => {
    expect(isBrowserSupported(css(true, true))).toBe(true);
    expect(isBrowserSupported(css(false, true))).toBe(false);
    expect(isBrowserSupported(css(true, false))).toBe(false);
  });
  it('CSS 객체가 없거나 supports 가 없으면 쓸 수 없다', () => {
    expect(isBrowserSupported({})).toBe(false);
  });
});
