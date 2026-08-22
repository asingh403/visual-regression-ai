import { createCanvas } from 'canvas';
import { describe, expect, it } from 'vitest';
import { ReportService } from '../src/services/reporting/report-service.js';

const report = { comparisonId: 'rg-test', workflow: 'regression', subMode: 'hybrid', status: 'failed', createdAt: '2026-08-21T00:00:00.000Z', score: { overall: 80 }, severitySummary: { critical: 0, high: 1, medium: 0, low: 0, info: 0 }, findings: [{ severity: 'high', category: 'layout', description: 'Button moved' }], thresholds: { overallPass: 90 }, providerMetadata: { visionUsedProvider: 'gemini' } };
const image = (() => { const canvas = createCanvas(4, 4); canvas.getContext('2d').fillRect(0, 0, 4, 4); return canvas.toBuffer('image/png'); })();

describe('report service', () => {
  it('builds standalone HTML with embedded screenshots and severity chart', () => { const html = new ReportService().html(report, { baseline: image, current: image }).toString(); expect(html).toContain('data:image/png;base64,'); expect(html).toContain('Severity pie chart'); expect(html).toContain('Button moved'); });
  it('builds a PDF from the same result and assets', async () => { const pdf = await new ReportService().pdf(report, { baseline: image }); expect(pdf.subarray(0, 4).toString()).toBe('%PDF'); });
  it('ignores an absent optional baseline in Current Sprint HTML and PDF reports', async () => { const currentSprint = { ...report, workflow: 'current-sprint', subMode: undefined }; const service = new ReportService(); const html = service.html(currentSprint, { baseline: undefined, current: image }).toString(); expect(html).toContain('<figcaption>current</figcaption>'); expect(html).not.toContain('<figcaption>baseline</figcaption>'); const pdf = await service.pdf(currentSprint, { baseline: undefined, current: image }); expect(pdf.subarray(0, 4).toString()).toBe('%PDF'); });
  it('keeps JSON machine-readable and free of binary assets', () => { const json = JSON.parse(new ReportService().json(report).toString()); expect(json.comparisonId).toBe('rg-test'); expect(json.baseline).toBeUndefined(); });
});
