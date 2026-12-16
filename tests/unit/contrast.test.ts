import { expect, test } from 'vitest';
import { blend, contrastRatio, hexToRgb, judgeContrast, MIN_CONTRAST } from '../support/contrast';

const ratio = (fg: string, bg: string) => Math.round(contrastRatio(hexToRgb(fg), hexToRgb(bg)) * 100) / 100;

// 설계서 4.5의 "대비 (계산)" 칸을 그대로 옮긴 표: 계산식이 설계서와 같은 공식(WCAG 2.1)인지 확인한다.
const NORMAL: Array<[string, string, string, number]> = [
  ['ink / card', '#18343d', '#fffefa', 13.03],
  ['ink / stage', '#18343d', '#eef2ee', 11.63],
  ['ink / now-bg', '#18343d', '#f1f8f5', 12.2],
  ['ink / soft', '#18343d', '#f1f5f2', 11.95],
  ['ink / memo-bg', '#18343d', '#fff6dc', 12.19],
  ['ink / key-white', '#18343d', '#fffdf6', 12.92],
  ['ink / key-now', '#18343d', '#f3c45e', 8.06],
  ['ink-2 / card', '#4c626b', '#fffefa', 6.37],
  ['ink-2 / stage', '#4c626b', '#eef2ee', 5.68],
  ['ink-2 / soft', '#4c626b', '#f1f5f2', 5.84],
  ['ink-2 / now-bg', '#4c626b', '#f1f8f5', 5.96],
  ['accent / card', '#0f6b74', '#fffefa', 6.16],
  ['흰 글자 / accent', '#ffffff', '#0f6b74', 6.22],
  ['흰 글자 / primary', '#ffffff', '#1f6b65', 6.27],
  ['흰 글자 / stop', '#ffffff', '#a4472e', 5.97],
  ['stop / card', '#a4472e', '#fffefa', 5.91],
  ['흰 글자 / header', '#ffffff', '#163e42', 11.65],
  ['header 보조 글자 / header', '#cfe3dc', '#163e42', 8.7],
  ['흰 글자 / key-black', '#ffffff', '#1d2b30', 14.58],
  ['outline / card', '#6b857c', '#fffefa', 3.95],
  ['outline / stage', '#6b857c', '#eef2ee', 3.52],
  ['focus / card', '#b4561a', '#fffefa', 4.85],
  ['focus-on-dark / header', '#f3c45e', '#163e42', 7.14],
  // 설계서 N0-3: 1.x의 C4 표기와 비슷한 색을 2.43:1로 잡아냈다
  ['1.x 낮은 대비', '#9aa9a3', '#fffefa', 2.43],
];

const HIGH: Array<[string, string, string, number]> = [
  ['ink / card', '#0b1f25', '#ffffff', 16.98],
  ['ink / stage', '#0b1f25', '#f4f6f4', 15.63],
  ['ink-2 / card', '#2b3f46', '#ffffff', 11.04],
  ['ink-2 / stage', '#2b3f46', '#f4f6f4', 10.16],
  ['accent / card', '#0a4f56', '#ffffff', 9.27],
  ['흰 글자 / stop', '#ffffff', '#8a3a24', 7.75],
  ['outline / card', '#4c626b', '#ffffff', 6.43],
  ['outline / stage', '#4c626b', '#f4f6f4', 5.92],
];

test.each(NORMAL)('보통 대비: %s', (_name, fg, bg, expected) => {
  expect(ratio(fg, bg)).toBe(expected);
});

test.each(HIGH)('높은 대비: %s', (_name, fg, bg, expected) => {
  expect(ratio(fg, bg)).toBe(expected);
});

test('검정과 흰색은 21:1이고 순서를 바꿔도 같다', () => {
  expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 10);
  expect(contrastRatio([255, 255, 255], [0, 0, 0])).toBeCloseTo(21, 10);
});

test('반투명한 색은 아래 색과 섞인다', () => {
  expect(blend([255, 255, 255, 0.5], [0, 0, 0])).toEqual([127.5, 127.5, 127.5]);
  expect(blend([10, 20, 30, 1], [200, 200, 200])).toEqual([10, 20, 30]);
  expect(blend([10, 20, 30, 0], [200, 100, 50])).toEqual([200, 100, 50]);
});

test('judgeContrast: 학생용은 7:1, 교사용은 4.5:1을 넘어야 하고 바탕을 못 잰 글자는 따로 센다', () => {
  expect(MIN_CONTRAST).toEqual({ teacher: 4.5, student: 7 });
  const card = hexToRgb('#fffefa');
  const sample = (text: string, audience: 'student' | 'teacher', fg: string, bg: ReturnType<typeof hexToRgb> | null) => {
    const [r, g, b] = hexToRgb(fg);
    return { text, audience, fg: [r, g, b, 1] as [number, number, number, number], bg };
  };
  const result = judgeContrast([
    sample('학생 ink', 'student', '#18343d', card), // 13.03 통과
    sample('학생 ink-2', 'student', '#4c626b', card), // 6.37 < 7
    sample('교사 ink-2', 'teacher', '#4c626b', card), // 6.37 ≥ 4.5 통과
    sample('교사 outline', 'teacher', '#6b857c', card), // 3.95 < 4.5
    sample('바탕 이미지', 'student', '#000000', null),
  ]);
  expect(result.violations.map((v) => `${v.text} ${v.ratio}`)).toEqual(['학생 ink-2 6.37', '교사 outline 3.95']);
  expect(result).toMatchObject({ measured: 4, unmeasured: 1 });
});

test('hexToRgb는 #rrggbb만 받는다', () => {
  expect(hexToRgb('#0f6b74')).toEqual([15, 107, 116]);
  expect(() => hexToRgb('#fff')).toThrow();
});
