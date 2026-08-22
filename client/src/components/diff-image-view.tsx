import { useEffect, useState } from 'react';
import { usePreview } from '../hooks/use-preview';
import { getDiffImage } from '../services/api';
import { ApiClientError } from '../services/api-client';
import type { ComparisonResult } from '../types/api';
import { ApiErrorPanel } from './api-error-panel';

interface DiffImageViewProps {
  result: ComparisonResult;
  baseline?: File;
  current?: File;
}

type DiffState =
  | { status: 'loading' }
  | { status: 'success'; url: string }
  | { status: 'unavailable' }
  | { status: 'error'; error: Error };

export function DiffImageView({ result, baseline, current }: DiffImageViewProps) {
  const baselineUrl = usePreview(baseline);
  const currentUrl = usePreview(current);
  const eligible = hasDiffEvidence(result);
  const [attempt, setAttempt] = useState(0);
  const [diffState, setDiffState] = useState<DiffState>({ status: 'loading' });

  useEffect(() => {
    if (!eligible) return;
    const controller = new AbortController();
    let active = true;
    let objectUrl: string | undefined;
    setDiffState({ status: 'loading' });

    void getDiffImage(result.comparisonId, controller.signal)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setDiffState({ status: 'success', url: objectUrl });
      })
      .catch((reason: unknown) => {
        if (!active) return;
        if (reason instanceof ApiClientError && reason.status === 404) {
          setDiffState({ status: 'unavailable' });
          return;
        }
        setDiffState({ status: 'error', error: reason instanceof Error ? reason : new Error('Unable to load the diff image.') });
      });

    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attempt, eligible, result.comparisonId]);

  if (!eligible) return null;

  return (
    <section className="diff-view" aria-labelledby="visual-evidence-heading">
      <div className="section-heading">
        <div>
          <h2 id="visual-evidence-heading">Visual evidence</h2>
          <p>Review the submitted screenshots alongside the generated difference.</p>
        </div>
      </div>
      <div className="diff-panels">
        <ImagePanel title="Baseline" url={baselineUrl} alt="Baseline screenshot used for comparison" unavailable="Baseline preview unavailable." />
        <ImagePanel title="Current" url={currentUrl} alt="Current screenshot used for comparison" unavailable="Current preview unavailable." />
        <article className="diff-panel">
          <h3>Diff</h3>
          {diffState.status === 'loading' && <p className="request-state" role="status">Loading diff image…</p>}
          {diffState.status === 'success' && <img src={diffState.url} alt="Generated visual difference between baseline and current screenshots" />}
          {diffState.status === 'unavailable' && <p className="empty-detail">Diff image unavailable.</p>}
          {diffState.status === 'error' && (
            <ApiErrorPanel
              error={diffState.error}
              onRetry={() => setAttempt((value) => value + 1)}
            />
          )}
        </article>
      </div>
    </section>
  );
}

export function hasDiffEvidence(result: ComparisonResult): boolean {
  return result.workflow === 'regression'
    && (result.subMode === 'pixel' || result.subMode === 'hybrid')
    && Boolean(result.pixelDiff?.diffImageUrl);
}

function ImagePanel({ title, url, alt, unavailable }: { title: string; url?: string; alt: string; unavailable: string }) {
  return (
    <article className="diff-panel">
      <h3>{title}</h3>
      {url ? <img src={url} alt={alt} /> : <p className="empty-detail">{unavailable}</p>}
    </article>
  );
}
