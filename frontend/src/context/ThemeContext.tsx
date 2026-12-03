import React, { createContext, useContext, useEffect, useState } from 'react';

type Theme = 'light' | 'dark';

export const ACCENT_PRESETS = [
  { id: 'indigo', label: 'Rail Indigo', value: '#3153DA', hover: '#2541b3' },
  { id: 'orange', label: 'Orange', value: '#f97316', hover: '#ea580c' },
  { id: 'blue', label: 'Blue', value: '#2563eb', hover: '#1d4ed8' },
  { id: 'green', label: 'Green', value: '#16a34a', hover: '#15803d' },
  { id: 'red', label: 'Red', value: '#dc2626', hover: '#b91c1c' },
  { id: 'purple', label: 'Purple', value: '#7c3aed', hover: '#6d28d9' },
  { id: 'teal', label: 'Teal', value: '#0d9488', hover: '#0f766e' },
] as const;

export const UI_THEMES = [
  {
    id: 'cinematic',
    label: 'Cinematic',
    description: 'Warm paper canvas, rail indigo accents (default)',
    preview: ['#F7F3ED', '#20232B', '#3153DA'],
  },
  {
    id: 'classic',
    label: 'Classic',
    description: 'Clean navy & orange, light surfaces',
    preview: ['#ffffff', '#0f172a', '#f97316'],
  },
  {
    id: 'midnight',
    label: 'Midnight',
    description: 'Deep dark mode with electric blue accents',
    preview: ['#09090b', '#18181b', '#38bdf8'],
  },
  {
    id: 'sunrise',
    label: 'Sunrise',
    description: 'Warm cream background with coral highlights',
    preview: ['#fff7ed', '#7c2d12', '#fb7185'],
  },
] as const;

export type UiThemeId = (typeof UI_THEMES)[number]['id'];

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  isDark: boolean;
  accentColor: string;
  accentHover: string;
  setAccentColor: (hexOrPresetId: string) => void;
  uiTheme: UiThemeId;
  setUiTheme: (id: UiThemeId) => void;
  use12Hour: boolean;
  toggleTimeFormat: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function resolveAccent(idOrHex: string): { value: string; hover: string } {
  const preset = ACCENT_PRESETS.find(p => p.id === idOrHex);
  if (preset) return { value: preset.value, hover: preset.hover };
  if (/^#[0-9a-fA-F]{6}$/.test(idOrHex)) return { value: idOrHex, hover: idOrHex };
  return { value: ACCENT_PRESETS[0].value, hover: ACCENT_PRESETS[0].hover };
}

const THEME_PRESETS: Record<UiThemeId, { bg: string; card: string; dark: boolean; accent: string; ink: string; muted: string; border: string; success: string; signal: string }> = {
  cinematic: { bg: '#F7F3ED', card: '#FFFDF9', dark: false, accent: 'indigo', ink: '#20232B', muted: '#686F7A', border: '#E5DED4', success: '#315846', signal: '#B7700A' },
  classic: { bg: '#f8fafc', card: '#ffffff', dark: false, accent: 'orange', ink: '#09090b', muted: '#71717a', border: '#e4e4e7', success: '#15803d', signal: '#b45309' },
  midnight: { bg: '#050509', card: '#111114', dark: true, accent: 'blue', ink: '#f4f4f5', muted: '#a1a1aa', border: '#27272a', success: '#22c55e', signal: '#F5A623' },
  sunrise: { bg: '#fff7ed', card: '#fffbf5', dark: false, accent: 'red', ink: '#431407', muted: '#9a6a52', border: '#fed7aa', success: '#15803d', signal: '#b45309' },
};

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('irctc_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    // Default to white (light) mode as requested
    return 'light';
  });

  const [accentStored, setAccentStored] = useState<string>(() => {
    return localStorage.getItem('irctc_accent') || 'indigo';
  });

  const [uiTheme, setUiThemeState] = useState<UiThemeId>(() => {
    const saved = localStorage.getItem('irctc_ui_theme') as UiThemeId | null;
    return saved && UI_THEMES.some(t => t.id === saved) ? saved : 'cinematic';
  });

  const [use12Hour, setUse12Hour] = useState<boolean>(() => {
    return localStorage.getItem('irctc_time_format') !== '24h';
  });

  const { value: accentColor, hover: accentHover } = resolveAccent(accentStored);

  useEffect(() => {
    const root = document.documentElement;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (theme === 'dark') {
      root.classList.add('dark');
      if (metaTheme) metaTheme.setAttribute('content', '#09090b');
    } else {
      root.classList.remove('dark');
      if (metaTheme) metaTheme.setAttribute('content', '#F7F3ED');
    }
    localStorage.setItem('irctc_theme', theme);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--accent', accentColor);
    root.style.setProperty('--accent-hover', accentHover);
    localStorage.setItem('irctc_accent', accentStored);
  }, [accentColor, accentHover, accentStored]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-ui-theme', uiTheme);
    const preset = THEME_PRESETS[uiTheme];
    root.style.setProperty('--surface-bg', preset.bg);
    root.style.setProperty('--ink', preset.ink);
    root.style.setProperty('--muted', preset.muted);
    root.style.setProperty('--warm-border', preset.border);
    root.style.setProperty('--success', preset.success);
    root.style.setProperty('--card-bg', preset.card);
    root.style.setProperty('--signal', preset.signal);
    localStorage.setItem('irctc_ui_theme', uiTheme);
  }, [uiTheme]);

  const setUiTheme = (id: UiThemeId) => {
    setUiThemeState(id);
    const preset = THEME_PRESETS[id];
    setTheme(preset.dark ? 'dark' : 'light');
    setAccentStored(preset.accent);
  };

  useEffect(() => {
    localStorage.setItem('irctc_time_format', use12Hour ? '12h' : '24h');
  }, [use12Hour]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'light' ? 'dark' : 'light'));
  };

  const toggleTimeFormat = () => setUse12Hour(prev => !prev);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        toggleTheme,
        isDark: theme === 'dark',
        accentColor,
        accentHover,
        setAccentColor: setAccentStored,
        uiTheme,
        setUiTheme,
        use12Hour,
        toggleTimeFormat,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
};
