import type { OfficeSnapshot } from './types.ts';

export function isValidSnapshot(value: unknown): value is OfficeSnapshot {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    record['schemaVersion'] === 1 &&
    typeof record['generatedAt'] === 'string' &&
    typeof record['repository'] === 'string' &&
    (record['source'] === 'github' || record['source'] === 'empty' || record['source'] === 'demo') &&
    Array.isArray(record['tasks']) &&
    Array.isArray(record['events']) &&
    Array.isArray(record['agents']) &&
    Array.isArray(record['meetings']) &&
    typeof record['stats'] === 'object' &&
    record['stats'] !== null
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
