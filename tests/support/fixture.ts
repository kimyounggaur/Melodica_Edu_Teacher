// 점검 도구를 시험할 때 쓰는 가짜 화면. 앱 서버가 아니라 이 글을 돌려준다(앱이 바뀌어도 시험이 흔들리지 않음).
import type { Page } from '@playwright/test';

export async function serveFixture(page: Page, body: string, head = '') {
  await page.route('**/__fixture__', (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html lang="ko"><head><meta charset="utf-8">${head}</head><body style="margin:0">${body}</body></html>`,
    }),
  );
  await page.goto('/__fixture__');
}

/** 무대 모양의 상자: 배율 0.5, 폭 1920 (화면에서는 960×540) */
export const stageHtml = (inner: string, scale = 0.5) =>
  `<div data-stage data-width="1920" data-layout="wide" data-scale="${scale}"
     style="position:absolute;left:0;top:0;width:1920px;height:1080px;transform-origin:0 0;transform:scale(${scale});background:#eef2ee;color:#18343d;font-family:sans-serif">${inner}</div>`;

/** 영역 상자 */
export const region = (name: string, x: number, y: number, w: number, h: number, inner = '', extra = '') =>
  `<section data-region="${name}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:#fffefa;${extra}">${inner}</section>`;
