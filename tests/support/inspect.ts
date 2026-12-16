// 화면 점검 도구 (설계서 11.3)
// textSizes · overlaps · iconOnlyButtons · contrastSamples는 시험 프로젝트에서 검증한 방식이고,
// clipped · controlCount와 아래 "가려짐·영역 안"은 N0-3에서 새로 더했다.
// 도구마다 tests/e2e/support-selftest.spec.ts가 일부러 만든 나쁜 화면으로 "실제로 잡는지"를 확인한다.
import type { Page } from '@playwright/test';
import { judgeContrast, type ContrastSample } from './contrast';

export type Audience = 'student' | 'teacher';
export type Box = { x: number; y: number; width: number; height: number };
export type TextSample = { text: string; px: number; audience: Audience };
export type StageInfo = { width: number; scale: number; layout: 'wide' | 'narrow'; rect: Box };

/** 글자 크기 기준 (무대 기준 px, 설계서 4.4) */
export const MIN_TEXT = { student: 30, teacher: 18 } as const;

/** 무대(`[data-stage]`)의 폭·배율·배치와 화면 속 위치. 값은 data-width·data-scale·data-layout에서 읽는다. */
export function stageInfo(page: Page): Promise<StageInfo> {
  return page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('[data-stage]');
    if (!stage) throw new Error('[data-stage]가 없습니다');
    const r = stage.getBoundingClientRect();
    return {
      width: Number(stage.dataset.width),
      scale: Number(stage.dataset.scale),
      layout: stage.dataset.layout as 'wide' | 'narrow',
      rect: { x: r.x, y: r.y, width: r.width, height: r.height },
    };
  });
}

/** 화면에 보이는 글자마다 실제 픽셀 크기를 잰다. HTML은 계산된 글자 크기 × 무대 배율, SVG는 화면 변환 행렬을 곱한다. */
export function textSizes(page: Page): Promise<TextSample[]> {
  return page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('[data-stage]');
    if (!stage) throw new Error('[data-stage]가 없습니다');
    const scale = Number(stage.dataset.scale);
    const out: { text: string; px: number; audience: 'student' | 'teacher' }[] = [];
    const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim();
      const el = node.parentElement;
      if (!text || !el) continue;
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      // 1px로 접어 둔 글자(화면 읽기 프로그램 전용)는 눈에 보이는 글자가 아니다.
      if (box.width <= 1 || box.height <= 1 || style.visibility === 'hidden' || style.display === 'none') continue;
      // 그림(SVG) 글자는 그 글자가 속한 좌표계가 화면에서 몇 배인지(중첩된 transform 포함)를 곱한다.
      let factor = scale;
      if (el instanceof SVGGraphicsElement) {
        const m = el.getScreenCTM();
        if (m) factor = Math.hypot(m.a, m.b);
      }
      const audience = (el.closest('[data-audience]')?.getAttribute('data-audience') ?? 'teacher') as 'student' | 'teacher';
      out.push({ text, px: parseFloat(style.fontSize) * factor, audience });
    }
    return out;
  });
}

export type TextViolation = { text: string; audience: Audience; stagePx: number; min: number };

/** 글자 크기 점검: 무대 기준으로 환산해 학생용 30, 교사용 18에 못 미치는 글자를 모은다. */
export async function measureText(page: Page): Promise<{ samples: number; violations: TextViolation[] }> {
  const { scale } = await stageInfo(page);
  const samples = await textSizes(page);
  const violations = samples
    .map((s) => ({ text: s.text, audience: s.audience, stagePx: Math.round((s.px / scale) * 10) / 10, min: MIN_TEXT[s.audience] }))
    .filter((s) => s.stagePx < s.min - 0.05);
  return { samples: samples.length, violations };
}

/** 영역(`data-region`)마다 무대 기준 좌표와 크기. 숨은 영역은 빠진다. */
export function regionBoxes(page: Page): Promise<Record<string, Box>> {
  return page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('[data-stage]');
    if (!stage) throw new Error('[data-stage]가 없습니다');
    const s = stage.getBoundingClientRect();
    const scale = Number(stage.dataset.scale);
    const out: Record<string, { x: number; y: number; width: number; height: number }> = {};
    for (const el of document.querySelectorAll('[data-region]')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      out[el.getAttribute('data-region') ?? ''] = {
        x: (r.x - s.x) / scale, y: (r.y - s.y) / scale, width: r.width / scale, height: r.height / scale,
      };
    }
    return out;
  });
}

export type Overlap = { a: string; b: string; width: number; height: number };

/** `data-region`끼리 겹치는 곳 (화면 px). 1px 이하의 맞닿음은 겹침이 아니다. */
export function overlaps(page: Page): Promise<Overlap[]> {
  return page.evaluate(() => {
    const items = [...document.querySelectorAll('[data-region]')]
      .map((el) => ({ name: el.getAttribute('data-region') ?? '', r: el.getBoundingClientRect(), style: getComputedStyle(el) }))
      .filter((i) => i.r.width > 0 && i.r.height > 0 && i.style.visibility !== 'hidden' && i.style.display !== 'none');
    const out: { a: string; b: string; width: number; height: number }[] = [];
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i].r;
        const b = items[j].r;
        const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (width > 1 && height > 1) out.push({ a: items[i].name, b: items[j].name, width: Math.round(width), height: Math.round(height) });
      }
    }
    return out;
  });
}

