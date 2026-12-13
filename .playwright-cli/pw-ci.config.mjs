import { devices } from '@playwright/test';

const storageState = {
  cookies: [],
  origins: [
    {
      origin: 'http://127.0.0.1:3000',
      localStorage: Array.from({ length: 30 }, (_, i) => ({
        name: `korbritto.demo-login-otp.v1:user${i + 1}`,
        value: 'complete',
      })),
    },
  ],
};

const launchOptions = {
  executablePath: '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
};

export default {
  testDir: '../tests/e2e',
  timeout: 30_000,
  expect: { timeout: 6_000 },
  retries: 0,
  workers: 2,
  reporter: 'line',
  use: {
    baseURL: 'http://127.0.0.1:3000',
    storageState,
    launchOptions,
    trace: 'off',
  },
  projects: [
    { name: 'desktop-1280', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, launchOptions } },
    { name: 'mobile-375', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, launchOptions } },
    { name: 'mobile-320', use: { ...devices['Desktop Chrome'], viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true, launchOptions } },
  ],
};
