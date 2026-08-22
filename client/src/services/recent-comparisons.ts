import { z } from 'zod';
import type { ComparisonResult } from '../types/api';

const storageKey = 'visual-regression-recent-comparisons';

export const recentComparisonSchema = z.object({
  comparisonId: z.string().min(1),
  workflow: z.enum(['current-sprint', 'regression']),
  subMode: z.enum(['pixel', 'text', 'hybrid']).optional(),
  status: z.enum(['passed', 'failed']),
  scoreSummary: z.record(z.number()),
  provider: z.string().min(1).optional(),
  fallbackUsed: z.boolean().optional(),
  timestamp: z.string().datetime(),
});

const recentComparisonsSchema = z.array(recentComparisonSchema);
export type RecentComparison = z.infer<typeof recentComparisonSchema>;

export function toRecentComparison(result: ComparisonResult): RecentComparison {
  return {
    comparisonId: result.comparisonId,
    workflow: result.workflow,
    subMode: result.subMode,
    status: result.status,
    scoreSummary: { ...result.score },
    provider: result.providerMetadata?.visionUsedProvider,
    fallbackUsed: result.providerMetadata?.visionFallbackUsed,
    timestamp: result.createdAt,
  };
}

export function mergeRecentComparison(current: RecentComparison[], next: RecentComparison): RecentComparison[] {
  return [next, ...current.filter((item) => item.comparisonId !== next.comparisonId)]
    .sort((left, right) => Date.parse(right.timestamp) - Date.parse(left.timestamp));
}

export function loadRecentComparisons(storage = getSessionStorage()): RecentComparison[] {
  if (!storage) return [];
  try {
    const value = storage.getItem(storageKey);
    if (!value) return [];
    const parsed = recentComparisonsSchema.safeParse(JSON.parse(value));
    if (parsed.success) return parsed.data.sort((left, right) => Date.parse(right.timestamp) - Date.parse(left.timestamp));
    storage.removeItem(storageKey);
  } catch {
    try { storage.removeItem(storageKey); } catch { /* Storage may be unavailable. */ }
  }
  return [];
}

export function saveRecentComparisons(records: RecentComparison[], storage = getSessionStorage()): void {
  if (!storage) return;
  try { storage.setItem(storageKey, JSON.stringify(records)); } catch { /* Keep in-memory state when storage is unavailable. */ }
}

function getSessionStorage(): Storage | undefined {
  try { return globalThis.sessionStorage; } catch { return undefined; }
}
