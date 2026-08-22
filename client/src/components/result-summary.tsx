import { useMemo } from 'react';
import type { ComparisonResult, ModeConfig } from '../types/api';
import { formatProviderName, ProviderIcon } from './provider-icon';
import { ReportDownloads } from './report-downloads';

const severities = ['critical', 'high', 'medium', 'low', 'info'] as const;
interface ResultSummaryProps {
  result: ComparisonResult;
  config: ModeConfig;
  heuristicFindings?: boolean;
}

export function ResultSummary({ result, config, heuristicFindings = false }: ResultSummaryProps) {
  const scoreEntries = Object.entries(result.score);
  const isPixel = result.workflow === 'regression' && result.subMode === 'pixel';
  const isHybrid = result.workflow === 'regression' && result.subMode === 'hybrid';
  const usesVision = result.workflow === 'current-sprint' || result.subMode === 'text' || isHybrid;
  const counts = useMemo(
    () => Object.fromEntries(severities.map((severity) => [severity, result.findings?.filter((finding) => finding.severity === severity).length ?? 0])),
    [result.findings],
  );

  return (
    <section className="result" aria-live="polite">
      <div className="result-heading">
        <div className="result-heading__title">
          <h2>Comparison result</h2>
          {!isHybrid && isPixel && <span className="result-engine-label">Engine: Resemble.js</span>}
          {!isHybrid && usesVision && <PoweredBy metadata={result.providerMetadata} />}
        </div>
        <span className={`status status-${result.status}`}>{result.status}</span>
      </div>

      <dl className="result-metadata">
        <div><dt>Comparison ID</dt><dd className="comparison-id">{result.comparisonId}</dd></div>
        <div><dt>Workflow</dt><dd>{result.workflow === 'current-sprint' ? 'Current Sprint' : 'Regression'}</dd></div>
        {result.subMode && <div><dt>Submitted mode</dt><dd>{humanize(result.subMode)}</dd></div>}
        <div><dt>Timestamp</dt><dd><time dateTime={result.createdAt}>{result.createdAt}</time></dd></div>
      </dl>

      {isHybrid ? (
        <HybridSources result={result} />
      ) : (
        <ScoreGrid entries={scoreEntries} emptyMessage="No scores returned." />
      )}

      {isHybrid && (
        <ScoreGrid
          heading="Overall score"
          entries={scoreEntries.filter(([name]) => name !== 'pixelSimilarity' && name !== 'textSimilarity')}
          emptyMessage="No overall score returned."
        />
      )}

      <h3>{isHybrid ? 'AI finding severity' : 'Severity'}</h3>
      <div className="severity-grid">
        {severities.map((severity) => (
          <div key={severity} className={`severity severity-${severity}`}>
            <strong>{counts[severity]}</strong>
            <span>{severity}</span>
          </div>
        ))}
      </div>

      <h3>{heuristicFindings ? 'AI-assisted heuristic findings' : isHybrid ? 'AI findings' : 'Findings'}</h3>
      {heuristicFindings && (
        <p className="analysis-disclaimer">
          These findings are AI-assisted observations, not deterministic evidence. Missing or extra elements are suspected and require review.
        </p>
      )}
      <FindingsTable result={result} heuristicFindings={heuristicFindings} showSource={isHybrid} />

      <h3>Thresholds</h3>
      <MetricGrid entries={Object.entries(result.thresholds)} emptyMessage="No thresholds returned." />

      <ReportDownloads key={result.comparisonId} comparisonId={result.comparisonId} reportFormats={config.reportFormats} />
    </section>
  );
}

function HybridSources({ result }: { result: ComparisonResult }) {
  const scoreEntries = Object.entries(result.score);
  return (
    <div className="result-sources">
      <section className="source-panel">
        <h3>Pixel Evidence</h3>
        <PixelEngine />
        <MetricGrid entries={scoreEntries.filter(([name]) => name === 'pixelSimilarity')} emptyMessage="No pixel score returned." />
        {result.pixelDiff && (
          <MetricGrid
            entries={[
              ['mismatchPercentage', result.pixelDiff.mismatchPercentage],
              ['similarityPercentage', result.pixelDiff.similarityPercentage],
              ['changedPixelCount', result.pixelDiff.changedPixelCount],
            ].filter((entry): entry is [string, number] => entry[1] !== undefined)}
            emptyMessage="No pixel metrics returned."
          />
        )}
      </section>
      <section className="source-panel">
        <h3>AI Analysis</h3>
        <ProviderDetails metadata={result.providerMetadata} />
        <MetricGrid entries={scoreEntries.filter(([name]) => name === 'textSimilarity')} emptyMessage="No AI score returned." />
      </section>
    </div>
  );
}

