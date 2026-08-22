import { useEffect, useState } from 'react';
import type { ThemeMode } from '../types/api';
const storageKey = 'visual-regression-theme';
export function useTheme(available: ThemeMode[], configuredDefault: ThemeMode) {
  const fallback = available.includes(configuredDefault) ? configuredDefault : available[0] ?? 'light';
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      const stored = localStorage.getItem(storageKey) as ThemeMode | null;
      return stored && available.includes(stored) ? stored : fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => { const media = matchMedia('(prefers-color-scheme: dark)'); const apply = () => { const resolved = theme === 'system' ? media.matches ? 'dark' : 'light' : theme; document.documentElement.dataset.theme = resolved; document.documentElement.dataset.themePreference = theme; }; apply(); media.addEventListener('change', apply); return () => media.removeEventListener('change', apply); }, [theme]);
  function setTheme(next: ThemeMode) { if (!available.includes(next)) return; try { localStorage.setItem(storageKey, next); } catch { /* Apply in memory when storage is unavailable. */ } setThemeState(next); }
  return { theme, setTheme };
}
