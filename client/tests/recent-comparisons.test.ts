import { describe, expect, it } from 'vitest';
import {
  loadRecentComparisons,
  mergeRecentComparison,
  saveRecentComparisons,
  toRecentComparison,
} from '../src/services/recent-comparisons';
import type { ComparisonResult } from '../src/types/api';

describe('recent comparisons', () => {
  it('projects full results into safe allowlisted session metadata', () => {
    const result: ComparisonResult & { authorizationHeader: string } = {
      comparisonId: 'rg-safe',
      workflow: 'regression',
      subMode: 'hybrid',
      status: 'failed',
      score: { overall: 80, pixelSimilarity: 90 },
      findings: [{ category: 'layout', severity: 'high', description: 'Sensitive finding detail' }],
      pixelDiff: { diffImageUrl: '/api/private-diff' },
      providerMetadata: {
        visionRequestedProvider: 'gemini',
        visionUsedProvider: 'openai',
        visionFallbackUsed: true,
        visionModel: 'configured-model',
      },
      thresholds: { overallPass: 90 },
      createdAt: '2026-08-21T12:00:00.000Z',
      authorizationHeader: 'Bearer secret',
    };

    const serialized = JSON.stringify(toRecentComparison(result));
    expect(serialized).toContain('rg-safe');
    expect(serialized).toContain('openai');
    expect(serialized).not.toContain('Sensitive finding detail');
    expect(serialized).not.toContain('/api/private-diff');
    expect(serialized).not.toContain('configured-model');
    expect(serialized).not.toContain('Bearer secret');
  });

  it('deduplicates by comparison ID and orders records by timestamp newest first', () => {
    const older = recent('same', '2026-08-20T00:00:00.000Z');
    const middle = recent('middle', '2026-08-21T00:00:00.000Z');
    const updated = recent('same', '2026-08-22T00:00:00.000Z');
    expect(mergeRecentComparison([older, middle], updated).map((item) => item.comparisonId)).toEqual(['same', 'middle']);
  });

  it('round-trips valid records and discards corrupted session data', () => {
    const storage = new MemoryStorage();
    saveRecentComparisons([recent('one', '2026-08-21T00:00:00.000Z')], storage);
    expect(loadRecentComparisons(storage).map((item) => item.comparisonId)).toEqual(['one']);

    storage.setItem('visual-regression-recent-comparisons', '{invalid');
    expect(loadRecentComparisons(storage)).toEqual([]);
    expect(storage.length).toBe(0);
  });
});

function recent(comparisonId: string, timestamp: string) {
  return {
    comparisonId,
    workflow: 'regression' as const,
    subMode: 'pixel' as const,
    status: 'passed' as const,
    scoreSummary: { pixelSimilarity: 100 },
    timestamp,
  };
}

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length() { return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) { this.values.set(key, value); }
}
