import { useEffect, type ReactNode } from 'react';
import type { ModeConfig } from '../types/api';
import { ServiceStatus } from './service-status';
import { ThemeSelector } from './theme-selector';

export type AppPage = 'home' | 'current' | 'regression' | 'activity';

interface AppShellProps {
  config: ModeConfig;
  page: AppPage;
  onNavigate: (page: AppPage) => void;
  children: ReactNode;
}

export function AppShell({ config, page, onNavigate, children }: AppShellProps) {
  useEffect(() => {
    document.getElementById('main-content')?.focus();
  }, [page]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside className="app-sidebar">
        <button
          type="button"
          className="app-brand"
          aria-label="Visual Regression Service home"
          onClick={() => onNavigate('home')}
        >
          <span className="app-brand__mark" aria-hidden="true">VR</span>
          <span className="app-brand__name">Visual Regression Service</span>
        </button>

        <nav className="primary-nav" aria-label="Primary navigation">
          <button
            type="button"
            aria-current={page === 'home' ? 'page' : undefined}
            onClick={() => onNavigate('home')}
          >
            Dashboard
          </button>
          {config.workflows.currentSprint && (
            <button
              type="button"
              aria-current={page === 'current' ? 'page' : undefined}
              onClick={() => onNavigate('current')}
            >
              Current Sprint
            </button>
          )}
          {config.workflows.regression && (
            <button
              type="button"
              aria-current={page === 'regression' ? 'page' : undefined}
              onClick={() => onNavigate('regression')}
            >
              Regression
            </button>
          )}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="icon-button activity-nav-button"
            aria-label="Activity Log"
            aria-current={page === 'activity' ? 'page' : undefined}
            title="Activity Log"
            onClick={() => onNavigate('activity')}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M12 8v5l3 2M5.6 5.6A9 9 0 1 1 3 12H1l3-3 3 3H5a7 7 0 1 0 2.05-4.95" />
            </svg>
          </button>
          <ThemeSelector available={config.themeModes} configuredDefault={config.defaultTheme} />
        </div>
      </aside>

      <div className="app-workspace">
        <header className="utility-bar" aria-label="Application status">
          <h1 className="utility-context">{pageLabel(page)}</h1>
          <ServiceStatus />
        </header>
        {children}
      </div>
    </div>
  );
}

function pageLabel(page: AppPage): string {
  const labels: Record<AppPage, string> = {
    home: 'Dashboard',
    current: 'Current Sprint',
    regression: 'Regression',
    activity: 'Activity Log',
  };
  return labels[page];
}
