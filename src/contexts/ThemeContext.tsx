'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

export type NexoraTheme = 'nexora-dark' | 'nexora-light';

const STORAGE_KEY = 'nexora_theme';

interface ThemeContextValue {
  theme: NexoraTheme;
  isDark: boolean;
  setTheme: (theme: NexoraTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'nexora-dark',
  isDark: true,
  setTheme: () => {},
  toggleTheme: () => {},
});

function applyThemeToDocument(theme: NexoraTheme) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  if (theme === 'nexora-dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<NexoraTheme>(() => {
    if (typeof window === 'undefined') return 'nexora-dark';
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return saved === 'nexora-light' ? 'nexora-light' : 'nexora-dark';
    } catch {
      return 'nexora-dark';
    }
  });

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setTheme = useCallback((next: NexoraTheme) => {
    setThemeState(next);
    applyThemeToDocument(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'nexora-dark' ? 'nexora-light' : 'nexora-dark');
  }, [theme, setTheme]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'nexora-dark',
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useNexoraTheme() {
  return useContext(ThemeContext);
}
