// 모은 글자만 남겨 한국어 글꼴을 자르기 (설계서 N1-1).
//
// 입력: .cache/glyphs.txt (scripts/collect-glyphs.mjs 가 만듦), assets/fonts/source/NotoSansKR[wght].ttf
// 출력: src/styles/fonts/noto-sans-kr-app.woff2 (굵기 400~800 가변, 글자만 남김)
//       src/styles/fonts/glyphs.json (글꼴 안에 실제로 들어간 글자 목록)
//
// 글꼴을 public/ 이 아니라 src/ 아래에 두는 까닭: CSS 에서 상대 경로로 부르면 Vite 가 파일 이름에
// 해시를 붙이고 배포 경로(base)도 맞춰 주어서, 미리보기를 하위 경로에 올려도 깨지지 않는다.
//
// 설계서 예시와 다른 점: glyphs.json 에 "요청한 글자"가 아니라, 자른 글꼴의 문자 대응표(cmap)를
// harfbuzz 로 읽어 "실제로 들어간 글자"를 적는다. 원본 글꼴에 없는 글자는 조용히 빠지므로,
// 요청한 글자를 그대로 적으면 빠진 글자(= 기기 글꼴로 나오는 글자)를 잡을 수 없기 때문이다.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import fontverter from 'fontverter';
import * as hb from 'harfbuzzjs';
import subsetFont from 'subset-font';

export const SOURCE = 'assets/fonts/source/NotoSansKR[wght].ttf';
export const OUT_DIR = 'src/styles/fonts';
export const WOFF2 = `${OUT_DIR}/noto-sans-kr-app.woff2`;
export const GLYPHS_JSON = `${OUT_DIR}/glyphs.json`;
/** 굵기 범위: 400(보통)~800(아주 굵게)을 한 파일에 */
export const WEIGHT_RANGE = { min: 400, max: 800 };

/** 글꼴 바이트에 들어 있는 글자를 코드 순서로 */
export function containedChars(font) {
  const face = new hb.Face(new hb.Blob(font));
  return [...face.collectUnicodes()].sort((a, b) => a - b).map((cp) => String.fromCodePoint(cp));
}

/** 만들어진 woff2 를 다시 읽어, 정말 들어 있는 글자와 굵기 범위를 돌려준다 (테스트와 점검용) */
export async function inspectWoff2(woff2) {
  const sfnt = await fontverter.convert(Buffer.from(woff2), 'sfnt');
  const face = new hb.Face(new hb.Blob(sfnt));
  return {
    magic: Buffer.from(woff2).subarray(0, 4).toString('latin1'),
    chars: containedChars(sfnt),
    axes: face.getAxisInfos(),
  };
}

async function main() {
  const wanted = readFileSync('.cache/glyphs.txt', 'utf8');
  const started = Date.now();

  const sfnt = await subsetFont(readFileSync(SOURCE), wanted, {
    targetFormat: 'sfnt',
    variationAxes: { wght: WEIGHT_RANGE },
  });
  const contained = containedChars(sfnt);
  const woff2 = await fontverter.convert(sfnt, 'woff2');

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(WOFF2, woff2);
  writeFileSync(GLYPHS_JSON, JSON.stringify(contained));

  const asked = new Set(wanted);
  const missing = [...asked].filter((ch) => !contained.includes(ch));
  console.log(`글꼴: ${asked.size}자 중 ${asked.size - missing.length}자 담김, ${woff2.length.toLocaleString('en-US')} bytes, ${((Date.now() - started) / 1000).toFixed(1)}초`);
  if (missing.length > 0) console.log(`  원본 글꼴에 없는 글자 ${missing.length}자(기기 글꼴로 나옴): ${missing.join(' ')}`);
}

import { pathToFileURL } from 'node:url';
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
