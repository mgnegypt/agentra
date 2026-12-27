import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { OfficeSnapshot } from '../src/data/types.ts';

export function createEmptySnapshot(repository: string, now = new Date()): OfficeSnapshot {
  return {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    repository,
    source: 'empty',
    events: [],
  };
}

export async function writeSnapshot(
  outputPath = path.resolve(process.cwd(), 'public', 'snapshot.json'),
): Promise<OfficeSnapshot> {
  const repository = process.env['GITHUB_REPOSITORY'] ?? 'mgnegypt/agentra';
  const snapshot = createEmptySnapshot(repository);
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  return snapshot;
}

const entryHref = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryHref) {
  await writeSnapshot();
}
