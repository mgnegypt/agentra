export type OfficeAction =
  | 'start'
  | 'progress'
  | 'blocked'
  | 'review'
  | 'say'
  | 'done'
  | 'hire';

export type VerificationStatus = 'verified' | 'unverified';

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
  readonly authorAssociation: string;
  readonly createdAt: string;
}

export interface OfficeSnapshot {
  readonly schemaVersion: 1;
  readonly generatedAt: string;
  readonly repository: string;
  readonly source: 'github' | 'empty';
  readonly events: readonly OfficeEvent[];
}
