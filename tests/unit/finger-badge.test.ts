import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BADGE_GAP, FingerBadge } from '../../src/draw/hand/FingerBadge';
import { RightHandRigV2 } from '../../src/draw/hand/RightHandRig';
import { keyLayout } from '../../src/draw/keyboard/keyGeometry';

// 손끝 번호표의 그림 (설계서 5.5, N3-2): 원·숫자·이음줄의 자리, 가리기, 누름 표시, 손 그림 배율과의 관계.
// 브라우저 없이 그린 글(정적 마크업)에서 읽는다. 화면에서의 실제 크기와 겹침은 tests/e2e/hand.spec.ts 가 잰다.

type BadgeProps = Parameters<typeof FingerBadge>[0];
const badge = (props: Partial<BadgeProps> = {}): string =>
  renderToStaticMarkup(createElement(FingerBadge, { finger: 3, x: 231, y: 312, font: 32, hideNumber: false, active: false, ...props }));

/** 태그 하나에서 속성 값을 읽는다 */
const attr = (tag: string, name: string): string | undefined => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
const tagOf = (markup: string, name: string): string => new RegExp(`<${name}\\b[^>]*>`).exec(markup)?.[0] ?? '';

describe('FingerBadge: 흰 원 + 손끝 이음줄 + 가운데 맞춘 숫자', () => {
  it('손끝 자리로 옮겨 놓고, 번호별 시험 번호표를 단다', () => {
    const markup = badge();
    const group = tagOf(markup, 'g');
    expect(attr(group, 'transform')).toBe('translate(231 312)');
    expect(attr(group, 'data-testid')).toBe('finger-badge-3');
    expect(attr(group, 'class')).toBe('finger-badge');
  });

  it('원: 가운데가 손끝에서 위로 (간격 + 반지름), 반지름 = 글자 × 0.82 — 글자 32이면 26.24', () => {
    const circle = tagOf(badge(), 'circle');
    expect(attr(circle, 'class')).toBe('finger-badge-disc');
    expect(Number(attr(circle, 'cx'))).toBe(0);
    expect(Number(attr(circle, 'r'))).toBeCloseTo(26.24, 10);
    expect(Number(attr(circle, 'cy'))).toBeCloseTo(-(BADGE_GAP + 26.24), 10);
    // 글자가 크면(그림이 줄었을 때) 원도 같은 비율로 커지고, 아래 가장자리는 늘 손끝에서 같은 간격이다
    const big = tagOf(badge({ font: 40 }), 'circle');
    expect(Number(attr(big, 'r'))).toBeCloseTo(32.8, 10);
    expect(Number(attr(big, 'cy')) + Number(attr(big, 'r'))).toBeCloseTo(-BADGE_GAP, 10);
  });

  it('이음줄: 원 안쪽 2에서 시작해 원 아래로 8 나와 손끝을 가리킨다', () => {
    const stem = tagOf(badge(), 'path');
    expect(attr(stem, 'class')).toBe('finger-badge-stem');
    expect(attr(stem, 'd')).toBe(`M 0 ${-(BADGE_GAP + 2)} V ${-(BADGE_GAP - 8)}`);
  });

  it('숫자: 원 가운데에 맞추고(가운데 정렬 · 세로 0.35em), 학생용 글자이며, 크기는 넘겨 받은 글자 크기', () => {
    const markup = badge();
    const text = tagOf(markup, 'text');
    const circle = tagOf(markup, 'circle');
    expect(attr(text, 'class')).toBe('finger-badge-digit');
    expect(attr(text, 'data-audience')).toBe('student');
    expect(attr(text, 'text-anchor')).toBe('middle');
    expect(attr(text, 'dy')).toBe('.35em');
    expect(Number(attr(text, 'x'))).toBe(Number(attr(circle, 'cx')));
    expect(Number(attr(text, 'y'))).toBe(Number(attr(circle, 'cy')));
    expect(attr(text, 'style')).toBe('font-size:32px');
    expect(markup).toContain('>3</text>');
    expect(badge({ font: 40 })).toContain('font-size:40px');
  });

  it('손 번호 가리기: 숫자만 비우고 원과 이음줄은 그대로 남긴다', () => {
    const markup = badge({ hideNumber: true });
    expect(markup).not.toContain('<text');
    expect(markup).toContain('finger-badge-disc');
    expect(markup).toContain('finger-badge-stem');
    expect(markup).not.toMatch(/>\s*3\s*</);
  });

  it('지금 누르는 손가락만 is-active 와 data-active 가 붙는다', () => {
    const on = tagOf(badge({ active: true }), 'g');
    expect(attr(on, 'class')).toBe('finger-badge is-active');
    expect(attr(on, 'data-active')).toBe('true');
    const off = tagOf(badge({ active: false }), 'g');
    expect(attr(off, 'class')).toBe('finger-badge');
    expect(off).not.toContain('data-active');
  });
});

