import { chromium, FullConfig } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const AUTH_DIR = path.join(__dirname, '..', '.auth');

/**
 * Storage state path is keyed off the env URL host, so multiple environments
 * coexist on the same machine without clobbering each other.
 */
function authFilePath(appUrl: string): string {
  const host = new URL(appUrl).host || 'default';
  return path.join(AUTH_DIR, `${host.replace(/[^a-z0-9.-]/gi, '_')}.json`);
}

async function probeAuth(appUrl: string, authFile: string): Promise<boolean> {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ storageState: authFile });
    const page = await context.newPage();
    await page.goto(appUrl, { waitUntil: 'domcontentloaded' });

    // If the canvas iframe materializes within 30s, the session is alive.
    // If we get redirected to login.microsoftonline.com / login.live.com / etc., it's dead.
    try {
      await page.waitForSelector('iframe[name="fullscreen-app-host"]', { timeout: 30_000 });
      return true;
    } catch {
      const url = page.url();
      console.log(`[auth] probe landed at ${url} — session expired or invalid`);
      return false;
    }
  } finally {
    await browser.close();
  }
}

async function interactiveLogin(appUrl: string, authFile: string): Promise<void> {
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  console.log('[auth] opening Power Apps — sign in, then wait for the app to load');
  await page.goto(appUrl);

  await page.waitForSelector('iframe[name="fullscreen-app-host"]', { timeout: 5 * 60_000 });
  console.log('[auth] app loaded — saving storage state');

  if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR, { recursive: true });
  await context.storageState({ path: authFile });
  await browser.close();
}

async function globalSetup(_config: FullConfig) {
  const appUrl = process.env.APP_URL;
  if (!appUrl) {
    throw new Error('APP_URL env var not set — point it at your canvas app play URL.');
  }
  const authFile = authFilePath(appUrl);

  if (fs.existsSync(authFile)) {
    console.log(`[auth] probing cached state at ${authFile}`);
    const ok = await probeAuth(appUrl, authFile);
    if (ok) {
      console.log('[auth] cached state is valid — reusing');
      return;
    }
    console.log('[auth] cached state failed probe — refreshing');
    fs.unlinkSync(authFile);
  } else {
    console.log('[auth] no cached state — interactive login required');
  }

  await interactiveLogin(appUrl, authFile);
}

export default globalSetup;
