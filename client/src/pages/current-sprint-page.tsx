import { useMemo, useState } from 'react';
import { ApiErrorPanel } from '../components/api-error-panel';
import { ImageField } from '../components/image-field';
import { ResultSummary } from '../components/result-summary';
import { runNewFeature } from '../services/api';
import type { ComparisonResult, ModeConfig, ReportFormat } from '../types/api';

const reportFormats: ReportFormat[] = ['html', 'pdf', 'json'];

interface CurrentSprintPageProps {
  config: ModeConfig;
  onComparisonComplete?: (result: ComparisonResult) => void;
}

export function CurrentSprintPage({ config, onComparisonComplete }: CurrentSprintPageProps) {
  const enabledFormats = useMemo(() => reportFormats.filter((format) => config.reportFormats[format]), [config.reportFormats]);
  const [file, setFile] = useState<File>();
  const [format, setFormat] = useState<ReportFormat>(enabledFormats[0] ?? 'json');
  const [result, setResult] = useState<ComparisonResult>();
  const [validationError, setValidationError] = useState('');
  const [requestError, setRequestError] = useState<Error>();
  const [loading, setLoading] = useState(false);

  function changeFile(next?: File) {
    setFile(next);
    setResult(undefined);
    setValidationError('');
    setRequestError(undefined);
  }

  async function submit() {
    if (loading) return;
    if (!file) {
      setValidationError('Choose exactly one screenshot.');
      return;
    }
    if (!enabledFormats.includes(format)) {
      setValidationError('No report format is enabled.');
      return;
    }
    setLoading(true);
    setValidationError('');
    setRequestError(undefined);
    try {
      const completed = await runNewFeature(file, format, config.comparisonRequestTimeoutMs);
      setResult(completed);
      onComparisonComplete?.(completed);
    } catch (reason) {
      setRequestError(reason instanceof Error ? reason : new Error('Validation failed'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main id="main-content" tabIndex={-1}>
      <p className="eyebrow">New feature or page</p>
      <p className="page-description">Upload one current screenshot for AI-assisted UI analysis.</p>
      <form aria-busy={loading} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <ImageField
          label="Current screenshot"
          file={file}
          onChange={changeFile}
          accept={config.allowedImageMimeTypes.join(',')}
          allowedMimeTypes={config.allowedImageMimeTypes}
          maxSizeBytes={config.maximumFileSizeBytes}
          disabled={loading}
        />
        <Format config={config} value={format} onChange={setFormat} disabled={loading} />
        <button type="submit" disabled={loading || enabledFormats.length === 0}>{loading ? 'Running validation…' : 'Run Validation'}</button>
      </form>
      {loading && <p className="request-state" role="status">Analyzing screenshot…</p>}
      {validationError && <p role="alert">{validationError}</p>}
      {requestError && <ApiErrorPanel error={requestError} onRetry={() => void submit()} retryDisabled={loading} />}
      {result && <ResultSummary result={result} config={config} heuristicFindings />}
    </main>
  );
}

export function Format({ config, value, onChange, disabled = false }: { config: ModeConfig; value: ReportFormat; onChange: (format: ReportFormat) => void; disabled?: boolean }) {
  const enabled = reportFormats.filter((item) => config.reportFormats[item]);
  return <label>Report format<select value={value} disabled={disabled || enabled.length === 0} onChange={(event) => onChange(event.target.value as ReportFormat)}>{enabled.length === 0 && <option>No formats enabled</option>}{enabled.map((item) => <option value={item} key={item}>{item}</option>)}</select></label>;
}
