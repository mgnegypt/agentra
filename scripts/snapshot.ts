import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  computeStats,
  deriveAgents,
  deriveMeetings,
  extractOfficeBlock,
  isTrustedAssociation,
  parseGitHubProof,
  verifyActionStatus,
} from '../src/data/protocol.ts';
import type { OfficeEvent, OfficeSnapshot, OfficeTask } from '../src/data/types.ts';

interface GitHubLabel {
  readonly name?: string;
}

interface GitHubUser {
  readonly login?: string;
}

export interface GitHubIssue {
  readonly number: number;
  readonly title: string;
  readonly state: 'open' | 'closed';
  readonly html_url: string;
  readonly labels: readonly (GitHubLabel | string)[];
  readonly created_at: string;
  readonly updated_at: string;
  readonly pull_request?: unknown;
}

export interface GitHubComment {
  readonly id: number;
  readonly body: string | null;
  readonly html_url: string;
  readonly issue_url: string;
  readonly user: GitHubUser | null;
  readonly author_association: string | null;
  readonly created_at: string;
}

interface GitHubPullRequest {
  readonly merged?: boolean;
}

interface GitHubWorkflowRun {
  readonly conclusion?: string | null;
}

export interface BuildSnapshotOptions {
  readonly repository: string;
  readonly token?: string;
  readonly apiBaseUrl?: string;
  readonly fetchImpl?: typeof fetch;
  readonly now?: Date;
}

export function createEmptySnapshot(repository: string, now = new Date()): OfficeSnapshot {
  return {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    repository,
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
  };
}

function parseIssueNumberFromUrl(issueUrl: string): number | null {
  const match = /\/issues\/(\d+)$/.exec(issueUrl);
  const raw = match?.[1];
  if (raw === undefined) {
    return null;
  }
  return Number.parseInt(raw, 10);
}

function extractLabelNames(labels: readonly (GitHubLabel | string)[]): string[] {
  const names: string[] = [];
  for (const label of labels) {
    if (typeof label === 'string') {
      names.push(label);
    } else if (typeof label.name === 'string') {
      names.push(label.name);
    }
  }
  return names;
}

function parseNextLink(linkHeader: string | null): string | null {
  if (linkHeader === null) {
    return null;
  }
  const parts = linkHeader.split(',');
  for (const part of parts) {
    const match = /<([^>]+)>;\s*rel="next"/.exec(part.trim());
    if (match?.[1] !== undefined) {
      return match[1];
    }
  }
  return null;
}

async function fetchJson(
  url: string,
  token: string,
  fetchImpl: typeof fetch,
): Promise<{ readonly data: unknown; readonly nextUrl: string | null }> {
  const response = await fetchImpl(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'agentra-office-snapshot',
    },
  });

  if (!response.ok) {
    throw new Error(`GitHub API request failed (${String(response.status)}) for ${url}`);
  }

  const data: unknown = await response.json();
  const nextUrl = parseNextLink(response.headers.get('link'));
  return { data, nextUrl };
}

async function fetchAllPages<T>(
  initialUrl: string,
  token: string,
  fetchImpl: typeof fetch,
  maxPages = 10,
): Promise<T[]> {
  const results: T[] = [];
  let nextUrl: string | null = initialUrl;
  let pages = 0;

  while (nextUrl !== null && pages < maxPages) {
    const page = await fetchJson(nextUrl, token, fetchImpl);
    if (!Array.isArray(page.data)) {
      throw new Error(`Expected array response from ${nextUrl}`);
    }
    for (const item of page.data) {
      results.push(item as T);
    }
    nextUrl = page.nextUrl;
    pages += 1;
  }

  return results;
}

async function verifyProof(
  proofUrl: string | null,
  action: 'done' | 'hire',
  repository: string,
  apiBaseUrl: string,
  token: string,
  fetchImpl: typeof fetch,
  prCache: Map<number, boolean>,
  runCache: Map<string, boolean>,
): Promise<boolean> {
  const ref = parseGitHubProof(proofUrl, repository);
  if (ref === null) {
    return false;
  }

  if (action === 'hire' && ref.kind !== 'pr') {
    return false;
  }

  if (ref.kind === 'pr') {
    const cached = prCache.get(ref.number);
    if (cached !== undefined) {
      return cached;
    }
    try {
      const { data } = await fetchJson(
        `${apiBaseUrl}/repos/${repository}/pulls/${String(ref.number)}`,
        token,
        fetchImpl,
      );
      const pr = (typeof data === 'object' && data !== null ? data : {}) as GitHubPullRequest;
      const merged = pr.merged === true;
      prCache.set(ref.number, merged);
      return merged;
    } catch {
      prCache.set(ref.number, false);
      return false;
    }
  }

  const cached = runCache.get(ref.id);
  if (cached !== undefined) {
    return cached;
  }
  try {
    const { data } = await fetchJson(
      `${apiBaseUrl}/repos/${repository}/actions/runs/${ref.id}`,
      token,
      fetchImpl,
    );
    const run = (typeof data === 'object' && data !== null ? data : {}) as GitHubWorkflowRun;
    const succeeded = run.conclusion === 'success';
    runCache.set(ref.id, succeeded);
    return succeeded;
  } catch {
    runCache.set(ref.id, false);
    return false;
  }
}

