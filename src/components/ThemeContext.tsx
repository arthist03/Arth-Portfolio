import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Theme, ThemeContext } from './themeStore';

function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem('theme');
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // Ignore storage restrictions in private browsing
  }
  return 'light';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const transitionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) window.clearTimeout(transitionTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const root = window.document.documentElement;
    const body = window.document.body;

    root.classList.toggle('dark', theme === 'dark');
    body.classList.toggle('dark', theme === 'dark');
    root.classList.toggle('light', theme === 'light');
    body.classList.toggle('light', theme === 'light');

    body.style.backgroundColor = theme === 'dark' ? '#181818' : '#fbfaf5';
    body.style.color = theme === 'dark' ? '#f3f4f6' : '#0f172a';

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#181818' : '#fbfaf5');
    }

    try {
      window.localStorage.setItem('theme', theme);
    } catch {
      // Ignore storage restrictions
    }
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    setIsTransitioning(true);
    setThemeState(next);
    if (transitionTimerRef.current) window.clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = window.setTimeout(() => setIsTransitioning(false), 250);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'light' ? 'dark' : 'light');
  }, [theme, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme, isTransitioning }}>
      {children}
    </ThemeContext.Provider>
  );
};
