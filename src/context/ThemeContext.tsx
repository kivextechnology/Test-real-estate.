import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export interface ThemePreset {
  id: string;
  name: string;
  primary: string;
  accent: string;
  surfaceMode: 'slate';
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'kivex-royal',
    name: 'Royal Blue & Gold',
    primary: '#1E56C9',
    accent: '#C59B27',
    surfaceMode: 'slate',
  },
  {
    id: 'vibrant-orange',
    name: 'Vibrant Orange & Crisp White',
    primary: '#F97316',
    accent: '#0F172A',
    surfaceMode: 'slate',
  },
  {
    id: 'emerald-slate',
    name: 'Emerald Green & Slate',
    primary: '#059669',
    accent: '#1E293B',
    surfaceMode: 'slate',
  },
  {
    id: 'crimson-charcoal',
    name: 'Crimson Red & Charcoal',
    primary: '#DC2626',
    accent: '#111827',
    surfaceMode: 'slate',
  },
  {
    id: 'royal-purple',
    name: 'Royal Purple & Silver',
    primary: '#7C3AED',
    accent: '#64748B',
    surfaceMode: 'slate',
  },
];

interface BrandThemeState {
  primary: string;
  accent: string;
  surfaceMode: 'slate';
}

interface ThemeContextValue {
  theme: BrandThemeState;
  setPrimaryColor: (hex: string) => void;
  setAccentColor: (hex: string) => void;
  applyPreset: (preset: ThemePreset) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);
const THEME_STORAGE_KEY = 'kivex_brand_theme_v1';

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [30, 86, 201];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function darkenRgb([r, g, b]: [number, number, number], factor = 0.82): [number, number, number] {
  return [
    Math.max(0, Math.round(r * factor)),
    Math.max(0, Math.round(g * factor)),
    Math.max(0, Math.round(b * factor)),
  ];
}

function lightenRgb([r, g, b]: [number, number, number]): [number, number, number] {
  return [
    Math.round(r + (255 - r) * 0.9),
    Math.round(g + (255 - g) * 0.9),
    Math.round(b + (255 - b) * 0.9),
  ];
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<BrandThemeState>(() => {
    try {
      const raw = localStorage.getItem(THEME_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<BrandThemeState>;
        return {
          primary: parsed.primary || '#1E56C9',
          accent: parsed.accent || '#C59B27',
          surfaceMode: 'slate',
        };
      }
    } catch {
      // Ignore
    }
    return {
      primary: '#1E56C9',
      accent: '#C59B27',
      surfaceMode: 'slate',
    };
  });

  useEffect(() => {
    const root = document.documentElement;
    const primaryRgb = hexToRgbTuple(theme.primary);
    const hoverRgb = darkenRgb(primaryRgb);
    const lightRgb = lightenRgb(primaryRgb);
    const accentRgb = hexToRgbTuple(theme.accent);

    root.style.setProperty('--brand-primary', theme.primary);
    root.style.setProperty('--brand-primary-rgb', primaryRgb.join(' '));
    root.style.setProperty('--brand-primary-hover-rgb', hoverRgb.join(' '));
    root.style.setProperty('--brand-primary-light-rgb', lightRgb.join(' '));
    root.style.setProperty('--brand-accent', theme.accent);
    root.style.setProperty('--brand-accent-rgb', accentRgb.join(' '));
    root.style.setProperty('--brand-surface', '#F1F5F9');

    try {
      localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(theme));
    } catch {
      // Ignore
    }
  }, [theme]);

  const setPrimaryColor = useCallback((hex: string) => {
    const clean = hex.trim().startsWith('#') ? hex.trim() : `#${hex.trim()}`;
    setTheme((prev) => ({ ...prev, primary: clean }));
  }, []);

  const setAccentColor = useCallback((hex: string) => {
    const clean = hex.trim().startsWith('#') ? hex.trim() : `#${hex.trim()}`;
    setTheme((prev) => ({ ...prev, accent: clean }));
  }, []);

  const applyPreset = useCallback((preset: ThemePreset) => {
    setTheme({
      primary: preset.primary,
      accent: preset.accent,
      surfaceMode: 'slate',
    });
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setPrimaryColor,
        setAccentColor,
        applyPreset,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
