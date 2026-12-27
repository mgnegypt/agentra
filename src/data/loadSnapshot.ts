import type { OfficeSnapshot } from './types.ts';

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidStats(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const stats = value as Record<string, unknown>;
  return (
    isFiniteNumber(stats['openTasks']) &&
    isFiniteNumber(stats['verifiedDone']) &&
    isFiniteNumber(stats['unverifiedDone']) &&
    isFiniteNumber(stats['blockedCount']) &&
    isFiniteNumber(stats['activeMeetings']) &&
    isFiniteNumber(stats['ignoredComments'])
  );
}

export function isValidSnapshot(value: unknown): value is OfficeSnapshot {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    record['schemaVersion'] === 1 &&
    typeof record['generatedAt'] === 'string' &&
    typeof record['repository'] === 'string' &&
    (record['source'] === 'github' || record['source'] === 'empty') &&
    Array.isArray(record['tasks']) &&
    Array.isArray(record['events']) &&
    Array.isArray(record['agents']) &&
    Array.isArray(record['meetings']) &&
    isValidStats(record['stats'])
  );
}

export async function loadSnapshot(
  url = './snapshot.json',
  fetchImpl: typeof fetch = fetch,
): Promise<OfficeSnapshot> {
  const response = await fetchImpl(url, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Failed to load snapshot (${String(response.status)})`);
  }
  const data: unknown = await response.json();
  if (!isValidSnapshot(data)) {
    throw new Error('Invalid snapshot schema');
  }
  return data;
}