function PixelEngine() {
  return <p className="provenance-line"><span className="engine-icon" aria-hidden="true">Px</span><span><strong>Engine: Resemble.js</strong><small>Deterministic pixel comparison</small></span></p>;
}

function PoweredBy({ metadata }: { metadata: ComparisonResult['providerMetadata'] }) {
  const provider = metadata?.visionUsedProvider;
  const model = metadata?.visionModel;
  if (!provider && !model) return <span className="empty-detail">Provider details unavailable.</span>;

  return (
    <div className="result-powered-by">
      <span className="result-powered-by__label">Powered by</span>
      <ProviderIcon provider={provider} />
      <code className="result-powered-by__model">{model ?? 'Model unavailable'}</code>
      {metadata?.visionFallbackUsed && (
        <span
          className="result-powered-by__fallback"
          title={metadata.visionRequestedProvider ? `Fallback from ${formatProviderName(metadata.visionRequestedProvider)}` : 'Fallback'}
          aria-label={metadata.visionRequestedProvider ? `Fallback from ${formatProviderName(metadata.visionRequestedProvider)}` : 'Fallback'}
        >
          Fallback
        </span>
      )}
    </div>
  );
}

function ProviderDetails({ metadata }: { metadata: ComparisonResult['providerMetadata'] }) {
  const provider = metadata?.visionUsedProvider;
  const model = metadata?.visionModel;
  if (!provider && !model) return <p className="empty-detail">Provider details unavailable.</p>;

  return (
    <div className="provider-details">
      <ProviderIcon provider={provider} />
      <p>
        <strong>{provider ? formatProviderName(provider) : 'Provider unavailable'}</strong>
        <small className="code-value">{model ?? 'Model unavailable'}</small>
      </p>
      {metadata?.visionFallbackUsed && (
        <span className="fallback-badge">
          {metadata.visionRequestedProvider ? `Fallback from ${formatProviderName(metadata.visionRequestedProvider)}` : 'Fallback source unavailable'}
        </span>
      )}
    </div>
  );
}

function ScoreGrid({ entries, heading = 'Scores', emptyMessage }: { entries: Array<[string, number]>; heading?: string; emptyMessage: string }) {
  return (
    <section className="metric-section">
      <h3>{heading}</h3>
      <MetricGrid entries={entries} emptyMessage={emptyMessage} prominent />
    </section>
  );
}

function MetricGrid({ entries, emptyMessage, prominent = false }: { entries: Array<[string, number]>; emptyMessage: string; prominent?: boolean }) {
  if (entries.length === 0) return <p className="empty-detail">{emptyMessage}</p>;
  return (
    <div className={prominent ? 'score-grid' : 'metric-grid'}>
      {entries.map(([name, value]) => (
        <article key={name}>
          <span>{humanize(name)}</span>
          <strong>{formatNumber(value)}</strong>
        </article>
      ))}
    </div>
  );
}

function FindingsTable({ result, heuristicFindings, showSource }: { result: ComparisonResult; heuristicFindings: boolean; showSource: boolean }) {
  if (!result.findings?.length) return <p className="empty-detail">No findings returned.</p>;
  return (
    <div className="table-wrap" role="region" aria-label="Comparison findings table" tabIndex={0}>
      <table>
        <caption className="visually-hidden">Comparison findings by severity, category, source, and description</caption>
        <thead><tr><th>Severity</th><th>Category</th>{showSource && <th>Source</th>}<th>Description</th></tr></thead>
        <tbody>
          {result.findings.map((finding, index) => (
            <tr key={finding.id ?? index}>
              <td>{finding.severity}</td>
              <td>{heuristicFindings && isMissingOrExtra(finding.category) && <span className="heuristic-badge">Heuristic</span>}{finding.category}</td>
              {showSource && <td>{findingSource(finding.source)}</td>}
              <td>{finding.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function findingSource(source?: string): string {
  if (!source) return 'Source unavailable';
  if (source.toLowerCase() === 'vision') return 'AI Analysis';
  if (source.toLowerCase() === 'pixel') return 'Pixel Evidence';
  return humanize(source);
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function humanize(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/^./, (character) => character.toUpperCase());
}

function isMissingOrExtra(category: string): boolean {
  return /missing|extra/i.test(category);
}
