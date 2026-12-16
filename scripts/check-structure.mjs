// 구조 규칙 검사 (설계서 N0-1 · 항목 C5)
//  1) src/ 의 .ts·.tsx 파일은 300줄 이하 (그림 데이터 파일은 예외)
//  2) any 타입 금지
//  3) src/screens/ 의 파일은 useState를 3개까지만
//  4) src/app/App.tsx 는 200줄 이하
//  5) src/engine/ 은 React 를 불러오지 않는다 (엔진은 화면을 모른다, 설계서 N2-2)
//  6) src/screens/ 는 setInterval 을 쓰지 않는다 (박·음·예비박 숫자는 엔진의 프레임에서만 온다, 설계서 6.8·N4-4)
// 어기면 "파일:줄 설명"을 출력하고 종료 코드 1로 끝난다.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = join(import.meta.dirname, '..');
const srcDir = join(root, 'src');

const MAX_LINES = 300;
const MAX_APP_LINES = 200;
const MAX_USE_STATE = 3;
const LINE_LIMIT_EXCEPTIONS = new Set([
  'src/draw/glyphs.ts',
  'src/draw/hand/RightHandRig.tsx',
  'src/draw/shell/MelodicaShell.tsx',
]);

function listSources(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) files.push(...listSources(full));
    else if (/\.(ts|tsx)$/.test(name)) files.push(full);
  }
  return files;
}

/** 줄 번호가 달라지지 않게, 주석은 지우되 줄바꿈은 남긴다. */
function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const ANY_TYPE = /(:\s*any\b|\bas\s+any\b|<any[\s,>]|\bany\[\]|\bArray<any>)/;
const USE_STATE = /\buseState\s*[<(]/g;
// setInterval( · window.setInterval( · globalThis.setInterval(
const SET_INTERVAL = /\bsetInterval\s*\(/;
// from 'react' · from "react-dom/client" · import('react') · require('react')
const REACT_IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*)['"]react(?:-dom)?(?:\/[^'"]*)?['"]/;

const problems = [];
const files = listSources(srcDir);

for (const file of files) {
  const rel = relative(root, file).split(sep).join('/');
  const text = readFileSync(file, 'utf8');
  const lineCount = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);

  if (!LINE_LIMIT_EXCEPTIONS.has(rel) && lineCount > MAX_LINES) {
    problems.push(`${rel}:${lineCount} 파일이 ${MAX_LINES}줄을 넘어요 (${lineCount}줄)`);
  }
  if (rel === 'src/app/App.tsx' && lineCount > MAX_APP_LINES) {
    problems.push(`${rel}:${lineCount} App.tsx는 ${MAX_APP_LINES}줄 이하여야 해요 (${lineCount}줄)`);
  }

  const code = stripComments(text);
  code.split('\n').forEach((line, index) => {
    if (ANY_TYPE.test(line)) problems.push(`${rel}:${index + 1} any 타입은 쓰지 않아요`);
  });

  if (rel.startsWith('src/engine/')) {
    code.split('\n').forEach((line, index) => {
      if (REACT_IMPORT.test(line)) problems.push(`${rel}:${index + 1} 엔진(src/engine)은 React를 불러오지 않아요 (화면이 엔진을 구독하는 쪽이에요)`);
    });
  }

  if (rel.startsWith('src/screens/')) {
    code.split('\n').forEach((line, index) => {
      if (SET_INTERVAL.test(line)) problems.push(`${rel}:${index + 1} 화면(src/screens)에서는 setInterval 을 쓰지 않아요 (박·음·예비박 숫자는 엔진의 프레임에서만 와요)`);
    });
    const count = (code.match(USE_STATE) ?? []).length;
    if (count > MAX_USE_STATE) {
      problems.push(`${rel}:1 useState가 ${count}개예요. 화면 안에서만 의미 있는 값에 ${MAX_USE_STATE}개까지만 써요 (수업에 영향을 주는 값은 저장소로)`);
    }
  }
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  console.error(`\n구조 검사 실패: ${problems.length}건`);
  process.exit(1);
}
console.log(`구조 검사 통과 (파일 ${files.length}개)`);
