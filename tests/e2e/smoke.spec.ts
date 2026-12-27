import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import type { OfficeSnapshot } from '../../src/data/types.ts';

test('renders calm RTL 3D office with zero demo data when snapshot is empty', async ({ page }) => {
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
  await page.waitForTimeout(800);

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);

  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1, name: 'مكتب الوكلاء' })).toBeVisible();
  await expect(page.getByText('تجريبي')).toHaveCount(0);
  await expect(page.getByText('مفيش مهام. افتح Issue جديد')).toBeVisible();

  const debugStats = await page.evaluate(() => window.__OFFICE_DEBUG__);
  expect(debugStats?.roomCount).toBe(6);
  if (debugStats?.webglAvailable) {
    expect(debugStats.drawCalls).toBeLessThan(100);
  }

  const screenshotDir = path.resolve(process.cwd(), 'screenshots');
  await mkdir(screenshotDir, { recursive: true });
  await page.screenshot({
    path: path.join(screenshotDir, 'mobile-phase-4-empty.png'),
    fullPage: false,
  });
});

test('updates 3D office and renders safe textContent when snapshot.json contains real events', async ({
  page,
}) => {
  const mockSnapshot: OfficeSnapshot = {
    schemaVersion: 1,
    generatedAt: '2026-12-27T10:00:00.000Z',
    repository: 'mgnegypt/agentra',
    source: 'github',
    tasks: [
      {
        number: 7,
        title: 'اختبار ربط البيانات الحقيقية',
        state: 'open',
        labels: ['task'],
        url: 'https://github.com/mgnegypt/agentra/issues/7',
        isMeeting: false,
        createdAt: '2026-12-27T09:50:00Z',
        updatedAt: '2026-12-27T09:55:00Z',
        assignedAgent: 'dev-1',
        lastAction: 'progress',
        lastStatus: 'verified',
        lastNote: '<img src=x onerror=alert(1)> تحديث حقيقي من GitHub',
        lastProof: null,
      },
    ],
    events: [
      {
        id: 'comment-42',
        agent: 'dev-1',
        action: 'progress',
        note: '<img src=x onerror=alert(1)> تحديث حقيقي من GitHub',
        proof: null,
        status: 'verified',
        issueNumber: 7,
        url: 'https://github.com/mgnegypt/agentra/issues/7#issuecomment-42',
        author: 'mgnegypt',
        authorAssociation: 'OWNER',
        createdAt: '2026-12-27T09:55:00Z',
      },
    ],
    agents: [
      {
        id: 'dev-1',
        role: 'dev',
        room: 'dev',
        taskNumber: 7,
        taskTitle: 'اختبار ربط البيانات الحقيقية',
        lastAction: 'progress',
        lastNote: '<img src=x onerror=alert(1)> تحديث حقيقي من GitHub',
        lastProof: null,
        lastStatus: 'verified',
        lastEventAt: '2026-12-27T09:55:00Z',
        isHired: false,
        events: [
          {
            id: 'comment-42',
            agent: 'dev-1',
            action: 'progress',
            note: '<img src=x onerror=alert(1)> تحديث حقيقي من GitHub',
            proof: null,
            status: 'verified',
            issueNumber: 7,
            url: 'https://github.com/mgnegypt/agentra/issues/7#issuecomment-42',
            author: 'mgnegypt',
            authorAssociation: 'OWNER',
            createdAt: '2026-12-27T09:55:00Z',
          },
        ],
      },
    ],
    meetings: [],
    stats: {
      openTasks: 1,
      verifiedDone: 0,
      unverifiedDone: 0,
      blockedCount: 0,
      activeMeetings: 0,
      ignoredComments: 0,
    },
  };

  let injectedXssTriggered = false;
  page.on('dialog', async (dialog) => {
    injectedXssTriggered = true;
    await dialog.dismiss();
  });

  // Confirm no browser calls go to api.github.com.
  const githubApiCalls: string[] = [];
  await page.route('https://api.github.com/**', async (route) => {
    githubApiCalls.push(route.request().url());
    await route.abort();
  });

  await page.route('**/snapshot.json', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockSnapshot),
    });
  });

  await page.goto('/');
  await page.waitForTimeout(800);

  expect(githubApiCalls).toEqual([]);
  const debugStats = await page.evaluate(() => window.__OFFICE_DEBUG__);
  expect(debugStats?.agentCount).toBe(1);

  await page.getByRole('button', { name: 'قائمة' }).click();
  const safeNotes = page.getByText('<img src=x onerror=alert(1)> تحديث حقيقي من GitHub');
  await expect(safeNotes).toHaveCount(2);
  await expect(safeNotes.first()).toBeVisible();
  expect(injectedXssTriggered).toBe(false);
});
