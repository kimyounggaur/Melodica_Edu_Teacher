import { expect, type Page } from '@playwright/test';
import type { Box } from './inspect';

// 그림 시험들이 함께 쓰는 도구 (N3-1 건반, N3-2 손, N3-3 악보).
// 길이는 건반 그림 단위(viewBox '20 102 1320 520')로 잰다: 화면 좌표를 그림 좌표로 바꾸는 행렬이 그림의 실제 배율까지 담고 있다.

/** 글꼴과 건반이 내려가는 전환이 끝난 뒤에 돌려준다 */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
}

export type DrawingBox = Box & { midi: number; text: string };

/** 건반 그림 안 요소들의 상자를 건반 그림 단위로 (눌려 내려간 만큼도 그대로 들어 있다) */
export const drawingBoxes = (page: Page, selector: string): Promise<DrawingBox[]> =>
  page.evaluate((css) => {
    const svg = document.querySelector<SVGSVGElement>('[data-testid="keyboard"]');
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) throw new Error('건반 그림이 없습니다');
    const inverse = ctm.inverse();
    return [...svg.querySelectorAll<SVGGraphicsElement>(css)].map((el) => {
      const r = el.getBoundingClientRect();
      const a = new DOMPoint(r.left, r.top).matrixTransform(inverse);
      const b = new DOMPoint(r.right, r.bottom).matrixTransform(inverse);
      return {
        midi: Number(el.closest<SVGElement>('[data-midi]')?.dataset.midi ?? el.dataset.midi ?? -1),
        text: el.textContent ?? '',
        x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y,
      };
    });
  }, selector);

export const near = (actual: number, expected: number, tolerance: number, what: string): void =>
  expect(Math.abs(actual - expected), `${what}: ${actual} (기대 ${expected} ± ${tolerance})`).toBeLessThanOrEqual(tolerance);

/** 건반 그림 위의 한 점(건반 그림 단위)을 화면 좌표로 */
export const screenPoint = (page: Page, x: number, y: number): Promise<{ x: number; y: number }> =>
  page.evaluate(([px, py]) => {
    const ctm = document.querySelector<SVGSVGElement>('[data-testid="keyboard"]')?.getScreenCTM();
    if (!ctm) throw new Error('건반 그림이 없습니다');
    const p = new DOMPoint(px, py).matrixTransform(ctm);
    return { x: p.x, y: p.y };
  }, [x, y]);

export type StaffBox = Box & { text: string; testid: string | null };

/**
 * 악보 그림(`[data-testid="staff"]`) 안 요소들의 상자를 악보 그림 단위로.
 * 악보는 배율 없이 무대 단위 그대로 그리므로 길이는 곧 무대 px(오선 한 칸 20 · 좁은 배치 16)이다.
 * 화면 좌표를 그림 좌표로 바꾸는 행렬이 무대 배율까지 담고 있다.
 */
export const staffBoxes = (page: Page, selector: string): Promise<StaffBox[]> =>
  page.evaluate((css) => {
    const svg = document.querySelector<SVGSVGElement>('[data-testid="staff"]');
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) throw new Error('악보 그림이 없습니다');
    const inverse = ctm.inverse();
    return [...svg.querySelectorAll<SVGGraphicsElement>(css)].map((el) => {
      const r = el.getBoundingClientRect();
      const a = new DOMPoint(r.left, r.top).matrixTransform(inverse);
      const b = new DOMPoint(r.right, r.bottom).matrixTransform(inverse);
      return { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y, text: el.textContent ?? '', testid: el.getAttribute('data-testid') };
    });
  }, selector);

/** 악보 그림 전체의 크기(악보 그림 단위) */
export const staffSize = (page: Page): Promise<{ width: number; height: number }> =>
  page.evaluate(() => {
    const svg = document.querySelector<SVGSVGElement>('[data-testid="staff"]');
    if (!svg) throw new Error('악보 그림이 없습니다');
    return { width: svg.width.baseVal.value, height: svg.height.baseVal.value };
  });
