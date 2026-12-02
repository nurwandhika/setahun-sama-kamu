import { defineConfig } from '@playwright/test';

const liveUrl = process.env.GIFT_E2E_URL;
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: '.private/qa/playwright',
  use: {
    baseURL: liveUrl || 'http://127.0.0.1:4173/setahun-sama-kamu/',
    screenshot: 'off',
    video: 'off',
    trace: 'off',
    reducedMotion: 'reduce',
  },
  projects: [
    { name: 'phone-390', use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'phone-360', use: { browserName: 'chromium', viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true } },
    { name: 'phone-320', use: { browserName: 'chromium', viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true } },
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1440, height: 1000 } } },
  ],
  webServer: liveUrl ? undefined : {
    command: 'npm run preview -- --port 4173',
    url: 'http://127.0.0.1:4173/setahun-sama-kamu/',
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
