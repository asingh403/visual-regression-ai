import type { AppPage } from '../components/app-shell';
import { formatProviderName, ProviderIcon } from '../components/provider-icon';
import type { RecentComparison } from '../services/recent-comparisons';
import type { ModeConfig } from '../types/api';

interface DashboardPageProps {
  config: ModeConfig;
  recentComparisons: RecentComparison[];
  onNavigate: (page: AppPage) => void;
}

export function DashboardPage({ config, recentComparisons, onNavigate }: DashboardPageProps) {
  return (
    <main id="main-content" className="dashboard-page" tabIndex={-1}>
      <div className="dashboard-heading">
        <p>Run a visual check or review comparisons completed in this session.</p>
      </div>

      <section className="workflow-section" aria-labelledby="workflows-heading">
        <h2 id="workflows-heading" className="visually-hidden">Workflows</h2>
        <div className="workflow-grid">
          {config.workflows.currentSprint && (
            <article className="workflow-card">
              <h3>Current Sprint</h3>
              <p>Validate a new page or feature from a single screenshot.</p>
              <button type="button" onClick={() => onNavigate('current')}>Start Current Sprint</button>
            </article>
          )}
          {config.workflows.regression && (
            <article className="workflow-card">
              <h3>Regression</h3>
              <p>Compare baseline and current screenshots using an enabled mode.</p>
              <button type="button" onClick={() => onNavigate('regression')}>Start Regression</button>
            </article>
          )}
        </div>
      </section>

      <section className="recent-section" aria-labelledby="recent-heading">
        <div className="section-heading">
          <div>
            <h2 id="recent-heading">Recent Comparisons</h2>
            <p>Comparisons completed during this browser session.</p>
          </div>
        </div>
        {recentComparisons.length === 0 ? (
          <p className="empty-state">No comparisons have been completed in this session.</p>
        ) : (
          <div className="table-wrap" role="region" aria-label="Recent comparisons table" tabIndex={0}>
            <table>
              <caption className="visually-hidden">Recent comparisons stored for this browser session</caption>
              <thead><tr><th>Comparison ID</th><th>Workflow</th><th>Result</th><th>Score</th><th>Engine</th><th>Created</th><th>Actions</th></tr></thead>
              <tbody>
                {recentComparisons.map((comparison) => (
                  <tr key={comparison.comparisonId}>
                    <td className="comparison-id">{comparison.comparisonId}</td>
                    <td>{workflowLabel(comparison)}</td>
                    <td><span className={`status status-${comparison.status}`}>{comparison.status}</span></td>
                    <td>{scoreLabel(comparison)}</td>
                    <td><Engine comparison={comparison} /></td>
                    <td><time className="code-value" dateTime={comparison.timestamp}>{new Date(comparison.timestamp).toLocaleString()}</time></td>
                    <td className="table-actions" aria-label={`Actions for ${comparison.comparisonId}`}>—</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

function workflowLabel(comparison: RecentComparison): string {
  const workflow = comparison.workflow === 'current-sprint' ? 'Current Sprint' : 'Regression';
  return comparison.subMode ? `${workflow} · ${capitalize(comparison.subMode)}` : workflow;
}

function scoreLabel(comparison: RecentComparison): string {
  const scores = comparison.scoreSummary;
  const value = scores.overall
    ?? (comparison.subMode === 'pixel' ? scores.pixelSimilarity : undefined)
    ?? scores.textSimilarity
    ?? scores.pixelSimilarity
    ?? Object.values(scores)[0];
  if (value === undefined) return '—';
  return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
}

function Engine({ comparison }: { comparison: RecentComparison }) {
  const usesPixel = comparison.subMode === 'pixel' || comparison.subMode === 'hybrid';
  const usesVision = comparison.workflow === 'current-sprint' || comparison.subMode === 'text' || comparison.subMode === 'hybrid';

  return (
    <div className="engine-cell">
      {usesPixel && <span>Resemble.js</span>}
      {usesVision && comparison.provider && (
        <span className="engine-provider">
          <ProviderIcon provider={comparison.provider} />
          <span>{formatProviderName(comparison.provider)}</span>
        </span>
      )}
      {usesVision && !comparison.provider && <span>Vision provider unavailable</span>}
      {comparison.fallbackUsed && <span className="fallback-badge">Fallback</span>}
    </div>
  );
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
