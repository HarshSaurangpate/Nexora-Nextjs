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
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme === 'nexora-dark' ? 'dark' : 'light';
  if (theme === 'nexora-dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute(
      'content',
      theme === 'nexora-dark' ? '#010408' : '#F4F7FA'
    );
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
