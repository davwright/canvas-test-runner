import { test, FrameLocator, Page } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';
import { loadSuite } from '../src/suite-loader';
import { runSteps } from '../src/translator';

const APP_URL = process.env.APP_URL ||
  'https://apps.powerapps.com/play/e/6576eeeb-c980-ee1f-881a-569682b11a48/an/evo_rundgang_e62e3?tenantId=085c0b65-6a84-4006-851e-5faa7ec5367e&source=playwright';

const SUITE_PATH = process.env.SUITE_PATH ||
  path.resolve(__dirname, '..', 'suites', 'Suite-RundgangAdmin.fx.yaml');

async function appFrame(page: Page): Promise<FrameLocator> {
  const frame = page.frameLocator('iframe[name="fullscreen-app-host"]');
  // Wait for ANY data-control-name to render — proves the canvas app is hydrated.
  // We can't know the start screen up front, so just wait for the first hydrated control.
  await frame.locator('[data-control-name]').first().waitFor({ state: 'visible', timeout: 30_000 });
  return frame;
}

if (!fs.existsSync(SUITE_PATH)) {
  test.describe('suite-runner', () => {
    test(`suite file missing: ${SUITE_PATH}`, () => {
      throw new Error(`No suite file at ${SUITE_PATH} — set SUITE_PATH or place a Suite-X.fx.yaml in the suites/ folder.`);
    });
  });
} else {
  const suite = loadSuite(SUITE_PATH);

  // Test Studio runs cases sequentially in one session — case N picks up
  // wherever case N-1 left off. We mirror that by sharing one page across
  // all cases and emitting test.step() per case for clean reporting.
  test.describe.configure({ mode: 'serial' });

  test.describe(suite.name, () => {
    test(`${suite.name} (all cases)`, async ({ page }) => {
      await page.goto(APP_URL);
      const app = await appFrame(page);

      for (const c of suite.cases) {
        await test.step(c.name, async () => {
          await runSteps(app, c.steps);
        });
      }
    });
  });
}
