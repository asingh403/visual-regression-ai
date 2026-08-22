// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app';
import { getActivityLogs, getHealth, getModes, runNewFeature } from '../src/services/api';
import { ApiClientError } from '../src/services/api-client';
import type { ModeConfig } from '../src/types/api';

vi.mock('../src/services/api', () => ({
  getModes: vi.fn(),
  getHealth: vi.fn(),
  runNewFeature: vi.fn(),
  runRegression: vi.fn(),
  downloadReport: vi.fn(),
  getDiffImage: vi.fn(),
  getActivityLogs: vi.fn(),
}));

const config: ModeConfig = {
  workflows: { currentSprint: true, regression: false },
  regressionModes: { pixel: true, text: false, hybrid: false },
  reportFormats: { html: true, pdf: true, json: true },
  maximumFileSizeBytes: 10_485_760,
  allowedImageMimeTypes: ['image/png'],
  thresholds: { pixelPass: 98, textPass: 95, overallPass: 90 },
  themeModes: ['light', 'dark', 'system'],
  defaultTheme: 'system',
  activityLog: { enabled: true, maxRecords: 10, retentionDays: 7 },
  visionProvider: { provider: 'gemini', model: 'gemini-configured-model' },
  comparisonRequestTimeoutMs: 100_000,
};

describe('application shell', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    const createStorage = (storedValues: Map<string, string>): Storage => ({
      getItem: (key: string) => storedValues.get(key) ?? null,
      setItem: (key: string, value: string) => storedValues.set(key, value),
      removeItem: (key: string) => storedValues.delete(key),
      clear: () => storedValues.clear(),
      key: (index: number) => [...storedValues.keys()][index] ?? null,
      get length() { return storedValues.size; },
    });
    vi.stubGlobal('localStorage', createStorage(values));
    vi.stubGlobal('sessionStorage', createStorage(new Map()));
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
    });
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn().mockReturnValue('blob:preview') });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    vi.mocked(getModes).mockResolvedValue(config);
    vi.mocked(getHealth).mockResolvedValue({ status: 'ok', version: '0.1.0', environment: 'test' });
    vi.mocked(getActivityLogs).mockResolvedValue({ records: [] });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('renders configured navigation and returns home through the brand', async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dashboard' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: 'Current Sprint' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Regression' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Start Current Sprint' })).toBeTruthy();
    expect(screen.getByText('No comparisons have been completed in this session.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Skip to main content' }).getAttribute('href')).toBe('#main-content');
    await waitFor(() => expect(document.activeElement?.id).toBe('main-content'));

    await userEvent.click(screen.getByRole('button', { name: 'Current Sprint' }));
    expect(await screen.findByRole('heading', { name: 'Current Sprint' })).toBeTruthy();
    expect(screen.getByLabelText('Application status').textContent).toContain('Current Sprint');
    expect(screen.getByRole('button', { name: 'Current Sprint' }).getAttribute('aria-current')).toBe('page');
    await waitFor(() => expect(document.activeElement?.id).toBe('main-content'));

    await userEvent.click(screen.getByRole('button', { name: 'Visual Regression Service home' }));
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeTruthy();
    expect(screen.getByLabelText('Application status').textContent).toContain('Dashboard');
  });

  it('opens the dedicated Activity Log view from the icon-only entry', async () => {
    render(<App />);
    const activity = await screen.findByRole('button', { name: 'Activity Log' });
    expect(activity.getAttribute('title')).toBe('Activity Log');
    await userEvent.click(activity);
    expect(await screen.findByRole('heading', { name: 'Activity Log' })).toBeTruthy();
    expect(activity.getAttribute('aria-current')).toBe('page');
    expect(getActivityLogs).toHaveBeenCalledTimes(1);
  });

  it('categorizes a configuration failure and recovers through explicit retry', async () => {
    vi.mocked(getModes)
      .mockRejectedValueOnce(new ApiClientError('Unable to reach the service.', 'network'))
      .mockResolvedValueOnce(config);
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Network error' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeTruthy();
    expect(getModes).toHaveBeenCalledTimes(2);
  });

  it('adds a completed comparison to the dashboard without reloading', async () => {
    vi.mocked(runNewFeature).mockResolvedValue({
      comparisonId: 'rg-session',
      workflow: 'current-sprint',
      status: 'passed',
      score: { textSimilarity: 100 },
      findings: [{ category: 'content', severity: 'info', description: 'Do not persist this finding' }],
      providerMetadata: { visionRequestedProvider: 'gemini', visionUsedProvider: 'gemini', visionFallbackUsed: false, visionModel: 'configured-model' },
      thresholds: {},
      createdAt: '2026-08-21T12:00:00.000Z',
    });
    render(<App />);

    await userEvent.click(await screen.findByRole('button', { name: 'Start Current Sprint' }));
    await userEvent.upload(screen.getByLabelText('Current screenshot'), new File(['image'], 'current.png', { type: 'image/png' }));
    await userEvent.click(screen.getByRole('button', { name: 'Run Validation' }));
    expect(await screen.findByText('rg-session')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Visual Regression Service home' }));
    expect(await screen.findByText('rg-session')).toBeTruthy();
    const stored = sessionStorage.getItem('visual-regression-recent-comparisons') ?? '';
    expect(stored).not.toContain('Do not persist this finding');
    expect(stored).not.toContain('configured-model');
  });
});
