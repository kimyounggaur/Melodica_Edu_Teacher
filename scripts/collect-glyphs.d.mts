export declare const EXTRA_CHARS: string;
export declare function textsOf(code: string, filename: string): string[];
export declare function collectGlyphs(options?: { root?: string }): {
  /** 코드에서 모은 글자 + EXTRA_CHARS */
  chars: Set<string>;
  /** 코드에 실제로 쓰인 글자 */
  used: Set<string>;
  files: string[];
};
