export declare const SOURCE: string;
export declare const OUT_DIR: string;
export declare const WOFF2: string;
export declare const GLYPHS_JSON: string;
export declare const WEIGHT_RANGE: { min: number; max: number };
/** 글꼴 바이트(sfnt)에 들어 있는 글자를 코드 순서로 */
export declare function containedChars(font: Uint8Array): string[];
/** 만들어진 woff2 를 다시 읽어 정말 들어 있는 글자와 굵기 범위를 돌려준다 */
export declare function inspectWoff2(woff2: Uint8Array): Promise<{
  magic: string;
  chars: string[];
  axes: Record<string, { min: number; default: number; max: number }>;
}>;
