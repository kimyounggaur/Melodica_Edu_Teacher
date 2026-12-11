import { describe, expect, test } from 'vitest';
import { glyphAdvance, glyphBox, glyphScale, GLYPH_UNIT, SYMBOL_KIND, type GlyphName } from '../../src/draw/Glyph';
import { GLYPHS } from '../../src/draw/glyphs';

// 설계서 부록 F: 음악 기호 윤곽 11개. src/draw/glyphs.ts 는 그대로 붙여 넣은 것이므로,
// 붙여 넣다가 값이 상하지 않았는지를 부록 F의 표(코드·폭·상자)와 윤곽 자체(경로의 실제 경계)로 확인한다.

/** 부록 F의 표 그대로: [이름, 코드, 폭, x0, y0, x1, y1] */
const TABLE: Array<[GlyphName, string, number, number, number, number, number]> = [
  ['gClef', 'U+E050', 671, 0, -1098, 671, 658],
  ['noteheadWhole', 'U+E0A2', 422, 0, -125, 422, 125],
  ['noteheadHalf', 'U+E0A3', 295, 0, -125, 295, 125],
  ['noteheadBlack', 'U+E0A4', 295, 0, -125, 295, 125],
  ['restWhole', 'U+E4E3', 283, 0, -9, 282, 135],
  ['restHalf', 'U+E4E4', 283, 0, -142, 282, 2],
  ['restQuarter', 'U+E4E5', 270, 1, -373, 270, 375],
  ['timeSig3', 'U+E083', 421, 20, -249, 401, 251],
  ['timeSig4', 'U+E084', 470, 20, -251, 450, 250],
  ['accidentalSharp', 'U+E262', 249, 0, -350, 249, 348],
  ['augmentationDot', 'U+E1E7', 100, 0, -50, 100, 50],
];

type Cmd = [string, ...number[]];

/** 절대 좌표 경로(M L H V C Z)를 [명령, ...좌표] 목록으로 푼다. H·V는 L로 바꾼다. */
function parsePath(d: string): Cmd[] {
  const tokens = d.match(/[A-Za-z]|-?\d+(?:\.\d+)?/g) ?? [];
  const out: Cmd[] = [];
  let i = 0;
  let cmd = '';
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++];
    switch (cmd) {
      case 'M': x = num(); y = num(); sx = x; sy = y; out.push(['M', x, y]); cmd = 'L'; break;
      case 'L': x = num(); y = num(); out.push(['L', x, y]); break;
      case 'H': x = num(); out.push(['L', x, y]); break;
      case 'V': y = num(); out.push(['L', x, y]); break;
      case 'C': { const a = [num(), num(), num(), num(), num(), num()]; x = a[4]; y = a[5]; out.push(['C', ...a]); break; }
      case 'Z': case 'z': x = sx; y = sy; out.push(['Z']); break;
      default: throw new Error(`이 시험이 모르는 경로 명령: ${cmd}`);
    }
  }
  return out;
}

/** 3차 베지어 한 축의 극값 후보: 끝점과, 도함수의 0이 되는 곳의 값 */
function cubicExtremes(p0: number, p1: number, p2: number, p3: number): number[] {
  const values = [p0, p3];
  const u = p1 - p0;
  const v = p2 - p1;
  const w = p3 - p2;
  const a = u - 2 * v + w;
  const b = 2 * (v - u);
  const c = u;
  const roots: number[] = [];
  if (Math.abs(a) < 1e-9) {
    if (Math.abs(b) > 1e-9) roots.push(-c / b);
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) roots.push((-b + Math.sqrt(disc)) / (2 * a), (-b - Math.sqrt(disc)) / (2 * a));
  }
  for (const t of roots) {
    if (t <= 0 || t >= 1) continue;
    const m = 1 - t;
    values.push(m * m * m * p0 + 3 * m * m * t * p1 + 3 * m * t * t * p2 + t * t * t * p3);
  }
  return values;
}

