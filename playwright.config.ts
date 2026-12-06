import { defineConfig, devices } from '@playwright/test';

// E2E：真实浏览器跑 AC2（published 只读截图）与 AC3（未保存离场确认，带录屏）。
// 基址从环境变量取，默认回环地址 + 5274，与 vite 的 dev 端口一致。
const PORT = Number(process.env.E2E_PORT ?? 5274);
const HOST = process.env.E2E_HOST ?? '127.0.0.1';
const BASE_URL = 'http://' + HOST + ':' + PORT;

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    viewport: { width: 1280, height: 800 },
    video: 'on',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run dev',
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
