import { useEffect, useRef, useState } from 'react';
import { ApiErrorPanel } from '../components/api-error-panel';
import { formatProviderName } from '../components/provider-icon';
import { getActivityLogs } from '../services/api';
import type { ActivityLogFilters, ActivityRecord, ActivityStatus, RegressionMode } from '../types/api';

interface ActivityLogPageProps {
  enabled: boolean;
}

type PageState =
  | { status: 'initial' }
  | { status: 'loading' }
  | { status: 'success'; records: ActivityRecord[] }
  | { status: 'error'; error: Error };

export function ActivityLogPage({ enabled }: ActivityLogPageProps) {
  const [comparisonId, setComparisonId] = useState('');
  const [status, setStatus] = useState<ActivityStatus | ''>('');
  const [provider, setProvider] = useState('');
  const [subMode, setSubMode] = useState<RegressionMode | ''>('');
  const [appliedFilters, setAppliedFilters] = useState<ActivityLogFilters>({});
  const [state, setState] = useState<PageState>({ status: 'initial' });
  const requestSequence = useRef(0);
  const activeController = useRef<AbortController | undefined>(undefined);

  function load(filters: ActivityLogFilters) {
    const sequence = ++requestSequence.current;
    activeController.current?.abort();
    const controller = new AbortController();
    activeController.current = controller;
    setAppliedFilters(filters);
    setState({ status: 'loading' });
    void fetchRecords();

    async function fetchRecords() {
      try {
        const response = await getActivityLogs(filters, controller.signal);
        if (sequence === requestSequence.current) setState({ status: 'success', records: response.records });
      } catch (reason) {
        if (sequence !== requestSequence.current) return;
        setState({ status: 'error', error: reason instanceof Error ? reason : new Error('Unable to load activity records.') });
      }
    }
  }

  useEffect(() => {
    if (enabled) load({});
    return () => {
      requestSequence.current += 1;
      activeController.current?.abort();
    };
  }, [enabled]);

  if (!enabled) {
    return <main id="main-content" className="activity-page" tabIndex={-1}><h2>Activity Log Not Enabled</h2></main>;
  }

  function applyFilters() {
    load({
      comparisonId: comparisonId.trim() || undefined,
      status: status || undefined,
      provider: provider.trim() || undefined,
      subMode: subMode || undefined,
    });
  }

  function clearFilters() {
    setComparisonId('');
    setStatus('');
    setProvider('');
    setSubMode('');
    load({});
  }

  return (
    <main id="main-content" className="activity-page" tabIndex={-1}>
      <p className="eyebrow">Retained user audit trail</p>
      <div className="section-heading activity-heading">
        <div>
          <p>Review retained comparison, artifact, and report activity.</p>
        </div>
        <button type="button" className="secondary-button" disabled={state.status === 'loading'} onClick={() => load(appliedFilters)}>Refresh</button>
      </div>

      <form className="activity-filters" aria-busy={state.status === 'loading'} onSubmit={(event) => { event.preventDefault(); applyFilters(); }}>
        <label>Comparison ID<input value={comparisonId} onChange={(event) => setComparisonId(event.target.value)} /></label>
        <label>Status<select value={status} onChange={(event) => setStatus(event.target.value as ActivityStatus | '')}><option value="">All statuses</option><option value="succeeded">Succeeded</option><option value="failed">Failed</option></select></label>
        <label>Provider<input value={provider} onChange={(event) => setProvider(event.target.value)} /></label>
        <label>Sub-mode<select value={subMode} onChange={(event) => setSubMode(event.target.value as RegressionMode | '')}><option value="">All sub-modes</option><option value="pixel">Pixel</option><option value="text">Text</option><option value="hybrid">Hybrid</option></select></label>
        <div className="filter-actions">
          <button type="submit" disabled={state.status === 'loading'}>Apply filters</button>
          <button type="button" className="secondary-button" disabled={state.status === 'loading'} onClick={clearFilters}>Clear filters</button>
        </div>
      </form>

      {(state.status === 'initial' || state.status === 'loading') && <p className="request-state" role="status">Loading activity records…</p>}
      {state.status === 'error' && <ApiErrorPanel error={state.error} onRetry={() => load(appliedFilters)} />}
      {state.status === 'success' && state.records.length === 0 && <p className="empty-state">No activity records found.</p>}
      {state.status === 'success' && state.records.length > 0 && <ActivityTable records={state.records} />}
    </main>
  );
}

function ActivityTable({ records }: { records: ActivityRecord[] }) {
  return (
    <div className="table-wrap activity-table" role="region" aria-label="User activity records table" tabIndex={0}>
      <table>
        <caption className="visually-hidden">Retained user activity records in reverse chronological order</caption>
        <thead><tr><th>Time</th><th>Request ID</th><th>Comparison ID</th><th>Workflow/Mode</th><th>Sub-mode</th><th>Provider</th><th>Fallback</th><th>Status</th><th>Duration</th><th>Details</th></tr></thead>
        <tbody>
          {records.map((record, index) => (
            <tr key={`${record.requestId}-${record.timestamp}-${index}`}>
              <td><time className="code-value" dateTime={record.timestamp}>{record.timestamp}</time></td>
              <td className="activity-identifier">{record.requestId}</td>
              <td className="activity-identifier">{record.comparisonId ?? '—'}</td>
              <td>{record.workflow ?? '—'}</td>
              <td>{record.subMode ?? '—'}</td>
              <td>{providerName(record.providerUsed ?? record.primaryProvider)}</td>
              <td>{record.fallbackUsed === undefined ? '—' : record.fallbackUsed ? 'Yes' : 'No'}</td>
              <td><span className={`activity-status activity-status-${record.status}`}>{record.status}</span></td>
              <td>{record.durationMs} ms</td>
              <td><ActivityDetails record={record} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function providerName(provider?: string): string {
  return provider ? formatProviderName(provider) : '—';
}

function ActivityDetails({ record }: { record: ActivityRecord }) {
  return (
    <details>
      <summary>View details</summary>
      <dl className="activity-details">
        <div><dt>HTTP request</dt><dd>{record.method} {record.endpoint}</dd></div>
        <div><dt>HTTP status</dt><dd>{record.httpStatus}</dd></div>
        {record.baselineFileName && <div><dt>Baseline file</dt><dd>{record.baselineFileName}</dd></div>}
        {record.currentFileName && <div><dt>Current file</dt><dd>{record.currentFileName}</dd></div>}
        {record.primaryProvider && <div><dt>Primary provider</dt><dd>{record.primaryProvider}</dd></div>}
        {record.errorCode && <div><dt>Error code</dt><dd>{record.errorCode}</dd></div>}
      </dl>
    </details>
  );
}