/** 경로가 실제로 차지하는 경계 상자 (곡선의 가장 튀어나온 곳까지) */
function pathBounds(d: string): [number, number, number, number] {
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [c, ...p] of parsePath(d)) {
    if (c === 'M' || c === 'L') {
      [x, y] = p;
      xs.push(x);
      ys.push(y);
      if (c === 'M') { sx = x; sy = y; }
    } else if (c === 'C') {
      xs.push(...cubicExtremes(x, p[0], p[2], p[4]));
      ys.push(...cubicExtremes(y, p[1], p[3], p[5]));
      [x, y] = [p[4], p[5]];
    } else {
      [x, y] = [sx, sy];
    }
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

describe('글리프 데이터 (부록 F)', () => {
  test('기호는 11개이고 이름이 표와 같다', () => {
    expect(Object.keys(GLYPHS).sort()).toEqual(TABLE.map((t) => t[0]).sort());
    expect(TABLE).toHaveLength(11);
  });

  test.each(TABLE)('%s: 코드 %s · 폭 %i · 상자 (%i, %i, %i, %i)가 표와 같다', (name, codepoint, advance, x0, y0, x1, y1) => {
    const g = GLYPHS[name];
    expect(g.codepoint).toBe(codepoint);
    expect(g.advance).toBe(advance);
    expect(g.box).toEqual([x0, y0, x1, y1]);
  });

  test.each(TABLE)('%s: 윤곽이 실제로 차지하는 경계가 상자와 같다(±1)', (name, _cp, _adv, x0, y0, x1, y1) => {
    const [bx0, by0, bx1, by1] = pathBounds(GLYPHS[name].d);
    expect(bx0).toBeCloseTo(x0, 0);
    expect(by0).toBeCloseTo(y0, 0);
    expect(bx1).toBeCloseTo(x1, 0);
    expect(by1).toBeCloseTo(y1, 0);
    // 반올림한 정수 상자와 실제 경계의 차이는 1 미만이다
    for (const [actual, expected] of [[bx0, x0], [by0, y0], [bx1, x1], [by1, y1]]) expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);
  });

  test.each(TABLE)('%s: 경로는 절대 좌표의 M·C·L·H·V·Z만 쓰고 M으로 시작해 Z로 닫힌다', (name) => {
    const d = GLYPHS[name].d;
    expect(d).toMatch(/^M/);
    expect(d).toMatch(/Z$/);
    expect(d).not.toMatch(/[AQSTa-z]/); // 상대 좌표(소문자)나 이 시험이 모르는 명령(A·Q·S·T)이 없다
  });

  test('온쉼표는 오선 줄에 매달리고 2분쉼표는 줄 위에 얹힌다 (부록 F의 고침)', () => {
    // 온쉼표: 기준선(줄)에서 아래로 −9 ~ 135, 2분쉼표: 위로 −142 ~ 2. U+E4F3/E4F4(덧줄용 변형)를 쓰면 이 둘이 뒤바뀐다.
    expect(GLYPHS.restWhole.box[1]).toBeLessThan(0);
    expect(GLYPHS.restWhole.box[3]).toBeGreaterThan(100);
    expect(GLYPHS.restHalf.box[3]).toBeLessThanOrEqual(2);
    expect(GLYPHS.restHalf.box[1]).toBeLessThan(-100);
  });
});

describe('Glyph의 배율과 상자', () => {
  test('한 칸 ÷ 250이 배율이다: 한 칸 20 → 0.08, 16 → 0.064, 250 → 1', () => {
    expect(GLYPH_UNIT).toBe(250);
    expect(glyphScale(20)).toBeCloseTo(0.08, 10);
    expect(glyphScale(16)).toBeCloseTo(0.064, 10);
    expect(glyphScale(250)).toBe(1);
  });

  test('glyphBox: 같은 배율과 이동을 적용한 상자를 돌려준다', () => {
    const b = glyphBox('gClef', { x: 100, y: 200, space: 20 });
    expect(b.x).toBeCloseTo(100 + 0 * 0.08, 10);
    expect(b.width).toBeCloseTo(671 * 0.08, 10);
    expect(b.y).toBeCloseTo(200 - 1098 * 0.08, 10);
    expect(b.height).toBeCloseTo((658 + 1098) * 0.08, 10);
    // 높은음자리표는 G 줄 위로 4.39칸, 아래로 2.63칸 (부록 F의 설명)
    expect((200 - b.y) / 20).toBeCloseTo(4.392, 2);
    expect((b.y + b.height - 200) / 20).toBeCloseTo(2.632, 2);
  });

  test('glyphBox: 박자표 3의 상자는 폭 advance가 아니라 box(20..401)를 따른다', () => {
    const b = glyphBox('timeSig3', { x: 0, y: 0, space: 250 });
    expect(b.x).toBe(20);
    expect(b.width).toBe(381);
    expect(glyphAdvance('timeSig3', 250)).toBe(421);
  });

  test('음표 머리의 상자는 위아래 한 칸 폭(±0.5칸)이다', () => {
    const b = glyphBox('noteheadBlack', { x: 0, y: 0, space: 20 });
    expect(b.height).toBeCloseTo(20, 10);
    expect(b.y).toBeCloseTo(-10, 10);
  });

  test('모든 기호에 종류가 있고, 화면 테스트가 찾는 이름(clef · time-signature)이 맞다', () => {
    expect(Object.keys(SYMBOL_KIND).sort()).toEqual(Object.keys(GLYPHS).sort());
    expect(SYMBOL_KIND.gClef).toBe('clef');
    expect(SYMBOL_KIND.timeSig3).toBe('time-signature');
    expect(SYMBOL_KIND.timeSig4).toBe('time-signature');
  });
});
