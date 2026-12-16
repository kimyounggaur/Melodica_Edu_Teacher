import { defineConfig } from '@playwright/test';

// 설계서 11.2: 화면 크기 네 가지 (16:9 TV·전자칠판, 학교 노트북, 16:10 프로젝터, 4:3 프로젝터)
const SIZES = [
  ['1920x1080', 1920, 1080],
  ['1366x768', 1366, 768],
  ['1280x800', 1280, 800],
  ['1024x768', 1024, 768],
] as const;

// 자동 검사는 Playwright가 받은 Chromium을 쓴다. 그 브라우저를 받을 수 없는 컴퓨터에서만
// E2E_CHROME_PATH=/usr/bin/google-chrome 처럼 이미 있는 크롬을 지정한다(경로를 코드에 박아 두지 않는다).
const chromePath = process.env.E2E_CHROME_PATH;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  // 기준 사진(설계서 N3-2): tests/e2e/__screenshots__/<이름>.png. 화면 크기마다 따로 두지 않고 1920×1080 한 벌만 둔다.
  // 허용 차이는 전체 화소의 0.2%.
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002 } },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4180',
    trace: 'retain-on-failure',
    // 서비스 워커는 막고 돈다(다른 시험이 미리 받기·캐시에 흔들리지 않게). 오프라인·새 버전 시험만 test.use({ serviceWorkers: 'allow' })로 켠다.
    serviceWorkers: 'block',
    ...(chromePath ? { launchOptions: { executablePath: chromePath } } : {}),
  },
  projects: SIZES.map(([name, width, height]) => ({
    name,
    use: { viewport: { width, height } },
  })),
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4180',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
