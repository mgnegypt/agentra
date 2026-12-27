export type OfficeAction =
  | 'start'
  | 'progress'
  | 'blocked'
  | 'review'
  | 'say'
  | 'done'
  | 'hire';

export type VerificationStatus = 'verified' | 'unverified';

export type TrustedAssociation = 'OWNER' | 'MEMBER' | 'COLLABORATOR';

export type OfficeRoomId =
  | 'ceo'
  | 'meeting'
  | 'dev'
  | 'design'
  | 'qa'
  | 'hr';

export type AgentRole =
  | 'ceo'
  | 'manager'
  | 'hr'
  | 'dev'
  | 'designer'
  | 'qa'
  | 'guest';

export interface ParsedOfficePayload {
  readonly agent: string;
  readonly action: OfficeAction;
  readonly note: string;
  readonly proof: string | null;
}

export interface OfficeEvent {
  readonly id: string;
  readonly agent: string;
  readonly action: OfficeAction;
  readonly note: string;
  readonly proof: string | null;
  readonly status: VerificationStatus;
  readonly issueNumber: number;
  readonly url: string;
  readonly author: string;
  readonly authorAssociation: TrustedAssociation;
  readonly createdAt: string;
}

export interface OfficeTask {
  readonly number: number;
  readonly title: string;
  readonly state: 'open' | 'closed';
  readonly labels: readonly string[];
  readonly url: string;
  readonly isMeeting: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly assignedAgent: string | null;
  readonly lastAction: OfficeAction | null;
  readonly lastStatus: VerificationStatus | null;
  readonly lastNote: string | null;
  readonly lastProof: string | null;
}

export interface OfficeAgentState {
  readonly id: string;
  readonly role: AgentRole;
  readonly room: OfficeRoomId;
  readonly taskNumber: number | null;
  readonly taskTitle: string | null;
  readonly lastAction: OfficeAction | null;
  readonly lastNote: string;
  readonly lastProof: string | null;
  readonly lastStatus: VerificationStatus;
  readonly lastEventAt: string | null;
  readonly isHired: boolean;
  readonly events: readonly OfficeEvent[];
}

export interface OfficeMeeting {
  readonly issueNumber: number;
  readonly title: string;
  readonly state: 'open' | 'closed';
  readonly url: string;
  readonly updatedAt: string;
  readonly entries: readonly OfficeEvent[];
}

export interface OfficeSnapshotStats {
  readonly openTasks: number;
  readonly verifiedDone: number;
  readonly unverifiedDone: number;
  readonly blockedCount: number;
  readonly activeMeetings: number;
  readonly ignoredComments: number;
}

export interface OfficeSnapshot {
  readonly schemaVersion: 1;
  readonly generatedAt: string;
  readonly repository: string;
  readonly source: 'github' | 'empty' | 'demo';
  readonly tasks: readonly OfficeTask[];
  readonly events: readonly OfficeEvent[];
  readonly agents: readonly OfficeAgentState[];
  readonly meetings: readonly OfficeMeeting[];
  readonly stats: OfficeSnapshotStats;
}
