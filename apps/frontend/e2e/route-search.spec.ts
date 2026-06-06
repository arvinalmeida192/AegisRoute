import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

import { test, expect } from '@playwright/test';

const __dirname = dirname(fileURLToPath(import.meta.url));
const routeFixture = JSON.parse(
  readFileSync(join(__dirname, 'fixtures/route-response.json'), 'utf8'),
);

const FRS_HIGH_HEX = '#f97316';

test.describe('Route search workflow', () => {
  test('renders search panel and map canvas', async ({ page }) => {
    await page.goto('/app');
    await expect(page.getByText('AegisRoute')).toBeVisible();
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 15_000 });
  });

  test('mode selector exposes SDD routing modes', async ({ page }) => {
    await page.goto('/app');
    await expect(page.getByText(/fastest|balanced|flood-safe|shaded/i).first()).toBeVisible();
  });

  test('route search renders FRS-colored segments', async ({ page }) => {
    await page.route('**/api/v1/routes', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          headers: { 'X-Route-Count': '1' },
          body: JSON.stringify(routeFixture),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/app');

    await page.getByLabel('Origin').fill('19.076, 72.8777');
    await page.getByLabel('Origin').blur();
    await page.getByLabel('Destination').fill('19.0896, 72.8656');
    await page.getByLabel('Destination').blur();

    await page.getByRole('button', { name: 'Search for routes' }).click();

    const polyline = page.locator('.leaflet-interactive').first();
    await expect(polyline).toBeVisible({ timeout: 10_000 });

    const stroke = await polyline.evaluate((el) => {
      const svg = el as SVGPathElement;
      return svg.getAttribute('stroke') ?? window.getComputedStyle(svg).stroke;
    });

    expect(stroke?.toLowerCase()).toContain(FRS_HIGH_HEX);
  });
});
