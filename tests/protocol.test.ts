import { describe, expect, it } from 'vitest';
import {
  deriveAgents,
  deriveMeetings,
  extractOfficeBlock,
  isTrustedAssociation,
  parseGitHubProof,
  sanitizeProofUrl,
  verifyActionStatus,
} from '../src/data/protocol.ts';
import type { OfficeEvent, OfficeTask } from '../src/data/types.ts';

describe('protocol parser', () => {
  it('parses a valid office block', () => {
    const body = [
      'تحديث من الوكيل:',
      '```office',
      '{"agent":"dev-1","action":"start","note":"بدأت شاشة المهام","proof":null}',
      '```',
    ].join('\n');

    expect(extractOfficeBlock(body)).toEqual({
      ok: true,
      payload: {
        agent: 'dev-1',
        action: 'start',
        note: 'بدأت شاشة المهام',
        proof: null,
      },
    });
  });

  it('rejects malformed JSON safely', () => {
    const body = '```office\n{"agent":"dev-1", invalid}\n```';
    expect(extractOfficeBlock(body)).toEqual({ ok: false, reason: 'invalid-json' });
  });

  it('rejects multiple office blocks in one comment', () => {
    const body = [
      '```office',
      '{"agent":"dev-1","action":"start","note":"أول","proof":null}',
      '```',
      '```office',
      '{"agent":"dev-1","action":"done","note":"ثاني","proof":null}',
      '```',
    ].join('\n');
    expect(extractOfficeBlock(body)).toEqual({ ok: false, reason: 'multiple' });
  });

  it('rejects unknown actions and invalid agent ids', () => {
    expect(
      extractOfficeBlock('```office\n{"agent":"dev-1","action":"delete","note":"x","proof":null}\n```'),
    ).toEqual({ ok: false, reason: 'invalid-schema' });
    expect(
      extractOfficeBlock('```office\n{"agent":"<script>","action":"start","note":"x","proof":null}\n```'),
    ).toEqual({ ok: false, reason: 'invalid-schema' });
  });

  it('strips unsafe proof URLs such as javascript:', () => {
    expect(sanitizeProofUrl('javascript:alert(1)')).toBeNull();
    const parsed = extractOfficeBlock(
      '```office\n{"agent":"dev-1","action":"done","note":"خلصت","proof":"javascript:alert(1)"}\n```',
    );
    expect(parsed).toEqual({
      ok: true,
      payload: {
        agent: 'dev-1',
        action: 'done',
        note: 'خلصت',
        proof: null,
      },
    });
  });

  it('accepts only OWNER, MEMBER, and COLLABORATOR associations', () => {
    expect(isTrustedAssociation('OWNER')).toBe(true);
    expect(isTrustedAssociation('MEMBER')).toBe(true);
    expect(isTrustedAssociation('COLLABORATOR')).toBe(true);
    expect(isTrustedAssociation('CONTRIBUTOR')).toBe(false);
    expect(isTrustedAssociation('FIRST_TIME_CONTRIBUTOR')).toBe(false);
    expect(isTrustedAssociation('NONE')).toBe(false);
    expect(isTrustedAssociation(null)).toBe(false);
  });

  it('parses PR and Actions run proofs for the current repository only', () => {
    expect(
      parseGitHubProof('https://github.com/mgnegypt/agentra/pull/12', 'mgnegypt/agentra'),
    ).toEqual({ kind: 'pr', number: 12 });

    expect(
      parseGitHubProof(
        'https://github.com/mgnegypt/agentra/actions/runs/52090799860',
        'mgnegypt/agentra',
      ),
    ).toEqual({ kind: 'run', id: '52090799860' });

    expect(
      parseGitHubProof('https://github.com/other/repo/pull/12', 'mgnegypt/agentra'),
    ).toBeNull();
  });

  it('marks done and hire unverified when proof is not verified', () => {
    expect(verifyActionStatus('done', false)).toBe('unverified');
    expect(verifyActionStatus('done', true)).toBe('verified');
    expect(verifyActionStatus('hire', false)).toBe('unverified');
    expect(verifyActionStatus('hire', true)).toBe('verified');
    expect(verifyActionStatus('start', false)).toBe('verified');
  });

  it('routes agents to QA on review and meeting room on say', () => {
    const tasks: OfficeTask[] = [
      {
        number: 1,
        title: 'بناء لوحة المهام',
        state: 'open',
        labels: [],
        url: 'https://github.com/mgnegypt/agentra/issues/1',
        isMeeting: false,
        createdAt: '2026-12-27T10:00:00Z',
        updatedAt: '2026-12-27T10:05:00Z',
        assignedAgent: 'dev-1',
        lastAction: 'review',
        lastStatus: 'verified',
        lastNote: 'جاهز للمراجعة',
        lastProof: null,
      },
      {
        number: 2,
        title: 'اجتماع التصميم',
        state: 'open',
        labels: ['meeting'],
        url: 'https://github.com/mgnegypt/agentra/issues/2',
        isMeeting: true,
        createdAt: '2026-12-27T10:00:00Z',
        updatedAt: '2026-12-27T10:06:00Z',
        assignedAgent: 'designer-1',
        lastAction: 'say',
        lastStatus: 'verified',
        lastNote: 'نقترح لوحة ذهبية',
        lastProof: null,
      },
    ];

    const events: OfficeEvent[] = [
      {
        id: 'comment-1',
        agent: 'dev-1',
        action: 'review',
        note: 'جاهز للمراجعة',
        proof: null,
        status: 'verified',
        issueNumber: 1,
        url: 'https://github.com/mgnegypt/agentra/issues/1#issuecomment-1',
        author: 'mgnegypt',
        authorAssociation: 'OWNER',
        createdAt: '2026-12-27T10:05:00Z',
      },
      {
        id: 'comment-2',
        agent: 'designer-1',
        action: 'say',
        note: 'نقترح لوحة ذهبية',
        proof: null,
        status: 'verified',
        issueNumber: 2,
        url: 'https://github.com/mgnegypt/agentra/issues/2#issuecomment-2',
        author: 'mgnegypt',
        authorAssociation: 'OWNER',
        createdAt: '2026-12-27T10:06:00Z',
      },
    ];

    const agents = deriveAgents(events, tasks);
    expect(agents.find((agent) => agent.id === 'dev-1')?.room).toBe('qa');
    expect(agents.find((agent) => agent.id === 'designer-1')?.room).toBe('meeting');

    const meetings = deriveMeetings(tasks, events);
    expect(meetings).toHaveLength(1);
    expect(meetings[0]?.entries).toHaveLength(1);
  });

  it('breaks ties deterministically by event id when createdAt timestamps match', () => {
    const tasks: OfficeTask[] = [
      {
        number: 5,
        title: 'اجتماع حسم الأولويات',
        state: 'open',
        labels: ['meeting'],
        url: 'https://github.com/mgnegypt/agentra/issues/5',
        isMeeting: true,
        createdAt: '2026-12-27T11:00:00Z',
        updatedAt: '2026-12-27T11:05:00Z',
        assignedAgent: 'dev-1',
        lastAction: 'say',
        lastStatus: 'verified',
        lastNote: 'مداخلة ثانية',
        lastProof: null,
      },
    ];

    const sameSecond = '2026-12-27T11:02:00Z';
    const events: OfficeEvent[] = [
      {
        id: 'comment-200',
        agent: 'dev-1',
        action: 'review',
        note: 'طلبت المراجعة',
        proof: null,
        status: 'verified',
        issueNumber: 5,
        url: 'https://github.com/mgnegypt/agentra/issues/5#issuecomment-200',
        author: 'mgnegypt',
        authorAssociation: 'OWNER',
        createdAt: sameSecond,
      },
      {
        id: 'comment-100',
        agent: 'dev-1',
        action: 'start',
        note: 'بدأت المهمة',
        proof: null,
        status: 'verified',
        issueNumber: 5,
        url: 'https://github.com/mgnegypt/agentra/issues/5#issuecomment-100',
        author: 'mgnegypt',
        authorAssociation: 'OWNER',
        createdAt: sameSecond,
      },
      {
        id: 'comment-b',
        agent: 'manager',
        action: 'say',
        note: 'النقطة الثانية',
        proof: null,
        status: 'verified',
        issueNumber: 5,
        url: 'https://github.com/mgnegypt/agentra/issues/5#issuecomment-b',
        author: 'mgnegypt',
        authorAssociation: 'OWNER',
        createdAt: sameSecond,
      },
      {
        id: 'comment-a',
        agent: 'ceo',
        action: 'say',
        note: 'النقطة الأولى',
        proof: null,
        status: 'verified',
        issueNumber: 5,
        url: 'https://github.com/mgnegypt/agentra/issues/5#issuecomment-a',
        author: 'mgnegypt',
        authorAssociation: 'OWNER',
        createdAt: sameSecond,
      },
    ];

    const agents = deriveAgents(events, tasks);
    const devAgent = agents.find((agent) => agent.id === 'dev-1');
    expect(devAgent?.events.map((event) => event.id)).toEqual(['comment-100', 'comment-200']);
    expect(devAgent?.lastAction).toBe('review');
    expect(devAgent?.room).toBe('qa');

    const meetings = deriveMeetings(tasks, events);
    expect(meetings[0]?.entries.map((entry) => entry.id)).toEqual(['comment-a', 'comment-b']);
  });
});
