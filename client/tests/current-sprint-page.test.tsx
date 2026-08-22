// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CurrentSprintPage } from '../src/pages/current-sprint-page';
import { runNewFeature } from '../src/services/api';
import { ApiClientError } from '../src/services/api-client';
import type { ComparisonResult, ModeConfig } from '../src/types/api';

vi.mock('../src/services/api', () => ({ runNewFeature: vi.fn(), downloadReport: vi.fn() }));

const config: ModeConfig = {
  workflows: { currentSprint: true, regression: true },
  regressionModes: { pixel: true, text: true, hybrid: true },
  reportFormats: { html: true, pdf: false, json: false },
  maximumFileSizeBytes: 100,
  allowedImageMimeTypes: ['image/png'],
  thresholds: { pixelPass: 98, textPass: 95, overallPass: 90 },
  themeModes: ['light', 'dark', 'system'],
  defaultTheme: 'system',
  activityLog: { enabled: true, maxRecords: 10, retentionDays: 7 },
  visionProvider: { provider: 'gemini', model: 'gemini-configured-model' },
  comparisonRequestTimeoutMs: 100_000,
};

const result: ComparisonResult = {
  comparisonId: 'rg-current',
  workflow: 'current-sprint',
  status: 'failed',
  score: { textSimilarity: 90 },
  findings: [{ category: 'missing-element', severity: 'high', description: 'A control may be missing.' }],
  providerMetadata: { visionRequestedProvider: 'gemini', visionUsedProvider: 'gemini', visionFallbackUsed: false, visionModel: 'configured-model' },
  thresholds: {},
  createdAt: '2026-08-21T12:00:00.000Z',
};

describe('CurrentSprintPage', () => {
  beforeEach(() => {
    vi.mocked(runNewFeature).mockReset();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn().mockReturnValue('blob:preview') });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  });
  afterEach(() => cleanup());

  it('uses enabled configuration, locks duplicate submission, and labels heuristic findings', async () => {
    let finish!: (value: ComparisonResult) => void;
    vi.mocked(runNewFeature).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const onComplete = vi.fn();
    render(<CurrentSprintPage config={config} onComparisonComplete={onComplete} />);

    expect((screen.getByLabelText('Report format') as HTMLSelectElement).value).toBe('html');
    const file = new File(['image'], 'current.png', { type: 'image/png' });
    await userEvent.upload(screen.getByLabelText('Current screenshot'), file);
    await userEvent.click(screen.getByRole('button', { name: 'Run Validation' }));
    expect((screen.getByRole('button', { name: 'Running validation…' }) as HTMLButtonElement).disabled).toBe(true);
    expect(runNewFeature).toHaveBeenCalledWith(file, 'html', 100_000);

    finish(result);
    expect(await screen.findByRole('heading', { name: 'AI-assisted heuristic findings' })).toBeTruthy();
    expect(screen.getByText('Heuristic')).toBeTruthy();
    expect(screen.getByText(/not deterministic evidence/i)).toBeTruthy();
    expect(onComplete).toHaveBeenCalledWith(result);
  });

  it('shows a categorized network error and retries with the selected image', async () => {
    vi.mocked(runNewFeature).mockRejectedValueOnce(new ApiClientError('Unable to reach the service.', 'network')).mockResolvedValueOnce(result);
    render(<CurrentSprintPage config={config} />);
    await userEvent.upload(screen.getByLabelText('Current screenshot'), new File(['image'], 'current.png', { type: 'image/png' }));
    await userEvent.click(screen.getByRole('button', { name: 'Run Validation' }));

    expect(await screen.findByRole('heading', { name: 'Network error' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('rg-current')).toBeTruthy();
    expect(runNewFeature).toHaveBeenCalledTimes(2);
  });

  it('requires one screenshot before submission', async () => {
    render(<CurrentSprintPage config={config} />);
    await userEvent.click(screen.getByRole('button', { name: 'Run Validation' }));
    expect(screen.getByText('Choose exactly one screenshot.')).toBeTruthy();
    expect(runNewFeature).not.toHaveBeenCalled();
  });
});
