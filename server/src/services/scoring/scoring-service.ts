import type { AppConfig } from '../../config/env.js';
import type { VisionAnalysis } from '../providers/vision-provider.js';

export class ScoringService {
  constructor(private readonly config: AppConfig) {}

  score(findings: VisionAnalysis['findings'], pixel?: number, text?: number) {
    const severitySummary = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    findings.forEach((finding) => severitySummary[finding.severity]++);
    const penalty = (Object.keys(severitySummary) as Array<keyof typeof severitySummary>)
      .reduce((sum, level) => sum + severitySummary[level] * this.config.scoring[level], 0);
    const values = [pixel, text].filter((value): value is number => value !== undefined);
    const base = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 100;
    const overall = Number(Math.max(0, Math.min(100, base - penalty)).toFixed(2));
    return { overall, severitySummary, status: overall >= this.config.thresholds.overallPass ? 'passed' : 'failed' };
  }
}
