// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RegressionPage } from '../src/pages/regression-page';
import { runRegression } from '../src/services/api';
import { ApiClientError } from '../src/services/api-client';
import type { ComparisonResult, ModeConfig } from '../src/types/api';

vi.mock('../src/services/api', () => ({ runRegression: vi.fn(), downloadReport: vi.fn(), getDiffImage: vi.fn() }));

const config: ModeConfig = {
  workflows: { currentSprint: true, regression: true },
  regressionModes: { pixel: false, text: true, hybrid: true },
  reportFormats: { html: false, pdf: true, json: false },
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
  comparisonId: 'rg-regression',
  workflow: 'regression',
  subMode: 'text',
  status: 'passed',
  score: { textSimilarity: 98 },
  findings: [],
  providerMetadata: {
    visionRequestedProvider: 'configured-primary',
    visionUsedProvider: 'configured-primary',
    visionFallbackUsed: false,
    visionModel: 'configured-model',
  },
  thresholds: { textPass: 95 },
  createdAt: '2026-08-21T12:00:00.000Z',
};

describe('RegressionPage', () => {
  beforeEach(() => {
    vi.mocked(runRegression).mockReset();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn().mockReturnValue('blob:preview') });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  });
  afterEach(() => cleanup());

  it('uses enabled modes and formats, prevents duplicates, preserves previews, and records completion', async () => {
    let finish!: (value: ComparisonResult) => void;
    vi.mocked(runRegression).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const onComplete = vi.fn();
    render(<RegressionPage config={config} onComparisonComplete={onComplete} />);

    expect(screen.queryByRole('radio', { name: /Pixel/ })).toBeNull();
    expect((screen.getByRole('radio', { name: /Text/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/deterministic pixel evidence with AI-assisted semantic analysis/i)).toBeTruthy();
    expect(screen.getAllByText('Gemini')).toHaveLength(2);
    expect(screen.getAllByText('gemini-configured-model')).toHaveLength(2);
    expect(screen.getByText('Resemble.js')).toBeTruthy();
    expect((screen.getByLabelText('Report format') as HTMLSelectElement).value).toBe('pdf');

    const baseline = new File(['base'], 'baseline.png', { type: 'image/png' });
    const current = new File(['now'], 'current.png', { type: 'image/png' });
    await userEvent.upload(screen.getByLabelText('Baseline screenshot'), baseline);
    await userEvent.upload(screen.getByLabelText('Current screenshot'), current);
    await userEvent.click(screen.getByRole('button', { name: 'Run Comparison' }));

    expect((screen.getByRole('button', { name: 'Running comparison…' }) as HTMLButtonElement).disabled).toBe(true);
    expect(runRegression).toHaveBeenCalledWith(baseline, current, 'text', 'pdf', 100_000);

    finish(result);
    expect(await screen.findByText('rg-regression')).toBeTruthy();
    expect(screen.getByText('Submitted mode').parentElement?.textContent).toContain('Text');
    expect(screen.getByAltText('Baseline screenshot preview')).toBeTruthy();
    expect(screen.getByAltText('Current screenshot preview')).toBeTruthy();
    expect(onComplete).toHaveBeenCalledWith(result);
  });

  it('requires both screenshots before submission', async () => {
    render(<RegressionPage config={config} />);
    await userEvent.upload(screen.getByLabelText('Baseline screenshot'), new File(['base'], 'baseline.png', { type: 'image/png' }));
    await userEvent.click(screen.getByRole('button', { name: 'Run Comparison' }));

    expect(screen.getByText('Choose both baseline and current screenshots.')).toBeTruthy();
    expect(runRegression).not.toHaveBeenCalled();
  });

  it('shows categorized timeout feedback and retries with the same inputs', async () => {
    vi.mocked(runRegression)
      .mockRejectedValueOnce(new ApiClientError('The request timed out.', 'timeout'))
      .mockResolvedValueOnce(result);
    render(<RegressionPage config={config} />);
    await userEvent.upload(screen.getByLabelText('Baseline screenshot'), new File(['base'], 'baseline.png', { type: 'image/png' }));
    await userEvent.upload(screen.getByLabelText('Current screenshot'), new File(['now'], 'current.png', { type: 'image/png' }));
    await userEvent.click(screen.getByRole('button', { name: 'Run Comparison' }));

    expect(await screen.findByRole('heading', { name: 'Request timed out' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('rg-regression')).toBeTruthy();
    expect(runRegression).toHaveBeenCalledTimes(2);
  });

  it('cannot submit when every regression mode is disabled', async () => {
    const disabledConfig: ModeConfig = { ...config, regressionModes: { pixel: false, text: false, hybrid: false } };
    render(<RegressionPage config={disabledConfig} />);

    expect(screen.getByText('No regression modes are enabled.')).toBeTruthy();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect((screen.getByRole('button', { name: 'Run Comparison' }) as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(runRegression).not.toHaveBeenCalled());
  });
});