export async function buildSnapshotFromGitHub(
  options: BuildSnapshotOptions,
): Promise<OfficeSnapshot> {
  const {
    repository,
    token,
    apiBaseUrl = 'https://api.github.com',
    fetchImpl = fetch,
    now = new Date(),
  } = options;

  if (token === undefined || token.trim().length === 0) {
    return createEmptySnapshot(repository, now);
  }

  const [rawIssues, rawComments] = await Promise.all([
    fetchAllPages<GitHubIssue>(
      `${apiBaseUrl}/repos/${repository}/issues?state=all&sort=created&direction=desc&per_page=100`,
      token,
      fetchImpl,
    ),
    fetchAllPages<GitHubComment>(
      `${apiBaseUrl}/repos/${repository}/issues/comments?sort=created&direction=desc&per_page=100`,
      token,
      fetchImpl,
    ),
  ]);

  // Exclude pull requests because GitHub's /issues endpoint returns PRs alongside issues.
  const issues = rawIssues.filter((issue) => issue.pull_request === undefined);
  const issueMap = new Map<number, GitHubIssue>();
  for (const issue of issues) {
    issueMap.set(issue.number, issue);
  }

  const prCache = new Map<number, boolean>();
  const runCache = new Map<string, boolean>();
  const events: OfficeEvent[] = [];
  let ignoredComments = 0;

  const sortedComments = [...rawComments].sort((a, b) => {
    const timeDiff = Date.parse(a.created_at) - Date.parse(b.created_at);
    return timeDiff !== 0 ? timeDiff : a.id - b.id;
  });

  for (const comment of sortedComments) {
    const issueNumber = parseIssueNumberFromUrl(comment.issue_url);
    if (issueNumber === null || !issueMap.has(issueNumber)) {
      continue;
    }

    if (!isTrustedAssociation(comment.author_association)) {
      ignoredComments += 1;
      continue;
    }

    const parsed = extractOfficeBlock(comment.body);
    if (!parsed.ok) {
      continue;
    }

    const { payload } = parsed;
    let proofVerified = true;
    if (payload.action === 'done' || payload.action === 'hire') {
      proofVerified = await verifyProof(
        payload.proof,
        payload.action,
        repository,
        apiBaseUrl,
        token,
        fetchImpl,
        prCache,
        runCache,
      );
    }

    events.push({
      id: `comment-${String(comment.id)}`,
      agent: payload.agent,
      action: payload.action,
      note: payload.note,
      proof: payload.proof,
      status: verifyActionStatus(payload.action, proofVerified),
      issueNumber,
      url: comment.html_url,
      author: comment.user?.login ?? 'unknown',
      authorAssociation: comment.author_association,
      createdAt: comment.created_at,
    });
  }

  const latestByIssue = new Map<number, OfficeEvent>();
  for (const event of events) {
    latestByIssue.set(event.issueNumber, event);
  }

  const tasks: OfficeTask[] = issues
    .map((issue) => {
      const labels = extractLabelNames(issue.labels);
      const isMeeting = labels.some((label) => label.toLowerCase() === 'meeting');
      const latest = latestByIssue.get(issue.number);
      return {
        number: issue.number,
        title: issue.title,
        state: issue.state,
        labels,
        url: issue.html_url,
        isMeeting,
        createdAt: issue.created_at,
        updatedAt: issue.updated_at,
        assignedAgent: latest?.agent ?? null,
        lastAction: latest?.action ?? null,
        lastStatus: latest?.status ?? null,
        lastNote: latest?.note ?? null,
        lastProof: latest?.proof ?? null,
      };
    })
    .sort((a, b) => b.number - a.number);

  const agents = deriveAgents(events, tasks);
  const meetings = deriveMeetings(tasks, events);
  const stats = computeStats(tasks, events, agents, meetings, ignoredComments);

  return {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    repository,
    source: 'github',
    tasks,
    events,
    agents,
    meetings,
    stats,
  };
}

export async function writeSnapshot(
  outputPath = path.resolve(process.cwd(), 'public', 'snapshot.json'),
): Promise<OfficeSnapshot> {
  const repository = process.env['GITHUB_REPOSITORY'] ?? 'mgnegypt/agentra';
  const token = process.env['GITHUB_TOKEN'];
  const snapshot = await buildSnapshotFromGitHub({ repository, token });
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  return snapshot;
}

const entryHref = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryHref) {
  await writeSnapshot();
}
