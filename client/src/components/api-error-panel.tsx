import { ApiClientError } from '../services/api-client';

interface ApiErrorPanelProps {
  error: Error;
  onRetry: () => void;
  retryDisabled?: boolean;
}

const titles = {
  validation: 'Validation failed',
  backend: 'Service error',
  network: 'Network error',
  timeout: 'Request timed out',
  'invalid-response': 'Invalid server response',
} as const;

export function ApiErrorPanel({ error, onRetry, retryDisabled = false }: ApiErrorPanelProps) {
  const apiError = error instanceof ApiClientError ? error : undefined;
  return (
    <section className="api-error" role="alert">
      <h2>{apiError ? titles[apiError.category] : 'Request failed'}</h2>
      <p>{error.message}</p>
      {apiError?.requestId && <p className="request-id">Request ID: {apiError.requestId}</p>}
      <button type="button" onClick={onRetry} disabled={retryDisabled}>Try again</button>
    </section>
  );
}
