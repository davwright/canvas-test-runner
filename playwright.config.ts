import { defineConfig, devices } from '@playwright/test';
import { storageStatePath } from './src/auth-paths';

const APP_URL = process.env.APP_URL;
if (!APP_URL) {
  // Don't throw at config-load time — let global-setup throw with a clearer message.
  // Tests that don't need APP_URL (none today) would still fail to run; that's acceptable.
}

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['junit', { outputFile: 'test-results/junit.xml' }]] : [['list'], ['html', { open: 'never' }]],
  globalSetup: require.resolve('./auth/global-setup.ts'),
  use: {
    baseURL: 'https://apps.powerapps.com',
    storageState: APP_URL ? storageStatePath(APP_URL) : undefined,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    headless: process.env.HEADED !== '1',
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
