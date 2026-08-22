import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell, type AppPage } from './components/app-shell';
import { ApiErrorPanel } from './components/api-error-panel';
import { CurrentSprintPage } from './pages/current-sprint-page';
import { DashboardPage } from './pages/dashboard-page';
import { RegressionPage } from './pages/regression-page';
import { ActivityLogPage } from './pages/activity-log-page';
import { getModes } from './services/api';
import type { ModeConfig } from './types/api';
import { useRecentComparisons } from './hooks/use-recent-comparisons';

export function App() {
  const [config, setConfig] = useState<ModeConfig>();
  const [page, setPage] = useState<AppPage>('home');
  const [configError, setConfigError] = useState<Error>();
  const [configLoading, setConfigLoading] = useState(true);
  const configRequest = useRef(0);
  const { records: recentComparisons, addComparison } = useRecentComparisons();

  const loadConfiguration = useCallback(async () => {
    const request = ++configRequest.current;
    setConfigLoading(true);
    setConfigError(undefined);
    try {
      const value = await getModes();
      if (request === configRequest.current) setConfig(value);
    } catch (reason) {
      if (request === configRequest.current) setConfigError(reason instanceof Error ? reason : new Error('Unable to load configuration.'));
    } finally {
      if (request === configRequest.current) setConfigLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfiguration();
    return () => { configRequest.current += 1; };
  }, [loadConfiguration]);

  if (configError) return <main id="main-content" className="app-state" tabIndex={-1}><ApiErrorPanel error={configError} onRetry={() => void loadConfiguration()} retryDisabled={configLoading} /></main>;
  if (!config || configLoading) return <main id="main-content" className="app-state" tabIndex={-1}><p role="status">Loading configuration…</p></main>;

  return (
    <AppShell config={config} page={page} onNavigate={setPage}>
      {page === 'current' && <CurrentSprintPage config={config} onComparisonComplete={addComparison} />}
      {page === 'regression' && <RegressionPage config={config} onComparisonComplete={addComparison} />}
      {page === 'activity' && <ActivityLogPage enabled={config.activityLog.enabled} />}
      {page === 'home' && <DashboardPage config={config} recentComparisons={recentComparisons} onNavigate={setPage} />}
    </AppShell>
  );
}
