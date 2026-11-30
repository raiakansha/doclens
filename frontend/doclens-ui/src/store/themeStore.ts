import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'dark' | 'light';
export type AccentPreset = 'indigo' | 'violet' | 'emerald' | 'coral' | 'cyan';

export interface AccentOption {
  id: AccentPreset;
  label: string;
  swatch: string;
  secondary: string;
}

export const ACCENT_OPTIONS: AccentOption[] = [
  { id: 'indigo', label: 'Electric Indigo', swatch: '#6366f1', secondary: '#3b82f6' },
  { id: 'violet', label: 'Cyber Violet', swatch: '#8b5cf6', secondary: '#ec4899' },
  { id: 'emerald', label: 'Aurora Emerald', swatch: '#10b981', secondary: '#06b6d4' },
  { id: 'coral', label: 'Sunset Coral', swatch: '#f97316', secondary: '#f43f5e' },
  { id: 'cyan', label: 'Ocean Cyan', swatch: '#06b6d4', secondary: '#3b82f6' },
];

export function applyThemeToDom(mode: ThemeMode, accent: AccentPreset): void {
  const root = document.documentElement;
  if (mode === 'light') {
    root.classList.add('light');
    root.classList.remove('dark');
  } else {
    root.classList.add('dark');
    root.classList.remove('light');
  }
  root.setAttribute('data-accent', accent);
}

interface ThemeState {
  mode: ThemeMode;
  accent: AccentPreset;
  toggleMode: () => void;
  setMode: (mode: ThemeMode) => void;
  setAccent: (accent: AccentPreset) => void;
  initTheme: () => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      mode: 'dark',
      accent: 'indigo',

      toggleMode: () => {
        const nextMode: ThemeMode = get().mode === 'dark' ? 'light' : 'dark';
        applyThemeToDom(nextMode, get().accent);
        set({ mode: nextMode });
      },

      setMode: (mode: ThemeMode) => {
        applyThemeToDom(mode, get().accent);
        set({ mode });
      },

      setAccent: (accent: AccentPreset) => {
        applyThemeToDom(get().mode, accent);
        set({ accent });
      },

      initTheme: () => {
        applyThemeToDom(get().mode, get().accent);
      },
    }),
    {
      name: 'doclens-theme-prefs',
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyThemeToDom(state.mode, state.accent);
        }
      },
    }
  )
);
