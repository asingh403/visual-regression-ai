// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DashboardPage } from '../src/pages/dashboard-page';
import type { ModeConfig } from '../src/types/api';

const config: ModeConfig = {
  workflows: { currentSprint: true, regression: true },
  regressionModes: { pixel: true, text: true, hybrid: true },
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

afterEach(() => cleanup());

describe('DashboardPage', () => {
  it('renders enabled workflows and navigates from their cards', async () => {
    const onNavigate = vi.fn();
    render(<DashboardPage config={config} recentComparisons={[]} onNavigate={onNavigate} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start Regression' }));
    expect(onNavigate).toHaveBeenCalledWith('regression');
    await userEvent.click(screen.getByRole('button', { name: 'Start Current Sprint' }));
    expect(onNavigate).toHaveBeenCalledWith('current');
  });

  it('renders safe recent metadata newest first', () => {
    render(<DashboardPage config={config} onNavigate={vi.fn()} recentComparisons={[
      { comparisonId: 'rg-new', workflow: 'regression', subMode: 'hybrid', status: 'failed', scoreSummary: { overall: 80 }, provider: 'openai', fallbackUsed: true, timestamp: '2026-08-22T00:00:00.000Z' },
      { comparisonId: 'rg-old', workflow: 'regression', subMode: 'pixel', status: 'passed', scoreSummary: { pixelSimilarity: 100 }, timestamp: '2026-08-21T00:00:00.000Z' },
    ]} />);
    const rows = screen.getAllByRole('row');
    expect(screen.getByRole('region', { name: 'Recent comparisons table' }).getAttribute('tabindex')).toBe('0');
    expect(screen.getByText('Recent comparisons stored for this browser session')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Comparison ID' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Result' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Engine' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeTruthy();
    expect(rows[1].textContent).toContain('rg-new');
    expect(rows[1].textContent).toContain('Resemble.js');
    expect(rows[1].textContent).toContain('OpenAI');
    expect(rows[1].textContent).toContain('Fallback');
    expect(rows[1].textContent).not.toContain('openai · fallback');
    expect(screen.getByRole('img', { name: 'OpenAI provider' })).toBeTruthy();
    expect(rows[2].textContent).toContain('rg-old');
    expect(rows[2].textContent).toContain('Resemble.js');
    expect(document.body.textContent).not.toContain('pixelSimilarity');
    expect(document.body.textContent).not.toContain('textSimilarity');
  });
});
