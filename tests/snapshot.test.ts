import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildSnapshotFromGitHub,
  createEmptySnapshot,
  writeSnapshot,
  type GitHubComment,
  type GitHubIssue,
} from '../scripts/snapshot.ts';
import type { OfficeSnapshot } from '../src/data/types.ts';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('snapshot builder (phase 2)', () => {
  it('creates a schema-valid empty snapshot with zero fake events', () => {
    const fixedDate = new Date('2026-12-27T10:00:00.000Z');
    const snapshot = createEmptySnapshot('mgnegypt/agentra', fixedDate);

    expect(snapshot).toEqual({
      schemaVersion: 1,
      generatedAt: '2026-12-27T10:00:00.000Z',
      repository: 'mgnegypt/agentra',
      source: 'empty',
      tasks: [],
      events: [],
      agents: [],
      meetings: [],
      stats: {
        openTasks: 0,
        verifiedDone: 0,
        unverifiedDone: 0,
        blockedCount: 0,
        activeMeetings: 0,
        ignoredComments: 0,
      },
    });
  });

  it('ignores untrusted authors, invalid JSON, and marks done without proof as unverified', async () => {
    const issues: GitHubIssue[] = [
      {
        number: 10,
        title: 'بناء واجهة المكتب',
        state: 'open',
        html_url: 'https://github.com/mgnegypt/agentra/issues/10',
        labels: [{ name: 'task' }],
        created_at: '2026-12-27T09:00:00Z',
        updated_at: '2026-12-27T09:30:00Z',
      },
      {
        number: 11,
        title: 'PR should be excluded',
        state: 'open',
        html_url: 'https://github.com/mgnegypt/agentra/pull/11',
        labels: [],
        created_at: '2026-12-27T09:00:00Z',
        updated_at: '2026-12-27T09:10:00Z',
        pull_request: { url: 'https://api.github.com/repos/mgnegypt/agentra/pulls/11' },
      },
    ];

    const comments: GitHubComment[] = [
      {
        id: 1,
        body: '```office\n{"agent":"dev-1","action":"done","note":"تلاعب خارجي","proof":"https://github.com/mgnegypt/agentra/pull/12"}\n```',
        html_url: 'https://github.com/mgnegypt/agentra/issues/10#issuecomment-1',
        issue_url: 'https://api.github.com/repos/mgnegypt/agentra/issues/10',
        user: { login: 'stranger' },
        author_association: 'NONE',
        created_at: '2026-12-27T09:05:00Z',
      },
      {
        id: 2,
        body: '```office\n{bad json\n```',
        html_url: 'https://github.com/mgnegypt/agentra/issues/10#issuecomment-2',
        issue_url: 'https://api.github.com/repos/mgnegypt/agentra/issues/10',
        user: { login: 'mgnegypt' },
        author_association: 'OWNER',
        created_at: '2026-12-27T09:10:00Z',
      },
      {
        id: 3,
        body: '```office\n{"agent":"dev-1","action":"done","note":"خلصت بدون دليل","proof":null}\n```',
        html_url: 'https://github.com/mgnegypt/agentra/issues/10#issuecomment-3',
        issue_url: 'https://api.github.com/repos/mgnegypt/agentra/issues/10',
        user: { login: 'mgnegypt' },
        author_association: 'OWNER',
        created_at: '2026-12-27T09:15:00Z',
      },
      {
        id: 4,
        body: '```office\n{"agent":"qa-1","action":"done","note":"PR مدموج","proof":"https://github.com/mgnegypt/agentra/pull/12"}\n```',
        html_url: 'https://github.com/mgnegypt/agentra/issues/10#issuecomment-4',
        issue_url: 'https://api.github.com/repos/mgnegypt/agentra/issues/10',
        user: { login: 'reviewer' },
        author_association: 'COLLABORATOR',
        created_at: '2026-12-27T09:20:00Z',
      },
      {
        id: 5,
        body: '```office\n{"agent":"designer-1","action":"done","note":"run ناجح","proof":"https://github.com/mgnegypt/agentra/actions/runs/999"}\n```',
        html_url: 'https://github.com/mgnegypt/agentra/issues/10#issuecomment-5',
        issue_url: 'https://api.github.com/repos/mgnegypt/agentra/issues/10',
        user: { login: 'teammate' },
        author_association: 'MEMBER',
        created_at: '2026-12-27T09:25:00Z',
      },
      {
        id: 6,
        body: '```office\n{"agent":"dev-2","action":"done","note":"run فاشل","proof":"https://github.com/mgnegypt/agentra/actions/runs/1000"}\n```',
        html_url: 'https://github.com/mgnegypt/agentra/issues/10#issuecomment-6',
        issue_url: 'https://api.github.com/repos/mgnegypt/agentra/issues/10',
        user: { login: 'mgnegypt' },
        author_association: 'OWNER',
        created_at: '2026-12-27T09:30:00Z',
      },
      {
        id: 7,
        body: '```office\n{"agent":"analyst-1","action":"hire","note":"توظيف محلل","proof":"https://github.com/mgnegypt/agentra/pull/13"}\n```',
        html_url: 'https://github.com/mgnegypt/agentra/issues/10#issuecomment-7',
        issue_url: 'https://api.github.com/repos/mgnegypt/agentra/issues/10',
        user: { login: 'mgnegypt' },
        author_association: 'OWNER',
        created_at: '2026-12-27T09:35:00Z',
      },
    ];

    const mockFetch: typeof fetch = (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/issues?state=all')) {
        return Promise.resolve(jsonResponse(issues));
      }
      if (url.includes('/issues/comments')) {
        return Promise.resolve(jsonResponse(comments));
      }
      if (url.endsWith('/pulls/12')) {
        return Promise.resolve(jsonResponse({ merged: true }));
      }
      if (url.endsWith('/pulls/13')) {
        return Promise.resolve(jsonResponse({ merged: false }));
      }
      if (url.endsWith('/actions/runs/999')) {
        return Promise.resolve(jsonResponse({ conclusion: 'success' }));
      }
      if (url.endsWith('/actions/runs/1000')) {
        return Promise.resolve(jsonResponse({ conclusion: 'failure' }));
      }
      return Promise.resolve(jsonResponse({ message: 'Not Found' }, 404));
    };

    const snapshot = await buildSnapshotFromGitHub({
      repository: 'mgnegypt/agentra',
      token: 'test-token',
      fetchImpl: mockFetch,
      now: new Date('2026-12-27T10:00:00Z'),
    });

    expect(snapshot.source).toBe('github');
    expect(snapshot.tasks).toHaveLength(1);
    expect(snapshot.stats.ignoredComments).toBe(1);
    expect(snapshot.stats.verifiedDone).toBe(2);
    expect(snapshot.stats.unverifiedDone).toBe(2);

    const byId = new Map(snapshot.events.map((event) => [event.id, event]));
    expect(byId.get('comment-1')).toBeUndefined();
    expect(byId.get('comment-2')).toBeUndefined();
    expect(byId.get('comment-3')?.status).toBe('unverified');
    expect(byId.get('comment-4')?.status).toBe('verified');
    expect(byId.get('comment-5')?.status).toBe('verified');
    expect(byId.get('comment-6')?.status).toBe('unverified');
    expect(byId.get('comment-7')?.status).toBe('unverified');

    const hiredAnalyst = snapshot.agents.find((agent) => agent.id === 'analyst-1');
    expect(hiredAnalyst?.isHired).toBe(false);
    expect(hiredAnalyst?.room).toBe('hr');
  });

  it('requires merged PR proof for hire while allowing succeeded workflow run for done, and sorts same-second comments deterministically with direction=desc queries', async () => {
    const requestedUrls: string[] = [];
    const issues: GitHubIssue[] = [
      {
        number: 20,
        title: 'اختبار التوظيف وترتيب التعليقات',
        state: 'open',
        html_url: 'https://github.com/mgnegypt/agentra/issues/20',
        labels: [{ name: 'task' }],
        created_at: '2026-12-27T10:00:00Z',
        updated_at: '2026-12-27T10:15:00Z',
      },
    ];

    const sameTimestamp = '2026-12-27T10:05:00Z';
    // Returned in descending ID order as GitHub API does with direction=desc
    const comments: GitHubComment[] = [
      {
        id: 502,
        body: '```office\n{"agent":"dev-1","action":"done","note":"اكتمل بتشغيلة ناجحة","proof":"https://github.com/mgnegypt/agentra/actions/runs/777"}\n```',
        html_url: 'https://github.com/mgnegypt/agentra/issues/20#issuecomment-502',
        issue_url: 'https://api.github.com/repos/mgnegypt/agentra/issues/20',
        user: { login: 'mgnegypt' },
        author_association: 'OWNER',
        created_at: sameTimestamp,
      },
      {
        id: 501,
        body: '```office\n{"agent":"dev-1","action":"start","note":"بدأ في نفس الثانية","proof":null}\n```',
        html_url: 'https://github.com/mgnegypt/agentra/issues/20#issuecomment-501',
        issue_url: 'https://api.github.com/repos/mgnegypt/agentra/issues/20',
        user: { login: 'mgnegypt' },
        author_association: 'OWNER',
        created_at: sameTimestamp,
      },
      {
        id: 503,
        body: '```office\n{"agent":"hr-2","action":"hire","note":"محاولة توظيف برابط run","proof":"https://github.com/mgnegypt/agentra/actions/runs/777"}\n```',
        html_url: 'https://github.com/mgnegypt/agentra/issues/20#issuecomment-503',
        issue_url: 'https://api.github.com/repos/mgnegypt/agentra/issues/20',
        user: { login: 'mgnegypt' },
        author_association: 'OWNER',
        created_at: '2026-12-27T10:06:00Z',
      },
      {
        id: 504,
        body: '```office\n{"agent":"dev-3","action":"hire","note":"توظيف عبر PR مدموج","proof":"https://github.com/mgnegypt/agentra/pull/25"}\n```',
        html_url: 'https://github.com/mgnegypt/agentra/issues/20#issuecomment-504',
        issue_url: 'https://api.github.com/repos/mgnegypt/agentra/issues/20',
        user: { login: 'mgnegypt' },
        author_association: 'OWNER',
        created_at: '2026-12-27T10:07:00Z',
      },
    ];

    const mockFetch: typeof fetch = (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      requestedUrls.push(url);
      if (url.includes('/issues?')) {
        return Promise.resolve(jsonResponse(issues));
      }
      if (url.includes('/issues/comments?')) {
        return Promise.resolve(jsonResponse(comments));
      }
      if (url.endsWith('/actions/runs/777')) {
        return Promise.resolve(jsonResponse({ conclusion: 'success' }));
      }
      if (url.endsWith('/pulls/25')) {
        return Promise.resolve(jsonResponse({ merged: true }));
      }
      return Promise.resolve(jsonResponse({ message: 'Not Found' }, 404));
    };

    const snapshot = await buildSnapshotFromGitHub({
      repository: 'mgnegypt/agentra',
      token: 'test-token',
      fetchImpl: mockFetch,
      now: new Date('2026-12-27T10:20:00Z'),
    });

    expect(requestedUrls).toContain(
      'https://api.github.com/repos/mgnegypt/agentra/issues?state=all&sort=created&direction=desc&per_page=100',
    );
    expect(requestedUrls).toContain(
      'https://api.github.com/repos/mgnegypt/agentra/issues/comments?sort=created&direction=desc&per_page=100',
    );

    expect(snapshot.events.map((event) => event.id)).toEqual([
      'comment-501',
      'comment-502',
      'comment-503',
      'comment-504',
    ]);

    const byId = new Map(snapshot.events.map((event) => [event.id, event]));
    expect(byId.get('comment-502')?.status).toBe('verified');
    expect(byId.get('comment-503')?.status).toBe('unverified');
    expect(byId.get('comment-504')?.status).toBe('verified');

    const dev1 = snapshot.agents.find((agent) => agent.id === 'dev-1');
    expect(dev1?.lastAction).toBe('done');
    expect(dev1?.lastStatus).toBe('verified');

    const hr2 = snapshot.agents.find((agent) => agent.id === 'hr-2');
    expect(hr2?.isHired).toBe(false);

    const dev3 = snapshot.agents.find((agent) => agent.id === 'dev-3');
    expect(dev3?.isHired).toBe(true);
  });

  it('writes formatted JSON to disk when no token is provided', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'agentra-snapshot-'));
    const outputPath = path.join(dir, 'public', 'snapshot.json');
    const prevToken = process.env['GITHUB_TOKEN'];
    delete process.env['GITHUB_TOKEN'];

    try {
      await writeSnapshot(outputPath);
      const raw = await readFile(outputPath, 'utf8');
      const parsed = JSON.parse(raw) as OfficeSnapshot;

      expect(parsed.schemaVersion).toBe(1);
      expect(parsed.source).toBe('empty');
      expect(parsed.events).toEqual([]);
      expect(parsed.tasks).toEqual([]);
      expect(parsed.agents).toEqual([]);
      expect(parsed.meetings).toEqual([]);
    } finally {
      if (prevToken !== undefined) {
        process.env['GITHUB_TOKEN'] = prevToken;
      }
      await rm(dir, { recursive: true, force: true });
    }
  });
});
