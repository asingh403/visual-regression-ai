export type CanonicalReport = Record<string, unknown> & { comparisonId: string; workflow: string; status: string; createdAt: string };
export interface ReportIdentity { comparisonId: string; workflow: string; status: string; createdAt: string }
export interface ReportAssets { baseline?: Buffer; current?: Buffer; diff?: Buffer }
export interface ReportRepository { save(report: ReportIdentity, assets?: ReportAssets): void; find(comparisonId: string): CanonicalReport | undefined; findAssets(comparisonId: string): ReportAssets | undefined; }
export class InMemoryReportRepository implements ReportRepository {
  private readonly reports = new Map<string, CanonicalReport>();
  private readonly assets = new Map<string, ReportAssets>();
  save(report: ReportIdentity, assets?: ReportAssets) { this.reports.set(report.comparisonId, report as CanonicalReport); if (assets) this.assets.set(report.comparisonId, assets); }
  find(comparisonId: string) { return this.reports.get(comparisonId); }
  findAssets(comparisonId: string) { return this.assets.get(comparisonId); }
}
