// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivityLogPage } from '../src/pages/activity-log-page';
import { getActivityLogs } from '../src/services/api';
import type { ActivityRecord } from '../src/types/api';

vi.mock('../src/services/api', () => ({ getActivityLogs: vi.fn() }));

const newest: ActivityRecord = {
  timestamp: '2026-08-21T12:00:00.000Z',
  requestId: 'req-newest',
  comparisonId: 'rg-newest',
  method: 'POST',
  endpoint: '/api/v1/comparisons/regression',
  workflow: 'regression',
  subMode: 'hybrid',
  baselineFileName: 'baseline.png',
  currentFileName: 'current.png',
  primaryProvider: 'gemini',
  providerUsed: 'openai',
  fallbackUsed: true,
  status: 'failed',
  httpStatus: 502,
  durationMs: 321,
  errorCode: 'VISION_PROVIDER_ERROR',
};

const older: ActivityRecord = {
  timestamp: '2026-08-21T11:00:00.000Z',
  requestId: 'req-older',
  method: 'GET',
  endpoint: '/api/v1/reports/rg-older/download?format=pdf',
  workflow: 'regression',
  subMode: 'pixel',
  status: 'succeeded',
  httpStatus: 200,
  durationMs: 12,
};

describe('ActivityLogPage', () => {
  beforeEach(() => vi.mocked(getActivityLogs).mockReset());
  afterEach(() => cleanup());

  it('shows the exact disabled state and does not fetch records', () => {
    render(<ActivityLogPage enabled={false} />);
    expect(screen.getByRole('heading', { name: 'Activity Log Not Enabled' })).toBeTruthy();
    expect(getActivityLogs).not.toHaveBeenCalled();
  });

  it('shows loading then preserves newest-first API order with expandable safe details', async () => {
    let finish!: (value: { records: ActivityRecord[] }) => void;
    vi.mocked(getActivityLogs).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    render(<ActivityLogPage enabled />);
    expect(screen.getByText('Loading activity records…')).toBeTruthy();
    finish({ records: [newest, older] });

    const rows = await screen.findAllByRole('row');
    const tableRegion = screen.getByRole('region', { name: 'User activity records table' });
    expect(tableRegion.getAttribute('tabindex')).toBe('0');
    expect(screen.getByText('Retained user activity records in reverse chronological order')).toBeTruthy();
    expect(rows[1].textContent).toContain('req-newest');
    expect(rows[1].textContent).toContain('OpenAI');
    expect(rows[1].textContent).toContain('Yes');
    expect(rows[2].textContent).toContain('req-older');
    expect(getActivityLogs).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getAllByText('View details')[0]);
    expect(screen.getByText('baseline.png')).toBeTruthy();
    expect(screen.getByText('current.png')).toBeTruthy();
    expect(screen.getByText('VISION_PROVIDER_ERROR')).toBeTruthy();
    expect(screen.getByText('POST /api/v1/comparisons/regression')).toBeTruthy();
  });

  it('sends filters to the API, refreshes manually, and clears to the unfiltered query', async () => {
    vi.mocked(getActivityLogs).mockResolvedValue({ records: [] });
    render(<ActivityLogPage enabled />);
    expect(await screen.findByText('No activity records found.')).toBeTruthy();

    await userEvent.type(screen.getByLabelText('Comparison ID'), ' newest ');
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'failed');
    await userEvent.type(screen.getByLabelText('Provider'), ' openai ');
    await userEvent.selectOptions(screen.getByLabelText('Sub-mode'), 'hybrid');
    await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() => expect(getActivityLogs).toHaveBeenLastCalledWith({ comparisonId: 'newest', status: 'failed', provider: 'openai', subMode: 'hybrid' }, expect.any(AbortSignal)));

    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(getActivityLogs).toHaveBeenCalledTimes(3));
    expect(getActivityLogs).toHaveBeenLastCalledWith({ comparisonId: 'newest', status: 'failed', provider: 'openai', subMode: 'hybrid' }, expect.any(AbortSignal));

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(getActivityLogs).toHaveBeenLastCalledWith({}, expect.any(AbortSignal)));
    expect((screen.getByLabelText('Comparison ID') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Status') as HTMLSelectElement).value).toBe('');
  });
});
