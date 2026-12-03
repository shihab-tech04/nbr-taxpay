import {defineConfig} from '@playwright/test';
import existing from './playwright.config';

// Same browser contracts, but exercise the actual immutable production bundle.
export default defineConfig({
  ...existing,
  testMatch:[
    '**/disconnected-recipient-popup.spec.ts',
    '**/disconnected-recipient-correction.spec.ts',
    '**/disconnected-recipient-dashboard-activity.spec.ts',
    '**/taxpayer-login-popup.spec.ts',
  ],
  webServer:{
    command:'npx vite preview --host=127.0.0.1 --port=4173 --strictPort',
    url:'http://127.0.0.1:4173/',
    reuseExistingServer:false,
    timeout:60000,
  },
});
