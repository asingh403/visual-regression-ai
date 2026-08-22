export type ActivityStatus = "succeeded" | "failed";
export interface ActivityRecord {
  timestamp: string;
  requestId: string;
  comparisonId?: string;
  method: string;
  endpoint: string;
  workflow?: string;
  subMode?: string;
  baselineFileName?: string;
  currentFileName?: string;
  primaryProvider?: string;
  providerUsed?: string;
  fallbackUsed?: boolean;
  status: ActivityStatus;
  httpStatus: number;
  durationMs: number;
  errorCode?: string;
}
export interface ActivityLogRepository {
  append(record: ActivityRecord): void;
  list(
    filters: Partial<
      Pick<
        ActivityRecord,
        "comparisonId" | "status" | "providerUsed" | "subMode"
      >
    >,
  ): ActivityRecord[];
}
export class InMemoryActivityLogRepository implements ActivityLogRepository {
  private records: ActivityRecord[] = [];
  private readonly retentionMs: number;

  constructor(
    private readonly maxRecords: number,
    retentionDays: number,
    private readonly now: () => number = Date.now,
  ) {
    this.retentionMs = retentionDays * 24 * 60 * 60 * 1000;
  }

  append(record: ActivityRecord): void {
    this.records = [record, ...this.records];
    this.applyRetention();
  }

  list(
    filters: Partial<
      Pick<
        ActivityRecord,
        "comparisonId" | "status" | "providerUsed" | "subMode"
      >
    >,
  ): ActivityRecord[] {
    this.applyRetention();
    const comparisonIdQuery = filters.comparisonId?.trim().toLocaleLowerCase();
    return this.records.filter(
      (record) =>
        (!comparisonIdQuery ||
          record.comparisonId
            ?.toLocaleLowerCase()
            .includes(comparisonIdQuery)) &&
        (!filters.status || record.status === filters.status) &&
        (!filters.providerUsed ||
          record.providerUsed === filters.providerUsed) &&
        (!filters.subMode || record.subMode === filters.subMode),
    );
  }

  private applyRetention(): void {
    const cutoff = this.now() - this.retentionMs;
    this.records = this.records
      .filter((record) => {
        const timestamp = Date.parse(record.timestamp);
        return Number.isFinite(timestamp) && timestamp >= cutoff;
      })
      .sort(
        (left, right) =>
          Date.parse(right.timestamp) - Date.parse(left.timestamp),
      )
      .slice(0, this.maxRecords);
  }
}
export class ActivityLogService {
  constructor(
    private readonly enabled: boolean,
    private readonly repository: ActivityLogRepository,
  ) {}
  record(record: ActivityRecord) {
    if (this.enabled) this.repository.append(record);
  }
  list(filters: Parameters<ActivityLogRepository["list"]>[0]) {
    return this.repository.list(filters);
  }
}
