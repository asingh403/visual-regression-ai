import { useCallback, useState } from 'react';
import type { ComparisonResult } from '../types/api';
import {
  loadRecentComparisons,
  mergeRecentComparison,
  saveRecentComparisons,
  toRecentComparison,
  type RecentComparison,
} from '../services/recent-comparisons';

export function useRecentComparisons() {
  const [records, setRecords] = useState<RecentComparison[]>(loadRecentComparisons);

  const addComparison = useCallback((result: ComparisonResult) => {
    setRecords((current) => {
      const next = mergeRecentComparison(current, toRecentComparison(result));
      saveRecentComparisons(next);
      return next;
    });
  }, []);

  return { records, addComparison };
}