describe('손 그림(RightHandRigV2) 안의 번호표 한 벌', () => {
  const centers = new Map(keyLayout(60, 72).whites.map((key) => [key.midi, key.center]));
  const rig = (props: Partial<Parameters<typeof RightHandRigV2>[0]> = {}): string =>
    renderToStaticMarkup(createElement(RightHandRigV2, {
      position: 'c-position', pressed: null, keyCenters: centers, whiteWidth: 154, badgeFont: 32, hideNumbers: false, reducedMotion: false, prefix: 't', ...props,
    }));
  const badgesOf = (markup: string): string[] => markup.match(/<g class="finger-badge[^"]*"[^>]*>.*?<\/g>/g) ?? [];

  it('번호표는 다섯 개(1~5)뿐이고, 옛 손 안의 번호는 없다 (B11)', () => {
    const markup = rig();
    const badges = badgesOf(markup);
    expect(badges).toHaveLength(5);
    badges.forEach((html, i) => expect(attr(tagOf(html, 'g'), 'data-testid')).toBe(`finger-badge-${i + 1}`));
    expect(markup).not.toContain('rh2-finger-number');
    expect(markup).not.toContain('key-finger');
  });

  it('손 번호 가리기: 번호표 원 다섯 개는 남고 숫자는 하나도 없다', () => {
    const markup = rig({ hideNumbers: true });
    expect(badgesOf(markup)).toHaveLength(5);
    expect(markup.match(/finger-badge-disc/g)).toHaveLength(5);
    expect(markup).not.toContain('finger-badge-digit');
  });

  it('번호표의 화면 크기는 손 그림의 배율에 상관없다: 손 그림 단위의 글자 = 건반 그림 단위 글자 ÷ 손 배율', () => {
    for (const whiteWidth of [154, 77, 308]) {
      const scale = whiteWidth / 154;
      const html = badgesOf(rig({ whiteWidth, badgeFont: 32 }))[0];
      const fontInRig = Number(/font-size:([\d.]+)px/.exec(html)?.[1]);
      const radiusInRig = Number(attr(tagOf(html, 'circle'), 'r'));
      expect(fontInRig * scale, `흰건반 폭 ${whiteWidth}`).toBeCloseTo(32, 8);
      expect(radiusInRig * scale, `흰건반 폭 ${whiteWidth}`).toBeCloseTo(32 * 0.82, 8);
    }
  });

  it('누른 건반의 손가락 번호표만 굵게 한다. 손 번호 없는 음은 아무 번호표도 굵게 하지 않는다 (18.6-2)', () => {
    const active = (pressed: number | null, position: 'c-position' | 'f-position' = 'c-position') =>
      badgesOf(rig({ pressed, position })).filter((html) => attr(tagOf(html, 'g'), 'data-active') === 'true')
        .map((html) => attr(tagOf(html, 'g'), 'data-testid'));
    expect(active(null)).toEqual([]);
    expect(active(60)).toEqual(['finger-badge-1']);
    expect(active(64)).toEqual(['finger-badge-3']);
    expect(active(67)).toEqual(['finger-badge-5']);
    expect(active(72, 'f-position')).toEqual(['finger-badge-5']);
    // 도 자리의 라(69)·시(71), 파 자리의 도(60)·미(64)는 손 번호가 없다
    expect(active(69)).toEqual([]);
    expect(active(71)).toEqual([]);
    expect(active(60, 'f-position')).toEqual([]);
    expect(active(64, 'f-position')).toEqual([]);
  });
});
