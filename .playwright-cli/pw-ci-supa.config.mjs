import { devices } from '@playwright/test';

process.env.VITE_SUPABASE_URL ??= 'https://nbr-taxpay-test.invalid';
const supaUrl = process.env.VITE_SUPABASE_URL;

const storageState = {
  cookies: [],
  origins: [
    {
      origin: 'http://127.0.0.1:4173',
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
  timeout: 45_000,
  expect: { timeout: 10_000 },
  retries: 0,
  workers: 4,
  reporter: 'line',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    storageState,
    launchOptions,
    trace: 'off',
  },
  webServer: {
    command: `VITE_SUPABASE_DISABLED=false VITE_SUPABASE_URL=${supaUrl} VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ZRyWCWCOWBmsg7b9qTseUg_CFlhl3Id npx vite --port 4173 --host 127.0.0.1 --strictPort`,
    cwd: '..',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 30_000,
  },
  projects: [
    { name: 'desktop-1280', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, launchOptions } },
    { name: 'mobile-375', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, launchOptions } },
    { name: 'mobile-320', use: { ...devices['Desktop Chrome'], viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true, launchOptions } },
  ],
};
