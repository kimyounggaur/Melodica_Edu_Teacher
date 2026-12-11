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

// 화면이 새로 생기면 여기에 더한다. query는 주소 뒤에 그대로 붙는다.
const SCREENS = [{ name: 'home', query: '' }];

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
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(dir, `${screen.name}.png`) });
      console.log(`shots/${sizeName}/${screen.name}.png`);
    }
    await context.close();
  }
} finally {
  await browser.close();
  server?.kill();
}
