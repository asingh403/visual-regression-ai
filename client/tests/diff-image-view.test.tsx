// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiffImageView, hasDiffEvidence } from '../src/components/diff-image-view';
import { getDiffImage } from '../src/services/api';
import { ApiClientError } from '../src/services/api-client';
import type { ComparisonResult } from '../src/types/api';

vi.mock('../src/services/api', () => ({ getDiffImage: vi.fn() }));

const pixelResult: ComparisonResult = {
  comparisonId: 'rg-diff',
  workflow: 'regression',
  subMode: 'pixel',
  status: 'failed',
  score: { pixelSimilarity: 90 },
  findings: [],
  pixelDiff: { diffImageUrl: '/api/v1/reports/rg-diff/diff-image' },
  thresholds: { pixelPass: 98 },
  createdAt: '2026-08-21T00:00:00.000Z',
};

describe('DiffImageView', () => {
  beforeEach(() => {
    vi.mocked(getDiffImage).mockReset();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn((value: Blob) => value instanceof File ? `blob:${value.name}` : 'blob:generated-diff'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  });
  afterEach(() => cleanup());

  it('shows baseline, current, and loaded diff images and revokes every object URL', async () => {
    vi.mocked(getDiffImage).mockResolvedValue(new Blob(['diff'], { type: 'image/png' }));
    const baseline = new File(['base'], 'baseline.png', { type: 'image/png' });
    const current = new File(['now'], 'current.png', { type: 'image/png' });
    const view = render(<DiffImageView result={pixelResult} baseline={baseline} current={current} />);

    expect(screen.getByText('Loading diff image…')).toBeTruthy();
    expect(await screen.findByAltText('Baseline screenshot used for comparison')).toBeTruthy();
    expect(screen.getByAltText('Current screenshot used for comparison')).toBeTruthy();
    expect(await screen.findByAltText('Generated visual difference between baseline and current screenshots')).toBeTruthy();
    expect(getDiffImage).toHaveBeenCalledWith('rg-diff', expect.any(AbortSignal));

    view.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:baseline.png');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:current.png');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:generated-diff');
  });

  it('renders a dedicated unavailable state for a missing diff', async () => {
    vi.mocked(getDiffImage).mockRejectedValue(new ApiClientError('Diff is missing.', 'validation', 404, 'REPORT_NOT_FOUND'));
    render(<DiffImageView result={pixelResult} />);

    expect(await screen.findByText('Diff image unavailable.')).toBeTruthy();
    expect(screen.queryByAltText('Generated visual difference between baseline and current screenshots')).toBeNull();
  });

  it('categorizes request errors and retries without losing local previews', async () => {
    vi.mocked(getDiffImage)
      .mockRejectedValueOnce(new ApiClientError('Unable to reach the service.', 'network'))
      .mockResolvedValueOnce(new Blob(['diff'], { type: 'image/png' }));
    const baseline = new File(['base'], 'baseline.png', { type: 'image/png' });
    const current = new File(['now'], 'current.png', { type: 'image/png' });
    render(<DiffImageView result={pixelResult} baseline={baseline} current={current} />);

    expect(await screen.findByRole('heading', { name: 'Network error' })).toBeTruthy();
    expect(screen.getByAltText('Baseline screenshot used for comparison')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByAltText('Generated visual difference between baseline and current screenshots')).toBeTruthy();
    expect(getDiffImage).toHaveBeenCalledTimes(2);
  });

  it.each([
    [new ApiClientError('The request timed out.', 'timeout'), 'Request timed out'],
    [new ApiClientError('Diff service failed.', 'backend', 503), 'Service error'],
  ])('renders the expected categorized error state for %s', async (error, heading) => {
    vi.mocked(getDiffImage).mockRejectedValue(error);
    render(<DiffImageView result={pixelResult} />);

    expect(await screen.findByRole('heading', { name: heading })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('marks only Pixel and Hybrid results with a returned diff URL as eligible', () => {
    expect(hasDiffEvidence(pixelResult)).toBe(true);
    expect(hasDiffEvidence({ ...pixelResult, subMode: 'hybrid' })).toBe(true);
    expect(hasDiffEvidence({ ...pixelResult, subMode: 'text' })).toBe(false);
    expect(hasDiffEvidence({ ...pixelResult, workflow: 'current-sprint', subMode: undefined })).toBe(false);
    expect(hasDiffEvidence({ ...pixelResult, pixelDiff: undefined })).toBe(false);
  });
});
