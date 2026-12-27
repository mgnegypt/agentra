import type {
  AgentRole,
  OfficeAction,
  OfficeAgentState,
  OfficeEvent,
  OfficeMeeting,
  OfficeRoomId,
  OfficeSnapshotStats,
  OfficeTask,
  ParsedOfficePayload,
  TrustedAssociation,
  VerificationStatus,
} from './types.ts';

export const TRUSTED_ASSOCIATIONS: ReadonlySet<string> = new Set<TrustedAssociation>([
  'OWNER',
  'MEMBER',
  'COLLABORATOR',
]);

export const VALID_ACTIONS: ReadonlySet<string> = new Set<OfficeAction>([
  'start',
  'progress',
  'blocked',
  'review',
  'say',
  'done',
  'hire',
]);

const OFFICE_BLOCK_REGEX = /```office[ \t]*\r?\n([\s\S]*?)\r?\n```/g;
const AGENT_ID_REGEX = /^[a-z0-9][a-z0-9_-]{0,31}$/i;
const MAX_NOTE_LENGTH = 280;

export function isTrustedAssociation(value: string | null | undefined): value is TrustedAssociation {
  return typeof value === 'string' && TRUSTED_ASSOCIATIONS.has(value);
}

export function isOfficeAction(value: unknown): value is OfficeAction {
  return typeof value === 'string' && VALID_ACTIONS.has(value);
}

export function sanitizeProofUrl(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function parseGitHubProof(
  proofUrl: string | null,
  repository: string,
): { readonly kind: 'pr'; readonly number: number } | { readonly kind: 'run'; readonly id: string } | null {
  if (proofUrl === null) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(proofUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'github.com') {
    return null;
  }

  const normalizedRepo = repository.toLowerCase();
  const segments = parsed.pathname.split('/').filter((segment) => segment.length > 0);
  if (segments.length < 4) {
    return null;
  }

  const owner = segments[0];
  const repo = segments[1];
  if (owner === undefined || repo === undefined) {
    return null;
  }
  if (`${owner}/${repo}`.toLowerCase() !== normalizedRepo) {
    return null;
  }

  if (segments[2] === 'pull' && segments[3] !== undefined && /^\d+$/.test(segments[3])) {
    return { kind: 'pr', number: Number.parseInt(segments[3], 10) };
  }

  if (
    segments[2] === 'actions' &&
    segments[3] === 'runs' &&
    segments[4] !== undefined &&
    /^\d+$/.test(segments[4])
  ) {
    return { kind: 'run', id: segments[4] };
  }

  return null;
}

export type OfficeBlockParseResult =
  | { readonly ok: true; readonly payload: ParsedOfficePayload }
  | { readonly ok: false; readonly reason: 'missing' | 'multiple' | 'invalid-json' | 'invalid-schema' };

export function extractOfficeBlock(body: string | null | undefined): OfficeBlockParseResult {
  if (typeof body !== 'string' || body.length === 0) {
    return { ok: false, reason: 'missing' };
  }

  OFFICE_BLOCK_REGEX.lastIndex = 0;
  const matches: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = OFFICE_BLOCK_REGEX.exec(body)) !== null) {
    const captured = match[1];
    if (captured !== undefined) {
      matches.push(captured.trim());
    }
  }

  if (matches.length === 0) {
    return { ok: false, reason: 'missing' };
  }
  if (matches.length > 1) {
    return { ok: false, reason: 'multiple' };
  }

  const rawJson = matches[0];
  if (rawJson === undefined || rawJson.length === 0) {
    return { ok: false, reason: 'invalid-json' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, reason: 'invalid-json' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, reason: 'invalid-schema' };
  }

  const record = parsed as Record<string, unknown>;
  const rawAgent = record['agent'];
  const rawAction = record['action'];
  const rawNote = record['note'];
  const rawProof = record['proof'];

  if (typeof rawAgent !== 'string') {
    return { ok: false, reason: 'invalid-schema' };
  }
  const agent = rawAgent.trim();
  if (!AGENT_ID_REGEX.test(agent)) {
    return { ok: false, reason: 'invalid-schema' };
  }

  if (!isOfficeAction(rawAction)) {
    return { ok: false, reason: 'invalid-schema' };
  }

  if (typeof rawNote !== 'string') {
    return { ok: false, reason: 'invalid-schema' };
  }
  const note = rawNote.trim().slice(0, MAX_NOTE_LENGTH);

  let proof: string | null = null;
  if (rawProof !== null && rawProof !== undefined) {
    const sanitized = sanitizeProofUrl(rawProof);
    if (sanitized === null) {
      // Invalid or unsafe proof URLs are stripped so done/hire naturally become unverified.
      proof = null;
    } else {
      proof = sanitized;
    }
  }

  return {
    ok: true,
    payload: {
      agent: agent.toLowerCase(),
      action: rawAction,
      note,
      proof,
    },
  };
}