/** 보이는 글자가 없는 버튼. 아이콘만 있거나 aria-label뿐인 버튼도 걸린다(설계서 4.6: 모든 버튼에 글자). */
export function iconOnlyButtons(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const isVisible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
    };
    const hasVisibleText = (root: Element) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement;
        if (!n.textContent?.trim() || !el || el.closest('title, desc, [aria-hidden="true"]')) continue;
        if (isVisible(el)) return true;
      }
      return false;
    };
    const out: string[] = [];
    for (const el of document.querySelectorAll('button, [role="button"], [role="switch"], [role="tab"]')) {
      if (el.closest('[data-key]') || !isVisible(el)) continue;
      if (!hasVisibleText(el)) out.push(el.getAttribute('data-testid') ?? el.getAttribute('aria-label') ?? el.outerHTML.slice(0, 80));
    }
    return out;
  });
}

/**
 * HTML 글자마다 글자색과 실제 바탕색을 읽는다. 바탕은 위로 올라가며 반투명한 층을 겹쳐 얻고,
 * 배경 이미지·그라데이션을 만나면 재지 않는다(bg: null). 그림(SVG) 안 글자는 재지 않는다(11.3).
 */
export function contrastSamples(page: Page): Promise<ContrastSample[]> {
  return page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('[data-stage]');
    if (!stage) throw new Error('[data-stage]가 없습니다');
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    type Rgba = [number, number, number, number];
    const alphaOf = (t: string) => (t.endsWith('%') ? parseFloat(t) / 100 : Number(t));
    const parse = (value: string): Rgba => {
      let m = /^rgba?\(([^)]+)\)$/.exec(value);
      if (m) {
        const p = m[1].split(/[,\s/]+/).filter(Boolean);
        return [Number(p[0]), Number(p[1]), Number(p[2]), p.length > 3 ? alphaOf(p[3]) : 1];
      }
      m = /^color\(srgb\s+([^)]+)\)$/.exec(value); // color-mix() 같은 계산 결과
      if (m) {
        const p = m[1].split(/[\s/]+/).filter(Boolean);
        return [Number(p[0]) * 255, Number(p[1]) * 255, Number(p[2]) * 255, p.length > 3 ? alphaOf(p[3]) : 1];
      }
      if (!ctx) throw new Error(`색을 읽지 못했습니다: ${value}`);
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000';
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2], d[3] / 255];
    };
    const background = (el: Element): [number, number, number] | null => {
      const layers: Rgba[] = [];
      for (let n: Element | null = el; n; n = n.parentElement) {
        const s = getComputedStyle(n);
        if (s.backgroundImage !== 'none') return null;
        const c = parse(s.backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] >= 1) break;
      }
      let base: [number, number, number] = [255, 255, 255];
      for (const [r, g, b, a] of layers.reverse()) base = [r * a + base[0] * (1 - a), g * a + base[1] * (1 - a), b * a + base[2] * (1 - a)];
      return base;
    };
    const out: { text: string; audience: 'student' | 'teacher'; fg: Rgba; bg: [number, number, number] | null }[] = [];
    const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim();
      const el = node.parentElement;
      if (!text || !el || el instanceof SVGElement) continue;
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (box.width <= 1 || box.height <= 1 || style.visibility === 'hidden' || style.display === 'none') continue;
      let opacity = 1;
      for (let n: Element | null = el; n; n = n.parentElement) opacity *= Number(getComputedStyle(n).opacity);
      const [r, g, b, a] = parse(style.color);
      const audience = (el.closest('[data-audience]')?.getAttribute('data-audience') ?? 'teacher') as 'student' | 'teacher';
      out.push({ text, audience, fg: [r, g, b, a * opacity], bg: background(el) });
    }
    return out;
  });
}

/** 글자 대비 점검: 4.5:1(학생용 7:1)에 못 미치는 글자와, 바탕을 재지 못한 글자 수 */
export async function measureContrast(page: Page) {
  // 대화상자가 나타나는 중(투명도 전환)에는 바탕과 글자가 섞여 대비가 낮게 잡힌다: 끝나는 전환은 끝난 뒤에 잰다
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  return judgeContrast(await contrastSamples(page));
}

export type Clipped = { name: string; reason: string };

/**
 * `data-must-show` 요소가 ① 자기 안에서 잘리거나(scrollHeight > clientHeight) ② 가장 가까운 `data-region` 밖으로 나가거나
 * ③ 내용을 잘라 내는(overflow: hidden·clip) 조상 밖에 놓이면 모아 준다. 일부러 숨긴(display: none) 요소는 보지 않는다.
 */
