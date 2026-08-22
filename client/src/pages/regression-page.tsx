import { useMemo, useState } from 'react';
import { ApiErrorPanel } from '../components/api-error-panel';
import { DiffImageView, hasDiffEvidence } from '../components/diff-image-view';
import { ImageField } from '../components/image-field';
import { ResultSummary } from '../components/result-summary';
import { formatProviderName, ProviderIcon } from '../components/provider-icon';
import { runRegression } from '../services/api';
import type { ComparisonResult, ModeConfig, RegressionMode, ReportFormat } from '../types/api';
import { Format } from './current-sprint-page';

const regressionModes: RegressionMode[] = ['pixel', 'text', 'hybrid'];
const reportFormats: ReportFormat[] = ['html', 'pdf', 'json'];

const modeDetails: Record<RegressionMode, { label: string; description: string }> = {
  pixel: {
    label: 'Pixel',
    description: 'Deterministic image comparison using pixel-difference evidence. No AI analysis.',
  },
  text: {
    label: 'Text',
    description: 'AI-assisted semantic review of visible text and UI meaning.',
  },
  hybrid: {
    label: 'Hybrid',
    description: 'Combines deterministic pixel evidence with AI-assisted semantic analysis.',
  },
};

interface RegressionPageProps {
  config: ModeConfig;
  onComparisonComplete?: (result: ComparisonResult) => void;
}

export function RegressionPage({ config, onComparisonComplete }: RegressionPageProps) {
  const enabledModes = useMemo(() => regressionModes.filter((mode) => config.regressionModes[mode]), [config.regressionModes]);
  const enabledFormats = useMemo(() => reportFormats.filter((format) => config.reportFormats[format]), [config.reportFormats]);
  const [baseline, setBaseline] = useState<File>();
  const [current, setCurrent] = useState<File>();
  const [mode, setMode] = useState<RegressionMode>(enabledModes[0] ?? 'pixel');
  const [format, setFormat] = useState<ReportFormat>(enabledFormats[0] ?? 'json');
  const [result, setResult] = useState<ComparisonResult>();
  const [validationError, setValidationError] = useState('');
  const [requestError, setRequestError] = useState<Error>();
  const [loading, setLoading] = useState(false);

  function resetOutcome() {
    setResult(undefined);
    setValidationError('');
    setRequestError(undefined);
  }

  function changeBaseline(next?: File) {
    setBaseline(next);
    resetOutcome();
  }

  function changeCurrent(next?: File) {
    setCurrent(next);
    resetOutcome();
  }

  function changeMode(next: RegressionMode) {
    setMode(next);
    resetOutcome();
  }

  function changeFormat(next: ReportFormat) {
    setFormat(next);
    resetOutcome();
  }

  async function submit() {
    if (loading) return;
    if (!baseline || !current) {
      setValidationError('Choose both baseline and current screenshots.');
      return;
    }
    if (!enabledModes.includes(mode)) {
      setValidationError('Choose an enabled regression mode.');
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
      const completed = await runRegression(baseline, current, mode, format, config.comparisonRequestTimeoutMs);
      setResult(completed);
      onComparisonComplete?.(completed);
    } catch (reason) {
      setRequestError(reason instanceof Error ? reason : new Error('Comparison failed'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main id="main-content" tabIndex={-1}>
      <p className="eyebrow">Baseline versus current</p>
      <p className="page-description">Compare two screenshots using an enabled deterministic, AI-assisted, or combined analysis mode.</p>

      <form aria-busy={loading} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <div className="images">
          <ImageField
            label="Baseline screenshot"
            file={baseline}
            onChange={changeBaseline}
            accept={config.allowedImageMimeTypes.join(',')}
            allowedMimeTypes={config.allowedImageMimeTypes}
            maxSizeBytes={config.maximumFileSizeBytes}
            disabled={loading}
          />
          <ImageField
            label="Current screenshot"
            file={current}
            onChange={changeCurrent}
            accept={config.allowedImageMimeTypes.join(',')}
            allowedMimeTypes={config.allowedImageMimeTypes}
            maxSizeBytes={config.maximumFileSizeBytes}
            disabled={loading}
          />
        </div>

        <fieldset className="mode-selector" disabled={loading || enabledModes.length === 0}>
          <legend>Comparison mode</legend>
          {enabledModes.length === 0 && <p>No regression modes are enabled.</p>}
          <div className="mode-options">
            {enabledModes.map((item) => {
              const details = modeDetails[item];
              const descriptionId = `regression-mode-${item}-description`;
              return (
                <label className="mode-option" key={item}>
                  <input
                    type="radio"
                    name="regression-mode"
                    value={item}
                    checked={mode === item}
                    aria-describedby={descriptionId}
                    onChange={() => changeMode(item)}
                  />
                  <span>
                    <strong>{details.label}</strong>
                    <small id={descriptionId}>{details.description}</small>
                    <ModeSource mode={item} config={config} />
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <Format config={config} value={format} onChange={changeFormat} disabled={loading} />
        <button type="submit" disabled={loading || enabledModes.length === 0 || enabledFormats.length === 0}>
          {loading ? 'Running comparison…' : 'Run Comparison'}
        </button>
      </form>

      {loading && <p className="request-state" role="status">Comparing screenshots…</p>}
      {validationError && <p role="alert">{validationError}</p>}
      {requestError && <ApiErrorPanel error={requestError} onRetry={() => void submit()} retryDisabled={loading} />}
      {result && (
        <>
          <ResultSummary result={result} config={config} />
          {hasDiffEvidence(result) && <DiffImageView result={result} baseline={baseline} current={current} />}
        </>
      )}
    </main>
  );
}

function ModeSource({ mode, config }: { mode: RegressionMode; config: ModeConfig }) {
  const provider = formatProviderName(config.visionProvider.provider);
  if (mode === 'pixel') {
    return <span className="mode-option__source"><span>Engine</span><code>Resemble.js</code></span>;
  }
  return (
    <span className="mode-option__source">
      <span>{mode === 'hybrid' ? 'Engines' : 'Provider'}</span>
      {mode === 'hybrid' && <><code>Resemble.js</code><span aria-hidden="true">+</span></>}
      <ProviderIcon provider={config.visionProvider.provider} />
      <span>{provider}</span>
      <code>{config.visionProvider.model}</code>
    </span>
  );
}
