import { expect, test } from '@playwright/test';

test.describe('StrataPulse End-to-End Browser Verification', () => {
  test('Public status homepage renders live services and navigates to login', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Real-time service observability/i })).toBeVisible();
    await expect(page.getByText('Edge API Gateway')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Billing Ledger Worker', exact: true })).toBeVisible();

    await page.getByRole('link', { name: /Launch Live Demo/i }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test('Admin signs in, runs synthetic probe on dashboard, creates service, and opens incident', async ({ page }) => {
    await page.goto('/login');

    // Click quick-fill Admin button
    await page.getByRole('button', { name: /Admin \(Elena\)/i }).click();
    await page.getByRole('button', { name: /^Sign in$/i }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('heading', { name: /SRE Command Center/i })).toBeVisible();
    await expect(page.getByText('Operational Services')).toBeVisible();

    // Run a synthetic health probe from the dashboard
    const firstProbeBtn = page.getByRole('button', { name: /Run Probe/i }).first();
    await firstProbeBtn.click();
    await expect(page.getByText(/Probe completed:/i)).toBeVisible();

    const nav = page.getByRole('navigation', { name: 'Main navigation' });

    // Navigate to Service Catalog & filter
    await nav.getByRole('link', { name: /^Services$/i }).click();
    await expect(page).toHaveURL(/\/services/);
    await expect(page.getByRole('heading', { name: /Service Catalog/i })).toBeVisible();

    const uniqueSvcName = `E2E Edge Router ${Date.now()}`;
    await page.getByRole('button', { name: /Register Service/i }).click();
    await page.getByPlaceholder('Checkout Orchestrator').fill(uniqueSvcName);
    await page.getByPlaceholder(/Handles payment intents/i).fill('End-to-end Playwright test service');
    await page.getByRole('button', { name: /Create Service/i }).click();

    await expect(page.getByText(uniqueSvcName)).toBeVisible();

    // Navigate to Incidents & inspect seeded incident detail
    await nav.getByRole('link', { name: /^Incidents$/i }).click();
    await expect(page).toHaveURL(/\/incidents/);
    await expect(page.getByText('INC-1001')).toBeVisible();
    await page.getByText('INC-1001').click();
    await expect(page.getByRole('heading', { name: /Elevated p95 latency/i })).toBeVisible();

    // Navigate to Team & Audit Log
    await nav.getByRole('link', { name: /Team & Audit/i }).click();
    await expect(page).toHaveURL(/\/team/);
    await expect(page.getByText('admin@stratapulse.io')).toBeVisible();
    await expect(page.getByText('SERVICE_CREATE').first()).toBeVisible();
  });

  test('Mobile viewport layout renders responsive navigation drawer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const menuBtn = page.getByRole('button', { name: /Toggle navigation menu/i });
    await expect(menuBtn).toBeVisible();
    await menuBtn.click();
    await expect(page.getByRole('link', { name: /Sign in/i })).toBeVisible();
  });
});