export function clipped(page: Page): Promise<Clipped[]> {
  return page.evaluate(() => {
    const out: { name: string; reason: string }[] = [];
    const tol = 1;
    const outside = (a: DOMRect, b: DOMRect) => a.left < b.left - tol || a.right > b.right + tol || a.top < b.top - tol || a.bottom > b.bottom + tol;
    for (const el of document.querySelectorAll<HTMLElement | SVGElement>('[data-must-show]')) {
      const name = el.getAttribute('data-testid') ?? el.getAttribute('data-must-show') ?? el.tagName.toLowerCase();
      if (getComputedStyle(el).display === 'none') continue;
      const box = el.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) continue;
      if (el instanceof HTMLElement && (el.scrollHeight > el.clientHeight + tol || el.scrollWidth > el.clientWidth + tol)) {
        out.push({ name, reason: '내용이 요소 안에서 잘림' });
      }
      const region = el.closest('[data-region]');
      if (region && outside(box, region.getBoundingClientRect())) {
        out.push({ name, reason: `영역(${region.getAttribute('data-region')}) 밖으로 나감` });
      }
      for (let p = el.parentElement; p && !p.hasAttribute('data-stage'); p = p.parentElement) {
        const s = getComputedStyle(p);
        if ((s.overflowX === 'hidden' || s.overflowX === 'clip' || s.overflowY === 'hidden' || s.overflowY === 'clip') && outside(box, p.getBoundingClientRect())) {
          out.push({ name, reason: '내용을 잘라 내는 상자 밖에 놓임' });
          break;
        }
      }
    }
    return out;
  });
}

/** 무대 안에서 눈에 보이는 `button`·`[role=switch]`·`[role=tab]` 중 `data-key`(건반)가 없는 것의 수 (설계서 5.7: 24 이하) */
export function controlCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    const stage = document.querySelector('[data-stage]');
    if (!stage) throw new Error('[data-stage]가 없습니다');
    return [...stage.querySelectorAll('button, [role="switch"], [role="tab"]')].filter((el) => {
      if (el.closest('[data-key]')) return false;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none';
    }).length;
  });
}

/**
 * 눈에 보이는 조작(건반 제외) 중 가운데 점이 다른 요소에 덮인 것. `exclude`에 맞는 상자 안의 조작은 보지 않는다
 * (스크롤하는 메모 패널처럼 일부가 화면 밖에 있을 수 있는 곳).
 */
export function obscuredControls(page: Page, exclude = ''): Promise<string[]> {
  return page.evaluate((excludeSelector) => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('button, [role="switch"], [role="tab"]')) {
      if (el.closest('[data-key]') || (excludeSelector && el.closest(excludeSelector))) continue;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width <= 1 || r.height <= 1 || s.visibility === 'hidden' || s.display === 'none') continue;
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
      const hit = document.elementFromPoint(x, y);
      if (!hit || !(el === hit || el.contains(hit))) out.push(el.getAttribute('data-testid') ?? el.textContent?.trim().slice(0, 20) ?? el.tagName);
    }
    return out;
  }, exclude);
}

/** 두 상자(화면 px)가 1px보다 많이 겹치는가 */
export const intersects = (a: Box, b: Box, tol = 1) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > tol && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > tol;

/** 요소들의 화면 상자. 보이지 않는 요소는 빠진다. */
export function boxesOf(page: Page, selector: string): Promise<Box[]> {
  return page.evaluate((sel) => {
    return [...document.querySelectorAll(sel)]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height }));
  }, selector);
}

/** 요소(testid)가 들어 있는 가장 가까운 `data-region`의 이름. 영역 안에 없으면 null */
export function regionOf(page: Page, testid: string): Promise<string | null> {
  return page.evaluate((id) => document.querySelector(`[data-testid="${id}"]`)?.closest('[data-region]')?.getAttribute('data-region') ?? null, testid);
}

/** 요소(testid)의 상자가 자기 영역 상자 안에 완전히 들어 있고, 영역도 내용이 넘치지 않는가 */
export function fitsInRegion(page: Page, testid: string): Promise<{ ok: boolean; why: string }> {
  return page.evaluate((id) => {
    const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    if (!el) return { ok: false, why: `${id}가 없습니다` };
    const region = el.closest<HTMLElement>('[data-region]');
    if (!region) return { ok: false, why: `${id}가 어느 영역(data-region) 안에도 없습니다` };
    const a = el.getBoundingClientRect();
    const b = region.getBoundingClientRect();
    const tol = 1;
    if (a.width === 0 || a.height === 0) return { ok: false, why: `${id}가 보이지 않습니다` };
    if (a.left < b.left - tol || a.right > b.right + tol || a.top < b.top - tol || a.bottom > b.bottom + tol) {
      return { ok: false, why: `${id}가 영역(${region.getAttribute('data-region')}) 밖으로 나갑니다` };
    }
    if (region.scrollHeight > region.clientHeight + tol) return { ok: false, why: `영역(${region.getAttribute('data-region')})의 내용이 넘칩니다` };
    return { ok: true, why: '' };
  }, testid);
}
