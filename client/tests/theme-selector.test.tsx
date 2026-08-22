// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeSelector } from '../src/components/theme-selector';

describe('ThemeSelector', () => {
  beforeEach(() => { const values = new Map<string,string>(); vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key), clear: () => values.clear(), key: (index: number) => [...values.keys()][index] ?? null, get length() { return values.size; } }); Object.defineProperty(window, 'matchMedia', { configurable: true, value: vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }) }); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
  it('persists a selected theme', async () => { render(<ThemeSelector available={['light','dark','system']} configuredDefault="system"/>); await userEvent.selectOptions(screen.getByLabelText('Theme'), 'light'); expect(localStorage.getItem('visual-regression-theme')).toBe('light'); expect(document.documentElement.dataset.theme).toBe('light'); });
  it('resolves system preference to the current color scheme', () => { render(<ThemeSelector available={['light','dark','system']} configuredDefault="system"/>); expect(document.documentElement.dataset.theme).toBe('dark'); expect(document.documentElement.dataset.themePreference).toBe('system'); });
  it('hides when only one theme is enabled', () => { render(<ThemeSelector available={['dark']} configuredDefault="dark"/>); expect(screen.queryByLabelText('Theme')).toBeNull(); });
  it('still applies theme changes when browser storage is unavailable', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('storage blocked'); },
      setItem: () => { throw new Error('storage blocked'); },
    });
    render(<ThemeSelector available={['light','dark','system']} configuredDefault="system"/>);
    expect((screen.getByLabelText('Theme') as HTMLSelectElement).value).toBe('system');
    await userEvent.selectOptions(screen.getByLabelText('Theme'), 'light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
