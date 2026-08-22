// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReportDownloads } from '../src/components/report-downloads';
import { downloadReport } from '../src/services/api';

vi.mock('../src/services/api', () => ({ downloadReport: vi.fn() }));

describe('ReportDownloads', () => {
  beforeEach(() => vi.mocked(downloadReport).mockReset());
  afterEach(() => cleanup());

  it('renders enabled formats and maintains independent loading states', async () => {
    let finishPdf!: () => void;
    vi.mocked(downloadReport).mockImplementation((_comparisonId, format) => {
      if (format === 'pdf') return new Promise<void>((resolve) => { finishPdf = resolve; });
      return Promise.resolve();
    });
    render(<ReportDownloads comparisonId="rg-report" reportFormats={{ html: true, pdf: true, json: false }} />);

    const heading = screen.getByRole('heading', { name: 'Reports' });
    expect(heading.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Download JSON' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    const loadingPdf = screen.getByRole('button', { name: 'Downloading PDF…' }) as HTMLButtonElement;
    expect(loadingPdf.disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Download HTML' }) as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(loadingPdf);
    expect(downloadReport).toHaveBeenCalledTimes(1);
    finishPdf();
    expect(await screen.findByText('PDF report downloaded.')).toBeTruthy();
  });

  it('shows an isolated error and allows that format to be retried', async () => {
    vi.mocked(downloadReport)
      .mockRejectedValueOnce(new Error('Report is no longer available.'))
      .mockResolvedValueOnce();
    render(<ReportDownloads comparisonId="rg-report" reportFormats={{ html: false, pdf: false, json: true }} />);

    await userEvent.click(screen.getByRole('button', { name: 'Download JSON' }));
    expect(await screen.findByText('JSON download failed: Report is no longer available.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download JSON' })).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Download JSON' }));
    expect(await screen.findByText('JSON report downloaded.')).toBeTruthy();
    expect(downloadReport).toHaveBeenCalledTimes(2);
  });

  it('renders a safe empty state when no formats are enabled', () => {
    render(<ReportDownloads comparisonId="rg-report" reportFormats={{ html: false, pdf: false, json: false }} />);
    expect(screen.getByText('No report formats are enabled.')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
