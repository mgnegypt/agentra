import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';

test('renders RTL 3D office with all rooms, demo badge, and accessible list toggle', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text());
    }
  });
  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });

  await page.goto('/');

  const html = page.locator('html');
  await expect(html).toHaveAttribute('lang', 'ar');
  await expect(html).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1, name: 'مكتب الوكلاء' })).toBeVisible();
  await expect(page.getByText('تجريبي')).toBeVisible();

  // Wait briefly for WebGL/Three.js frames to settle on mobile viewport.
  await page.waitForTimeout(800);

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);

  const debugStats = await page.evaluate(() => window.__OFFICE_DEBUG__);
  expect(debugStats?.roomCount).toBe(6);
  expect(debugStats?.agentCount).toBeGreaterThan(0);
  if (debugStats?.webglAvailable) {
    expect(debugStats.drawCalls).toBeLessThan(100);
  }

  const screenshotDir = path.resolve(process.cwd(), 'screenshots');
  await mkdir(screenshotDir, { recursive: true });
  await page.screenshot({
    path: path.join(screenshotDir, 'mobile-phase-3-3d.png'),
    fullPage: false,
  });

  // Verify 2D list view toggle & bottom sheet dialog work smoothly.
  await page.getByRole('button', { name: 'قائمة' }).click();
  await expect(page.getByRole('heading', { name: 'الفريق' })).toBeVisible();
  await page.getByRole('button', { name: /dev-1/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'dev-1' })).toBeVisible();
  await page.screenshot({
    path: path.join(screenshotDir, 'mobile-phase-3-sheet.png'),
    fullPage: false,
  });
  await page.getByRole('button', { name: 'إغلاق' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  const hasHorizontalOverflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > window.innerWidth;
  });
  expect(hasHorizontalOverflow).toBe(false);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
