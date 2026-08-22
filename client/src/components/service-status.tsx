import { useCallback, useEffect, useRef, useState } from 'react';
import { getHealth } from '../services/api';

type ServiceState = 'checking' | 'healthy' | 'unavailable';

const labels: Record<ServiceState, string> = {
  checking: 'Checking',
  healthy: 'Healthy',
  unavailable: 'Unavailable',
};

export function ServiceStatus() {
  const [state, setState] = useState<ServiceState>('checking');
  const [applicationVersion, setApplicationVersion] = useState<string>();
  const requestVersion = useRef(0);

  const refresh = useCallback(async () => {
    const version = ++requestVersion.current;
    setState('checking');
    try {
      const health = await getHealth();
      if (requestVersion.current === version) {
        setState('healthy');
        setApplicationVersion(health.version);
      }
    } catch {
      if (requestVersion.current === version) {
        setState('unavailable');
        setApplicationVersion(undefined);
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
    return () => { requestVersion.current += 1; };
  }, [refresh]);

  return (
    <div className="service-status">
      <div className="service-status__group">
        <span className="service-status__label">Service Status</span>
        <button
          type="button"
          className={`service-status__button service-status__button--${state}`}
          onClick={() => void refresh()}
          disabled={state === 'checking'}
          aria-label={`Refresh service status: ${labels[state]}`}
          title="Refresh service status"
        >
          <span className="service-status__dot" aria-hidden="true" />
          <span role="status" aria-live="polite">{labels[state]}</span>
        </button>
      </div>
      <span className="application-version">
        <span>Version</span>
        <code>{applicationVersion ?? '—'}</code>
      </span>
    </div>
  );
}
