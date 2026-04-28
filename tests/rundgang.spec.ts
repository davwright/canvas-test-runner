import { test, expect, Page, FrameLocator } from '@playwright/test';

const APP_URL = process.env.APP_URL ||
  'https://apps.powerapps.com/play/e/6576eeeb-c980-ee1f-881a-569682b11a48/an/evo_rundgang_e62e3?tenantId=085c0b65-6a84-4006-851e-5faa7ec5367e&source=playwright';

const TULLNERBACH_PRESSBAUM = 'Tullnerbach-Pressbaum';

/**
 * Locator that resolves a Canvas App control by its data-control-name attribute.
 * Canvas Apps render inside an iframe named `fullscreen-app-host`.
 */
function ctrl(app: FrameLocator, name: string) {
  return app.locator(`[data-control-name="${name}"]`);
}

async function appFrame(page: Page): Promise<FrameLocator> {
  const frame = page.frameLocator('iframe[name="fullscreen-app-host"]');
  // Wait for the menu to render — proves app is hydrated, not still loading.
  await frame.locator('[data-control-name="btnSiteAdmin"]').waitFor({ state: 'visible', timeout: 30_000 });
  return frame;
}

test.describe('Rundgang admin', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  test('SiteAdmin screen loads', async ({ page }) => {
    const app = await appFrame(page);
    await ctrl(app, 'btnSiteAdmin').click();
    await expect(ctrl(app, 'hdrSiteAdmin')).toContainText('Standorte verwalten');
  });

  test('Search filters the combobox', async ({ page }) => {
    const app = await appFrame(page);
    await ctrl(app, 'btnSiteAdmin').click();

    // Focus the combobox input — opens the dropdown — and type
    const input = ctrl(app, 'cmbSiteSearch').locator('input');
    await input.click();
    await input.fill(TULLNERBACH_PRESSBAUM);

    // Options render as listbox items in a portal — assert ours appears
    const option = app.getByRole('option', { name: TULLNERBACH_PRESSBAUM });
    await expect(option).toBeVisible();
  });

  test('Selecting Tullnerbach-Pressbaum downloads its checkpoints', async ({ page }) => {
    const app = await appFrame(page);
    await ctrl(app, 'btnSiteAdmin').click();

    const input = ctrl(app, 'cmbSiteSearch').locator('input');
    await input.click();
    await input.fill(TULLNERBACH_PRESSBAUM);

    // Pick the option — fires cmbSiteSearch.OnChange → cmpSync_sa.DownloadCheckpointsForSite
    await app.getByRole('option', { name: TULLNERBACH_PRESSBAUM }).click();

    // Header label should reflect that 1 site is now in the cache
    await expect(ctrl(app, 'lblDownloaded')).toHaveText(/Heruntergeladene Standorte \(1\)/);
  });
});
