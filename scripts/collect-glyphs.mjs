// 앱에 쓰이는 글자 모으기 (설계서 N1-1).
//
// src/ 의 TypeScript 파일에서 "글자로 나오는 것"만 읽는다: 문자열, 템플릿 글자, JSX 글자.
// 주석은 읽지 않는다(구문 분석기가 주석을 따로 두므로 문자열만 걸러진다).
// 여기에 ASCII 전체와 기호 몇 개(EXTRA_CHARS)를 더해 .cache/glyphs.txt 에 쓴다.
// 이 글자들만 남겨 글꼴을 자르는 일은 scripts/subset-font.mjs 가 한다.
//
// 설계서는 `typescript` 패키지의 파서를 쓰라고 했지만, 설치된 TypeScript 7 은 createSourceFile 같은
// 구문 분석 함수를 내놓지 않는다(시험 중인 unstable API뿐). 그래서 @babel/parser 로 같은 일을 한다.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from '@babel/parser';

/** 코드에 직접 쓰이지 않아도 늘 필요한 글자: ASCII 전체, 가운뎃점·줄표·화살표·올림내림표·따옴표·곱셈표·동그라미 숫자 ①~⑧ */
export const EXTRA_CHARS =
  Array.from({ length: 0x7e - 0x20 + 1 }, (_, i) => String.fromCharCode(0x20 + i)).join('') +
  '·–—↔→←♯♭…“”‘’×①②③④⑤⑥⑦⑧';

/** 구문 분석기가 노드에 붙여 두는, 글자와 상관없는 것들 (주석·원문·위치) */
const SKIP_KEYS = new Set(['loc', 'start', 'end', 'extra', 'comments', 'tokens', 'leadingComments', 'trailingComments', 'innerComments', 'range']);

function* sourceFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (path.replaceAll('\\', '/').endsWith('src/styles/fonts')) continue; // 만들어진 글꼴 폴더
      yield* sourceFiles(path);
    } else if (['.ts', '.tsx'].includes(extname(entry.name)) && !entry.name.endsWith('.d.ts')) {
      yield path;
    }
  }
}

function addTexts(node, out) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) addTexts(child, out);
    return;
  }
  switch (node.type) {
    case 'StringLiteral':
    case 'DirectiveLiteral':
    case 'JSXText':
      out.push(node.value);
      break;
    case 'TemplateElement':
      out.push(node.value.cooked ?? node.value.raw);
      break;
  }
  for (const [key, child] of Object.entries(node)) {
    if (!SKIP_KEYS.has(key)) addTexts(child, out);
  }
}

/** 한 파일의 글자로 나오는 문자열들 */
export function textsOf(code, filename) {
  const ast = parse(code, {
    sourceType: 'module',
    plugins: filename.endsWith('.tsx') ? ['typescript', 'jsx'] : ['typescript'],
  });
  const out = [];
  addTexts(ast.program, out);
  return out;
}

/** 화면에 나올 수 있는 글자인가 (줄바꿈·탭 같은 제어 문자는 뺀다) */
const isShown = (ch) => ch >= ' ' && ch !== '\u007f' && !(ch >= '\u0080' && ch <= '\u009f');

/**
 * src/ 아래에서 쓰는 글자를 모은다. 돌려주는 값:
 * - chars: 코드에서 모은 글자 + EXTRA_CHARS
 * - used: 코드에서 모은 글자만 (EXTRA_CHARS를 뺀 것이 아니라 "코드에 실제로 있는" 글자)
 * - files: 읽은 파일들
 */
export function collectGlyphs({ root = 'src' } = {}) {
  const used = new Set();
  const files = [];
  for (const file of sourceFiles(root)) {
    files.push(file);
    for (const text of textsOf(readFileSync(file, 'utf8'), file)) {
      for (const ch of text) if (isShown(ch)) used.add(ch);
    }
  }
  const chars = new Set([...used, ...EXTRA_CHARS]);
  return { chars, used, files };
}

const sortedByCodePoint = (set) => [...set].sort((a, b) => a.codePointAt(0) - b.codePointAt(0));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chars, used, files } = collectGlyphs();
  mkdirSync('.cache', { recursive: true });
  writeFileSync('.cache/glyphs.txt', sortedByCodePoint(chars).join(''));
  const hangul = [...chars].filter((c) => c >= '가' && c <= '힣').length;
  console.log(`글자 모으기: 파일 ${files.length}개, 코드의 글자 ${used.size}자 → 모두 ${chars.size}자(한글 ${hangul}자)`);
}
