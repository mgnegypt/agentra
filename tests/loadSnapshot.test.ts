import { describe, expect, it } from 'vitest';
import { isValidSnapshot, loadSnapshot } from '../src/data/loadSnapshot.ts';
import { createEmptySnapshot } from '../scripts/snapshot.ts';

describe('loadSnapshot', () => {
  it('validates schema-compliant snapshots', () => {
    const valid = createEmptySnapshot('mgnegypt/agentra', new Date('2026-12-27T10:00:00Z'));
    expect(isValidSnapshot(valid)).toBe(true);
    expect(isValidSnapshot({})).toBe(false);
    expect(isValidSnapshot(null)).toBe(false);
    expect(isValidSnapshot({ ...valid, schemaVersion: 2 })).toBe(false);
  });

  it('loads snapshot.json with no-store cache', async () => {
    const expected = createEmptySnapshot('mgnegypt/agentra', new Date('2026-12-27T10:00:00Z'));
    const mockFetch: typeof fetch = (url, init) => {
      expect(url).toBe('./snapshot.json');
      expect(init?.cache).toBe('no-store');
      return Promise.resolve(
        new Response(JSON.stringify(expected), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    };

    const result = await loadSnapshot('./snapshot.json', mockFetch);
    expect(result).toEqual(expected);
  });

  it('throws on non-ok HTTP status or invalid payload', async () => {
    const failFetch: typeof fetch = () =>
      Promise.resolve(new Response('not found', { status: 404 }));
    await expect(loadSnapshot('./snapshot.json', failFetch)).rejects.toThrow('404');

    const badJsonFetch: typeof fetch = () =>
      Promise.resolve(new Response(JSON.stringify({ nope: true }), { status: 200 }));
    await expect(loadSnapshot('./snapshot.json', badJsonFetch)).rejects.toThrow('Invalid snapshot');
  });
});
