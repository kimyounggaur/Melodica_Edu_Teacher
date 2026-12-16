import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { contrastRatio, hexToRgb, MIN_CONTRAST } from '../support/contrast';

// 설계서 N1-1: src/styles/tokens.css 가 4.5의 색과 4.4의 글자 크기 규칙을 지키는지 읽어서 확인한다.
// 표에 없는 조합으로 학생용 글자를 쓰지 않는지는 화면 테스트(A2)가 본다.

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** CSS를 { 선택자: { 변수이름: 값 } } 로 읽는다. tokens.css는 중첩이 없어 이 정도로 충분하다. */
function parseTokens(css: string): Record<string, Record<string, string>> {
  const blocks: Record<string, Record<string, string>> = {};
  for (const [, selector, body] of stripComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const vars: Record<string, string> = {};
    for (const [, name, value] of body.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) vars[name] = value.trim();
    blocks[selector.trim()] = vars;
  }
  return blocks;
}

const tokensCss = read('../../src/styles/tokens.css');
const blocks = parseTokens(tokensCss);
const NORMAL = blocks[':root'];
const HIGH_OVERRIDES = blocks[':root[data-contrast="high"]'];
const HIGH = { ...NORMAL, ...HIGH_OVERRIDES };
const MOTION_REDUCE = blocks[':root[data-motion="reduce"]'];

/** 설계서 4.5의 색 표 그대로 (이 값이 바뀌면 설계서도 함께 바뀌어야 한다) */
const DOC_NORMAL: Record<string, string> = {
  stage: '#eef2ee', card: '#fffefa', ink: '#18343d', 'ink-2': '#4c626b', accent: '#0f6b74', 'accent-soft': '#e2f0ec',
  primary: '#1f6b65', stop: '#a4472e', header: '#163e42', soft: '#f1f5f2', 'now-bg': '#f1f8f5', 'memo-bg': '#fff6dc',
  'key-white': '#fffdf6', 'key-lesson': '#fff6dc', 'key-now': '#f3c45e', 'key-black': '#1d2b30',
  outline: '#6b857c', line: '#cfdad3', focus: '#b4561a', 'focus-on-dark': '#f3c45e',
  'header-ink': '#ffffff', 'header-ink-2': '#cfe3dc',
};
const DOC_HIGH: Record<string, string> = {
  stage: '#f4f6f4', card: '#ffffff', ink: '#0b1f25', 'ink-2': '#2b3f46', accent: '#0a4f56', primary: '#0a4f56',
  stop: '#8a3a24', header: '#0b1f25', outline: '#4c626b', focus: '#b4561a',
};

describe('색 토큰', () => {
  test('보통 색이 설계서 4.5의 표와 같다', () => {
    for (const [name, hex] of Object.entries(DOC_NORMAL)) expect(NORMAL[name], `--${name}`).toBe(hex);
  });

  test('높은 대비 색이 설계서 4.5의 표와 같다', () => {
    for (const [name, hex] of Object.entries(DOC_HIGH)) expect(HIGH[name], `--${name}`).toBe(hex);
  });

  test('높은 대비는 보통에 있는 이름만 바꾼다(이름을 잘못 써서 아무것도 안 바뀌는 일을 막는다)', () => {
    for (const name of Object.keys(HIGH_OVERRIDES)) expect(NORMAL, `--${name}`).toHaveProperty(name);
  });

  test('모션 줄이기는 움직임 시간만 0으로 바꾼다', () => {
    expect(Object.keys(MOTION_REDUCE).sort()).toEqual(['t-finger', 't-key-press', 't-release', 't-screen', 't-shift-step']);
    for (const value of Object.values(MOTION_REDUCE)) expect(value).toBe('0ms');
  });
});

type Kind = 'student' | 'teacher' | 'border';
/** [이름, 글자(또는 선) 색, 바탕 색, 종류, 설계서가 적은 대비]. 색은 토큰 이름이거나 흰색('white') */
type Pair = [name: string, fg: string, bg: string, kind: Kind, doc: number];

