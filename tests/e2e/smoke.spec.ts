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
      {
        number: 6,
        title: 'تجهيز هوية MGN Studio',
        state: 'closed',
        labels: ['task'],
        url: 'https://github.com/mgnegypt/agentra/issues/6',
        isMeeting: false,
        createdAt: '2026-12-27T08:00:00Z',
        updatedAt: '2026-12-27T09:00:00Z',
        assignedAgent: 'designer-1',
        lastAction: 'done',
        lastStatus: 'verified',
        lastNote: 'تم اعتماد الهوية البصرية بنجاح',
        lastProof: 'https://github.com/mgnegypt/agentra/pull/6',
      },
      {
        number: 5,
        title: 'اجتماع تنسيق إطلاق الموبايل',
        state: 'closed',
        labels: ['meeting'],
        url: 'https://github.com/mgnegypt/agentra/issues/5',
        isMeeting: true,
        createdAt: '2026-12-27T07:00:00Z',
        updatedAt: '2026-12-27T07:30:00Z',
        assignedAgent: 'manager-1',
        lastAction: 'done',
        lastStatus: 'verified',
        lastNote: 'اعتماد شريط الوصول السريع للموبايل والروابط المباشرة (#9)',
        lastProof: 'https://github.com/mgnegypt/agentra/issues/5#issuecomment-30',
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
        isHired: true,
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
    meetings: [
      {
        issueNumber: 5,
        title: 'اجتماع تنسيق إطلاق الموبايل',
        state: 'closed',
        url: 'https://github.com/mgnegypt/agentra/issues/5',
        updatedAt: '2026-12-27T07:30:00Z',
        entries: [
          {
            id: 'comment-29',
            agent: 'designer-1',
            action: 'say',
            note: 'الأزرار العلوية تسهّل اللمس بأصبع واحد على Android.',
            proof: null,
            status: 'verified',
            issueNumber: 5,
            url: 'https://github.com/mgnegypt/agentra/issues/5#issuecomment-29',
            author: 'mgnegypt',
            authorAssociation: 'OWNER',
            createdAt: '2026-12-27T07:15:00Z',
          },
        ],
      },
    ],
    stats: {
      openTasks: 1,
      verifiedDone: 2,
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

  // Verify quick agent bar above 3D scene and open bottom sheet on mobile.
  const agentsBar = page.locator('#scene-agents-bar');
  await expect(agentsBar).toBeVisible();
  const devChip = agentsBar.getByRole('button', { name: /dev-1/ });
  await expect(devChip).toBeVisible();
  await expect(devChip).toHaveAttribute('aria-pressed', 'false');

  await devChip.click();
  await expect(devChip).toHaveAttribute('aria-pressed', 'true');

  const agentSheet = page.locator('dialog.agent-sheet');
  await expect(agentSheet).toBeVisible();
  await expect(agentSheet.getByText('مطوّر · مُعيّن ✓')).toBeVisible();

  const sheetTaskLink = agentSheet.getByRole('link', { name: /مهمة #7/ });
  await expect(sheetTaskLink).toBeVisible();
  await expect(sheetTaskLink).toHaveAttribute('href', 'https://github.com/mgnegypt/agentra/issues/7');
  await expect(sheetTaskLink).toHaveAttribute('target', '_blank');
  await expect(sheetTaskLink).toHaveAttribute('rel', 'noopener noreferrer');

  const commentLink = agentSheet.getByRole('link', { name: 'فتح التعليق ↗' });
  await expect(commentLink).toBeVisible();
  await expect(commentLink).toHaveAttribute(
    'href',
    'https://github.com/mgnegypt/agentra/issues/7#issuecomment-42',
  );
  await expect(commentLink).toHaveAttribute('rel', 'noopener noreferrer');

  const screenshotDir = path.resolve(process.cwd(), 'screenshots');
  await mkdir(screenshotDir, { recursive: true });
  await page.screenshot({
    path: path.join(screenshotDir, 'mobile-issue-9-sheet.png'),
    fullPage: false,
  });

  await agentSheet.getByRole('button', { name: 'إغلاق' }).click();
  await expect(agentSheet).toBeHidden();
  await expect(devChip).toHaveAttribute('aria-pressed', 'false');

  // Switch to list view and verify XSS safety, task cards, proof links, and meeting summary.
  await page.getByRole('button', { name: 'قائمة' }).click();
  await expect(agentsBar).toBeHidden();

  const safeNotes = page
    .locator('#list-stage')
    .getByText('<img src=x onerror=alert(1)> تحديث حقيقي من GitHub');
  await expect(safeNotes).toHaveCount(2);
  await expect(safeNotes.first()).toBeVisible();

  await expect(page.locator('.task-row .pill', { hasText: 'dev-1' })).toBeVisible();
  const taskProofLink = page.locator('.task-row').getByRole('link', { name: 'رابط الدليل' });
  await expect(taskProofLink).toHaveAttribute('href', 'https://github.com/mgnegypt/agentra/pull/6');

  const meetingSpeakerLink = page.getByRole('link', { name: 'designer-1 ↗' });
  await expect(meetingSpeakerLink).toHaveAttribute(
    'href',
    'https://github.com/mgnegypt/agentra/issues/5#issuecomment-29',
  );
  await expect(
    page.getByText('القرار: اعتماد شريط الوصول السريع للموبايل والروابط المباشرة (#9)'),
  ).toBeVisible();

  expect(injectedXssTriggered).toBe(false);
});
