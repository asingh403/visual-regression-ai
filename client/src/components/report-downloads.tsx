import { useEffect, useRef, useState } from 'react';
import { downloadReport } from '../services/api';
import type { ModeConfig, ReportFormat } from '../types/api';

const reportFormats: ReportFormat[] = ['html', 'pdf', 'json'];

type DownloadState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success' }
  | { status: 'error'; message: string };

type DownloadStates = Record<ReportFormat, DownloadState>;

const initialStates = (): DownloadStates => ({
  html: { status: 'idle' },
  pdf: { status: 'idle' },
  json: { status: 'idle' },
});

interface ReportDownloadsProps {
  comparisonId: string;
  reportFormats: ModeConfig['reportFormats'];
}

export function ReportDownloads({ comparisonId, reportFormats: enabledFormats }: ReportDownloadsProps) {
  const [states, setStates] = useState<DownloadStates>(initialStates);
  const inFlight = useRef(new Set<ReportFormat>());
  const mounted = useRef(true);
  const enabled = reportFormats.filter((format) => enabledFormats[format]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function startDownload(format: ReportFormat) {
    if (!enabledFormats[format] || inFlight.current.has(format)) return;
    inFlight.current.add(format);
    setStates((current) => ({ ...current, [format]: { status: 'loading' } }));
    try {
      await downloadReport(comparisonId, format);
      if (mounted.current) setStates((current) => ({ ...current, [format]: { status: 'success' } }));
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Download failed.';
      if (mounted.current) setStates((current) => ({ ...current, [format]: { status: 'error', message } }));
    } finally {
      inFlight.current.delete(format);
    }
  }

  return (
    <section className="report-downloads" aria-labelledby="report-downloads-heading">
      <h3 id="report-downloads-heading" className="report-downloads__heading">
        <svg className="report-downloads__icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 3.75h8.5L18 7.25v13H6z" />
          <path d="M14.5 3.75v3.5H18M9 11h6M9 14.5h6M9 18h4" />
        </svg>
        Reports
      </h3>
      {enabled.length === 0 ? (
        <p className="empty-detail">No report formats are enabled.</p>
      ) : (
        <div className="report-download-grid">
          {enabled.map((format) => {
            const state = states[format];
            const label = format.toUpperCase();
            return (
              <article className="report-download" key={format}>
                <div><strong>{label}</strong><small>{reportDescription(format)}</small></div>
                <button
                  type="button"
                  disabled={state.status === 'loading'}
                  onClick={() => void startDownload(format)}
                >
                  {state.status === 'loading' ? `Downloading ${label}…` : `Download ${label}`}
                </button>
                {state.status === 'success' && <p className="download-success" role="status">{label} report downloaded.</p>}
                {state.status === 'error' && <p className="download-error" role="alert">{label} download failed: {state.message}</p>}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function reportDescription(format: ReportFormat): string {
  if (format === 'html') return 'Browser-readable report';
  if (format === 'pdf') return 'Portable document';
  return 'Structured result data';
}