const MIN: Record<Kind, number> = { student: MIN_CONTRAST.student, teacher: MIN_CONTRAST.teacher, border: 3 };

/** 4.5의 "대비 (계산)" 칸. 학생용 글자는 7 이상, 교사용 글자는 4.5 이상, 조작 테두리·포커스 고리는 3 이상. */
const PAIRS_NORMAL: Pair[] = [
  ['ink / card', 'ink', 'card', 'student', 13.03],
  ['ink / stage', 'ink', 'stage', 'student', 11.63],
  ['ink / now-bg', 'ink', 'now-bg', 'student', 12.2],
  ['ink / accent-soft', 'ink', 'accent-soft', 'student', 11.21],
  ['ink / soft', 'ink', 'soft', 'student', 11.95],
  ['ink / memo-bg', 'ink', 'memo-bg', 'student', 12.19],
  ['ink / key-white', 'ink', 'key-white', 'student', 12.92],
  ['ink / key-lesson', 'ink', 'key-lesson', 'student', 12.19],
  ['ink / key-now', 'ink', 'key-now', 'student', 8.06],
  ['흰 글자 / key-black', 'white', 'key-black', 'student', 14.58],
  ['key-now / key-black', 'key-now', 'key-black', 'student', 8.93],
  ['ink-2 / card', 'ink-2', 'card', 'teacher', 6.37],
  ['ink-2 / stage', 'ink-2', 'stage', 'teacher', 5.68],
  ['ink-2 / soft', 'ink-2', 'soft', 'teacher', 5.84],
  ['ink-2 / now-bg', 'ink-2', 'now-bg', 'teacher', 5.96],
  ['ink-2 / memo-bg', 'ink-2', 'memo-bg', 'teacher', 5.96],
  ['accent / card', 'accent', 'card', 'teacher', 6.16],
  ['accent / accent-soft', 'accent', 'accent-soft', 'teacher', 5.31],
  ['흰 글자 / accent', 'white', 'accent', 'teacher', 6.22],
  ['흰 글자 / primary', 'white', 'primary', 'teacher', 6.27],
  ['흰 글자 / stop', 'white', 'stop', 'teacher', 5.97],
  ['stop / card', 'stop', 'card', 'teacher', 5.91],
  ['header-ink / header', 'header-ink', 'header', 'teacher', 11.65],
  ['header-ink-2 / header', 'header-ink-2', 'header', 'teacher', 8.7],
  ['outline / card', 'outline', 'card', 'border', 3.95],
  ['outline / stage', 'outline', 'stage', 'border', 3.52],
  ['outline / soft', 'outline', 'soft', 'border', 3.62],
  ['focus / card', 'focus', 'card', 'border', 4.85],
  ['focus / stage', 'focus', 'stage', 'border', 4.33],
  ['focus-on-dark / header', 'focus-on-dark', 'header', 'border', 7.14],
];

const PAIRS_HIGH: Pair[] = [
  ['ink / card', 'ink', 'card', 'student', 16.98],
  ['ink / stage', 'ink', 'stage', 'student', 15.63],
  ['ink / key-now', 'ink', 'key-now', 'student', 10.4],
  ['ink / accent-soft', 'ink', 'accent-soft', 'student', 14.4],
  ['ink-2 / card', 'ink-2', 'card', 'teacher', 11.04],
  ['ink-2 / stage', 'ink-2', 'stage', 'teacher', 10.16],
  ['accent / card', 'accent', 'card', 'teacher', 9.27],
  ['accent / accent-soft', 'accent', 'accent-soft', 'teacher', 7.86],
  ['흰 글자 / accent', 'white', 'accent', 'teacher', 9.27],
  ['흰 글자 / stop', 'white', 'stop', 'teacher', 7.75],
  ['흰 글자 / header', 'header-ink', 'header', 'teacher', 16.98],
  ['header-ink-2 / header', 'header-ink-2', 'header', 'teacher', 12.92],
  ['outline / card', 'outline', 'card', 'border', 6.43],
  ['outline / stage', 'outline', 'stage', 'border', 5.92],
  ['focus / card', 'focus', 'card', 'border', 4.9],
];

