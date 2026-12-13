const storageState = {
  cookies: [],
  origins: [
    {
      origin: 'http://127.0.0.1:4175',
      localStorage: Array.from({ length: 30 }, (_, i) => ({
        name: `korbritto.demo-login-otp.v1:user${i + 1}`,
        value: 'complete',
      })),
    },
  ],
};
export default {
  testDir: '../tests/e2e',
  timeout: 45000,
  expect: { timeout: 10000 },
  retries: 0,
  workers: 2,
  reporter: 'line',
  use: {
    baseURL: 'http://127.0.0.1:4175',
    storageState,
    launchOptions: {
      executablePath: '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
    },
    trace: 'off',
  },
  webServer: {
    command: 'VITE_SUPABASE_DISABLED=false VITE_SUPABASE_URL=https://nbr-taxpay-test.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ZRyWCWCOWBmsg7b9qTseUg_CFlhl3Id npx vite --port 4175 --host 127.0.0.1 --strictPort',
    cwd: '..',
    url: 'http://127.0.0.1:4175',
    reuseExistingServer: false,
    timeout: 30000,
  },
  projects: [
    { name: 'desktop-1280', use: { viewport: { width: 1280, height: 900 } } },
  ],
};
