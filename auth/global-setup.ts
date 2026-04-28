import { chromium, FullConfig } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const AUTH_DIR = path.join(__dirname, '..', '.auth');
const AUTH_FILE = path.join(AUTH_DIR, 'osis-dev.json');

const APP_URL = process.env.APP_URL ||
  'https://apps.powerapps.com/play/e/6576eeeb-c980-ee1f-881a-569682b11a48/an/evo_rundgang_e62e3?tenantId=085c0b65-6a84-4006-851e-5faa7ec5367e&source=playwright';

async function globalSetup(_config: FullConfig) {
  if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR, { recursive: true });

  if (fs.existsSync(AUTH_FILE)) {
    const stat = fs.statSync(AUTH_FILE);
    const ageHours = (Date.now() - stat.mtimeMs) / 1000 / 3600;
    if (ageHours < 8) {
      console.log(`[auth] reusing cached storage state (age ${ageHours.toFixed(1)}h)`);
      return;
    }
    console.log(`[auth] cached state is ${ageHours.toFixed(1)}h old — refreshing`);
  } else {
    console.log('[auth] no cached state — interactive login required');
  }

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  console.log('[auth] opening Power Apps — sign in, then wait for the app to load');
  await page.goto(APP_URL);

  // Wait for the canvas-app iframe to appear — that's our "logged in and app launched" signal.
  await page.waitForSelector('iframe[name="fullscreen-app-host"]', { timeout: 5 * 60_000 });
  console.log('[auth] app loaded — saving storage state');

  await context.storageState({ path: AUTH_FILE });
  await browser.close();
}

export default globalSetup;
