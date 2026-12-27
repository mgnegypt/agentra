import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createEmptySnapshot, writeSnapshot } from '../scripts/snapshot.ts';
import type { OfficeSnapshot } from '../src/data/types.ts';

describe('snapshot (phase 1)', () => {
  it('creates a schema-valid empty snapshot with zero fake events', () => {
    const fixedDate = new Date('2026-12-27T10:00:00.000Z');
    const snapshot = createEmptySnapshot('mgnegypt/agentra', fixedDate);

    expect(snapshot).toEqual({
      schemaVersion: 1,
      generatedAt: '2026-12-27T10:00:00.000Z',
      repository: 'mgnegypt/agentra',
      source: 'empty',
      events: [],
    });
  });

  it('writes formatted JSON to disk', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'agentra-snapshot-'));
    const outputPath = path.join(dir, 'public', 'snapshot.json');

    try {
      await writeSnapshot(outputPath);
      const raw = await readFile(outputPath, 'utf8');
      const parsed = JSON.parse(raw) as OfficeSnapshot;

      expect(parsed.schemaVersion).toBe(1);
      expect(parsed.source).toBe('empty');
      expect(parsed.events).toEqual([]);
      expect(Number.isNaN(Date.parse(parsed.generatedAt))).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
