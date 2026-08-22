import { activityLogResponseSchema, comparisonResultSchema, healthStatusSchema, modeConfigSchema } from '../types/api';
import type { ActivityLogFilters, RegressionMode, ReportFormat } from '../types/api';
import { requestBlob, requestJson } from './api-client';

const PIXEL_COMPARISON_TIMEOUT_MS = 90_000;

export const getModes = () => requestJson('/api/v1/config/modes', modeConfigSchema);
export const getHealth = () => requestJson('/api/v1/health', healthStatusSchema);

export function getActivityLogs(filters: ActivityLogFilters = {}, signal?: AbortSignal) {
  const query = new URLSearchParams();
  if (filters.comparisonId) query.set('comparisonId', filters.comparisonId);
  if (filters.status) query.set('status', filters.status);
  if (filters.provider) query.set('provider', filters.provider);
  if (filters.subMode) query.set('subMode', filters.subMode);
  const suffix = query.size ? `?${query.toString()}` : '';
  return requestJson(`/api/v1/activity-logs${suffix}`, activityLogResponseSchema, { signal });
}

export async function runRegression(
  baseline: File,
  current: File,
  subMode: RegressionMode,
  reportFormat: ReportFormat,
  comparisonRequestTimeoutMs: number,
) {
  const form = new FormData();
  form.append('baselineImage', baseline);
  form.append('currentImage', current);
  form.append('subMode', subMode);
  form.append('reportFormat', reportFormat);
  return requestJson('/api/v1/comparisons/regression', comparisonResultSchema, {
    method: 'POST',
    body: form,
    timeoutMs: subMode === 'pixel' ? PIXEL_COMPARISON_TIMEOUT_MS : comparisonRequestTimeoutMs,
  });
}

export async function runNewFeature(current: File, reportFormat: ReportFormat, comparisonRequestTimeoutMs: number) {
  const form = new FormData();
  form.append('currentImage', current);
  form.append('reportFormat', reportFormat);
  return requestJson('/api/v1/comparisons/new-feature', comparisonResultSchema, {
    method: 'POST',
    body: form,
    timeoutMs: comparisonRequestTimeoutMs,
  });
}

export async function getDiffImage(comparisonId: string, signal?: AbortSignal): Promise<Blob> {
  const url = `/api/v1/reports/${encodeURIComponent(comparisonId)}/diff-image`;
  const response = await requestBlob(url, { signal });
  return response.blob;
}

export async function downloadReport(comparisonId: string, format: ReportFormat): Promise<void> {
  const url = `/api/v1/reports/${encodeURIComponent(comparisonId)}/download?format=${format}`;
  const { blob, fileName } = await requestBlob(url);
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName ?? `${comparisonId}.${format}`;
    anchor.click();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
