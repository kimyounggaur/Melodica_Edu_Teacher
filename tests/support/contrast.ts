// 글자 대비 계산 (WCAG 2.1) — 브라우저 없이 돌아서 단위 테스트가 설계서 4.5의 표와 맞는지 본다.
export type Rgb = [number, number, number];
export type Rgba = [number, number, number, number];

/** 설계서 4.5: 모든 글자 4.5:1 이상, 학생용 글자는 7:1 이상 */
export const MIN_CONTRAST = { teacher: 4.5, student: 7 } as const;

export function hexToRgb(hex: string): Rgb {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`#rrggbb 모양이 아닙니다: ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** WCAG 상대 휘도 */
export function luminance([r, g, b]: Rgb): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** 반투명한 색(top)을 아래 색(base) 위에 얹은 결과 */
export function blend([r, g, b, a]: Rgba, base: Rgb): Rgb {
  return [r * a + base[0] * (1 - a), g * a + base[1] * (1 - a), b * a + base[2] * (1 - a)];
}

export type ContrastSample = {
  text: string;
  audience: 'student' | 'teacher';
  /** 글자색(불투명도 포함) */
  fg: Rgba;
  /** 글자 뒤의 실제 바탕색. 배경 이미지·그라데이션이라 재지 못하면 null */
  bg: Rgb | null;
};

export type ContrastViolation = { text: string; audience: 'student' | 'teacher'; ratio: number; min: number };

/** 기준에 못 미치는 글자와 재지 못한 글자 수를 돌려준다 */
export function judgeContrast(samples: ContrastSample[]): { violations: ContrastViolation[]; measured: number; unmeasured: number } {
  const violations: ContrastViolation[] = [];
  let measured = 0;
  let unmeasured = 0;
  for (const s of samples) {
    if (!s.bg) {
      unmeasured++;
      continue;
    }
    measured++;
    const ratio = contrastRatio(blend(s.fg, s.bg), s.bg);
    const min = MIN_CONTRAST[s.audience];
    if (ratio < min) violations.push({ text: s.text, audience: s.audience, ratio: Math.round(ratio * 100) / 100, min });
  }
  return { violations, measured, unmeasured };
}