export function inferAgentRole(agentId: string): AgentRole {
  const normalized = agentId.toLowerCase();
  if (normalized === 'ceo' || normalized.startsWith('ceo-')) {
    return 'ceo';
  }
  if (normalized === 'manager' || normalized.startsWith('manager-')) {
    return 'manager';
  }
  if (normalized === 'hr' || normalized.startsWith('hr-')) {
    return 'hr';
  }
  if (normalized === 'dev' || normalized.startsWith('dev-')) {
    return 'dev';
  }
  if (normalized === 'designer' || normalized.startsWith('designer-')) {
    return 'designer';
  }
  if (normalized === 'qa' || normalized.startsWith('qa-')) {
    return 'qa';
  }
  return 'guest';
}

export function homeRoomForRole(role: AgentRole): OfficeRoomId {
  switch (role) {
    case 'ceo':
      return 'ceo';
    case 'manager':
      return 'ceo';
    case 'hr':
      return 'hr';
    case 'dev':
      return 'dev';
    case 'designer':
      return 'design';
    case 'qa':
      return 'qa';
    case 'guest':
      return 'hr';
  }
}

export function roomForAction(role: AgentRole, action: OfficeAction | null): OfficeRoomId {
  if (action === 'review') {
    return 'qa';
  }
  if (action === 'say') {
    return 'meeting';
  }
  if (action === 'hire') {
    return 'hr';
  }
  return homeRoomForRole(role);
}

function compareEventsChronologically(a: OfficeEvent, b: OfficeEvent): number {
  const timeDiff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
  if (Number.isNaN(timeDiff) || timeDiff === 0) {
    return a.id.localeCompare(b.id);
  }
  return timeDiff;
}

export function deriveAgents(
  events: readonly OfficeEvent[],
  tasks: readonly OfficeTask[],
): readonly OfficeAgentState[] {
  const taskByNumber = new Map<number, OfficeTask>();
  for (const task of tasks) {
    taskByNumber.set(task.number, task);
  }

  const eventsByAgent = new Map<string, OfficeEvent[]>();
  for (const event of events) {
    const existing = eventsByAgent.get(event.agent);
    if (existing !== undefined) {
      existing.push(event);
    } else {
      eventsByAgent.set(event.agent, [event]);
    }
  }

  const agents: OfficeAgentState[] = [];
  for (const [agentId, agentEvents] of eventsByAgent.entries()) {
    const sorted = [...agentEvents].sort(compareEventsChronologically);
    const latest = sorted.at(-1);
    if (latest === undefined) {
      continue;
    }

    const role = inferAgentRole(agentId);
    const task = taskByNumber.get(latest.issueNumber);
    const isHired = sorted.some((event) => event.action === 'hire' && event.status === 'verified');

    agents.push({
      id: agentId,
      role,
      room: roomForAction(role, latest.action),
      taskNumber: latest.issueNumber,
      taskTitle: task?.title ?? null,
      lastAction: latest.action,
      lastNote: latest.note,
      lastProof: latest.proof,
      lastStatus: latest.status,
      lastEventAt: latest.createdAt,
      isHired,
      events: sorted,
    });
  }

  return agents.sort((a, b) => a.id.localeCompare(b.id));
}

export function deriveMeetings(
  tasks: readonly OfficeTask[],
  events: readonly OfficeEvent[],
): readonly OfficeMeeting[] {
  const eventsByIssue = new Map<number, OfficeEvent[]>();
  for (const event of events) {
    if (event.action !== 'say') {
      continue;
    }
    const existing = eventsByIssue.get(event.issueNumber);
    if (existing !== undefined) {
      existing.push(event);
    } else {
      eventsByIssue.set(event.issueNumber, [event]);
    }
  }

  return tasks
    .filter((task) => task.isMeeting)
    .map((task) => {
      const entries = [...(eventsByIssue.get(task.number) ?? [])].sort(
        compareEventsChronologically,
      );
      return {
        issueNumber: task.number,
        title: task.title,
        state: task.state,
        url: task.url,
        updatedAt: task.updatedAt,
        entries,
      };
    });
}

export function computeStats(
  tasks: readonly OfficeTask[],
  events: readonly OfficeEvent[],
  agents: readonly OfficeAgentState[],
  meetings: readonly OfficeMeeting[],
  ignoredComments: number,
): OfficeSnapshotStats {
  let verifiedDone = 0;
  let unverifiedDone = 0;
  for (const event of events) {
    if (event.action === 'done') {
      if (event.status === 'verified') {
        verifiedDone += 1;
      } else {
        unverifiedDone += 1;
      }
    }
  }

  const openTasks = tasks.filter((task) => task.state === 'open' && !task.isMeeting).length;
  const blockedCount = agents.filter((agent) => agent.lastAction === 'blocked').length;
  const activeMeetings = meetings.filter((meeting) => meeting.state === 'open').length;

  return {
    openTasks,
    verifiedDone,
    unverifiedDone,
    blockedCount,
    activeMeetings,
    ignoredComments,
  };
}

export function verifyActionStatus(
  action: OfficeAction,
  proofVerified: boolean,
): VerificationStatus {
  if (action === 'done' || action === 'hire') {
    return proofVerified ? 'verified' : 'unverified';
  }
  return 'verified';
}