function ratioOf(tokens: Record<string, string>, fg: string, bg: string): number {
  const hex = (name: string) => (name === 'white' ? '#ffffff' : tokens[name]);
  return contrastRatio(hexToRgb(hex(fg)), hexToRgb(hex(bg)));
}

describe.each([
  ['보통', NORMAL, PAIRS_NORMAL],
  ['높은 대비', HIGH, PAIRS_HIGH],
] as const)('대비 — %s', (_label, tokens, pairs) => {
  test.each(pairs)('%s', (_name, fg, bg, kind, doc) => {
    const ratio = ratioOf(tokens, fg, bg);
    expect(ratio, `기준 ${MIN[kind]} 이상`).toBeGreaterThanOrEqual(MIN[kind]);
    expect(Math.round(ratio * 100) / 100, '설계서에 적힌 값').toBe(doc);
  });
});

test('장식 구분선(line)은 조작 테두리 기준에 못 미친다 — 그래서 장식에만 쓴다', () => {
  expect(ratioOf(NORMAL, 'line', 'card')).toBeLessThan(MIN.border);
});

describe('글자 크기 토큰 (4.4)', () => {
  const px = (name: string) => {
    const value = NORMAL[name];
    expect(value, `--${name}`).toMatch(/^\d+(\.\d+)?px$/);
    return parseFloat(value);
  };
  const STUDENT = ['hero', 'hero-narrow', 'count-in', 'count-in-narrow', 'note-info', 'instruction', 'instruction-narrow', 'key-label', 'finger', 'staff-name', 'staff-name-now', 'board', 'shift-step', 'question', 'choice', 'choice-narrow', 'chip'];
  const TEACHER = ['title', 'title-narrow', 'unit', 'activity', 'activity-narrow', 'state-line', 'button', 'caption', 'memo', 'dialog', 'dialog-title'];

  test('최소 글자 크기는 학생용 30, 교사용 18', () => {
    expect(px('min-student')).toBe(30);
    expect(px('min-teacher')).toBe(18);
  });

  test.each(STUDENT)('학생용 fs-%s 은 30 이상', (name) => {
    expect(px(`fs-${name}`)).toBeGreaterThanOrEqual(px('min-student'));
  });

  test.each(TEACHER)('교사용 fs-%s 은 18 이상', (name) => {
    expect(px(`fs-${name}`)).toBeGreaterThanOrEqual(px('min-teacher'));
  });

  test('글자 크기 토큰은 모두 학생용이나 교사용으로 나뉘어 있다(새 토큰은 어느 쪽인지 정해야 한다)', () => {
    const all = Object.keys(NORMAL).filter((n) => n.startsWith('fs-')).map((n) => n.slice(3)).sort();
    expect(all).toEqual([...STUDENT, ...TEACHER].sort());
  });
});

describe('app.css — 값은 tokens.css 에만 있다', () => {
  const appCss = stripComments(read('../../src/styles/app.css'));
  const colorNames = Object.entries(NORMAL).filter(([, v]) => /^#[0-9a-f]{6}$/i.test(v)).map(([n]) => n);

  test('색 값(#rrggbb)을 직접 쓰지 않는다', () => {
    expect(appCss.match(/#[0-9a-f]{3,8}\b/gi) ?? []).toEqual([]);
  });

  test.each(colorNames)('@theme 에 --color-%s 가 변수를 가리킨다', (name) => {
    expect(appCss).toContain(`--color-${name}: var(--${name});`);
  });

  test('글꼴: 상대 경로로 부르고, 굵기 400~800, 글꼴이 오기 전에는 기기 글꼴을 보이지 않는다', () => {
    expect(appCss).toContain('font-family: "Noto Sans KR App";');
    expect(appCss).toContain('url("./fonts/noto-sans-kr-app.woff2")');
    expect(appCss).toContain('font-weight: 400 800;');
    expect(appCss).toContain('font-display: block;');
  });
});
