// 화면 사진 만들기 (설계서 N0-1 · 11.5): 화면을 바꾼 PR에 붙이는 용도.
// 사용: npm run build && npm run shots   → shots/<크기>/<화면>.png (저장소에는 넣지 않는다)
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const PORT = 4180;
const BASE = `http://localhost:${PORT}`;
const OUT = join(import.meta.dirname, '..', 'shots');

const SIZES = [
  ['1920x1080', 1920, 1080],
  ['1366x768', 1366, 768],
  ['1280x800', 1280, 800],
  ['1024x768', 1024, 768],
];

// 화면이 새로 생기면 여기에 더한다. query는 주소 뒤에 그대로 붙는다. act가 있으면 사진을 찍기 전에 그 동작을 한다.
const GALLERY_SECTIONS = ['buttons', 'activity', 'choices', 'overlays', 'glyphs', 'keyboard', 'hand', 'staff'];
const galleryQuery = (section, contrast) => `?gallery=1&section=${section}${contrast === 'high' ? '&contrast=high' : ''}`;
const SCREENS = [
  { name: 'home', query: '' },
  // N1-3: 부품 모음 — 구역 5개 × 보통·고대비
  ...GALLERY_SECTIONS.flatMap((section) =>
    ['normal', 'high'].map((contrast) => ({ name: `gallery-${section}-${contrast}`, query: galleryQuery(section, contrast) })),
  ),
  // 대화상자와 펼침 메뉴가 열린 모습
  ...['normal', 'high'].flatMap((contrast) => [
    {
      name: `gallery-dialog-open-${contrast}`,
      query: galleryQuery('overlays', contrast),
      act: async (page) => {
        await page.getByTestId('demo-dialog-open').click();
        await page.getByTestId('gallery-dialog').waitFor();
      },
    },
    {
      name: `gallery-popover-open-${contrast}`,
      query: galleryQuery('overlays', contrast),
      act: async (page) => {
        await page.getByTestId('demo-popover-trigger').click();
        await page.getByTestId('demo-popover').waitFor();
      },
    },
  ]),
];

async function isUp() {
  try {
    return (await fetch(BASE)).ok;
  } catch {
    return false;
  }
}

async function waitUp(limitMs) {
  const until = Date.now() + limitMs;
  while (Date.now() < until) {
    if (await isUp()) return true;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return false;
}

let server = null;
if (!(await isUp())) {
  // npx를 거치면 server.kill()이 껍데기만 끄고 vite는 남는다. 그래서 vite를 직접 실행한다.
  const root = join(import.meta.dirname, '..');
  server = spawn(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort'], {
    cwd: root,
    stdio: 'ignore',
  });
  if (!(await waitUp(30_000))) {
    server.kill();
    console.error('미리보기 서버가 열리지 않았어요. 먼저 npm run build 를 해 주세요.');
    process.exit(1);
  }
}

// playwright.config.ts와 같은 규칙: 받은 Chromium을 못 쓰는 컴퓨터에서만 E2E_CHROME_PATH를 지정한다.
const browser = await chromium.launch({ executablePath: process.env.E2E_CHROME_PATH || undefined });
try {
  for (const [sizeName, width, height] of SIZES) {
    const dir = join(OUT, sizeName);
    mkdirSync(dir, { recursive: true });
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    for (const screen of SCREENS) {
      await page.goto(`${BASE}/${screen.query}`);
      await page.waitForSelector('[data-stage]');
      await page.evaluate(() => document.fonts.ready);
      await screen.act?.(page);
      await page.waitForTimeout(300); // 나타나는 효과(150ms)가 끝난 뒤에 찍는다
      await page.screenshot({ path: join(dir, `${screen.name}.png`) });
      console.log(`shots/${sizeName}/${screen.name}.png`);
    }
    await context.close();
  }
} finally {
  await browser.close();
  server?.kill();
}
