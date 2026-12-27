import { describe, expect, it } from 'vitest';
import {
  buildSnapshotFromGitHub,
  type GitHubComment,
  type GitHubIssue,
} from '../scripts/snapshot.ts';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('meetings and HR hire workflow (phase 5)', () => {
  it('records a complete meeting with say entries and welcomes a verified HR hire', async () => {
    const issues: GitHubIssue[] = [
      {
        number: 20,
        title: '[meeting]: اعتماد خطة الإطلاق',
        state: 'closed',
        html_url: 'https://github.com/mgnegypt/agentra/issues/20',
        labels: [{ name: 'meeting' }],
        created_at: '2026-12-27T10:00:00Z',
        updated_at: '2026-12-27T10:20:00Z',
      },
      {
        number: 21,
        title: '[task]: توظيف وكيل توثيق',
        state: 'closed',
        html_url: 'https://github.com/mgnegypt/agentra/issues/21',
        labels: [{ name: 'task' }],
        created_at: '2026-12-27T10:05:00Z',
        updated_at: '2026-12-27T10:25:00Z',
      },
    ];

    const comments: GitHubComment[] = [
      {
        id: 201,
        body: '```office\n{"agent":"dev-1","action":"say","note":"المكتب مستقر وتحت 100 draw call","proof":null}\n```',
        html_url: 'https://github.com/mgnegypt/agentra/issues/20#issuecomment-201',
        issue_url: 'https://api.github.com/repos/mgnegypt/agentra/issues/20',
        user: { login: 'mgnegypt' },
        author_association: 'OWNER',
        created_at: '2026-12-27T10:02:00Z',
      },
      {
        id: 202,
        body: '```office\n{"agent":"qa-1","action":"say","note":"كل اختبارات CI ناجحة","proof":null}\n```',
        html_url: 'https://github.com/mgnegypt/agentra/issues/20#issuecomment-202',
        issue_url: 'https://api.github.com/repos/mgnegypt/agentra/issues/20',
        user: { login: 'mgnegypt' },
        author_association: 'OWNER',
        created_at: '2026-12-27T10:04:00Z',
      },
      {
        id: 203,
        body: '```office\n{"agent":"docs-1","action":"hire","note":"تم دمج ملف وكيل التوثيق","proof":"https://github.com/mgnegypt/agentra/pull/55"}\n```',
        html_url: 'https://github.com/mgnegypt/agentra/issues/21#issuecomment-203',
        issue_url: 'https://api.github.com/repos/mgnegypt/agentra/issues/21',
        user: { login: 'mgnegypt' },
        author_association: 'OWNER',
        created_at: '2026-12-27T10:25:00Z',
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
      if (url.endsWith('/pulls/55')) {
        return Promise.resolve(jsonResponse({ merged: true }));
      }
      return Promise.resolve(jsonResponse({ message: 'Not Found' }, 404));
    };

    const snapshot = await buildSnapshotFromGitHub({
      repository: 'mgnegypt/agentra',
      token: 'test-token',
      fetchImpl: mockFetch,
    });

    expect(snapshot.meetings).toHaveLength(1);
    expect(snapshot.meetings[0]?.entries.map((entry) => entry.agent)).toEqual(['dev-1', 'qa-1']);
    expect(snapshot.meetings[0]?.state).toBe('closed');
    expect(snapshot.agents.find((agent) => agent.id === 'dev-1')?.room).toBe('meeting');
    expect(snapshot.agents.find((agent) => agent.id === 'qa-1')?.room).toBe('meeting');

    const newHire = snapshot.agents.find((agent) => agent.id === 'docs-1');
    expect(newHire?.isHired).toBe(true);
    expect(newHire?.lastStatus).toBe('verified');
    expect(newHire?.room).toBe('hr');
  });
});
