"use client";

import { createContext, useContext, useEffect, useSyncExternalStore } from "react";

export type Theme = "light" | "dark" | "system";
export type Palette = "tidal" | "harbor" | "moss" | "dune" | "dusk" | "plum";

const STORAGE_KEY = "azmark-theme";
const PALETTE_STORAGE_KEY = "azmark-palette";
const listeners = new Set<() => void>();
let cached: Theme | null = null;
let cachedPalette: Palette | null = null;

export const PALETTE_OPTIONS: {
  value: Palette;
  swatches: readonly [string, string, string];
}[] = [
  { value: "tidal", swatches: ["#245b64", "#4a7653", "#72c7c3"] },
  { value: "harbor", swatches: ["#315a72", "#4e7468", "#88bace"] },
  { value: "moss", swatches: ["#4b6245", "#376e6d", "#b7c99d"] },
  { value: "dune", swatches: ["#8a5a3b", "#6f7960", "#d6a47e"] },
  { value: "dusk", swatches: ["#4f6173", "#60766d", "#9fb9d1"] },
  { value: "plum", swatches: ["#785061", "#6e7465", "#d4a4b5"] },
];

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): Theme {
  if (cached === null) {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    cached = stored === "light" || stored === "dark" || stored === "system" ? stored : "system";
  }
  return cached;
}

function getServerSnapshot(): Theme {
  return "system";
}

function isPalette(value: string | null): value is Palette {
  return (
    value === "tidal" ||
    value === "harbor" ||
    value === "moss" ||
    value === "dune" ||
    value === "dusk" ||
    value === "plum"
  );
}

function getPaletteSnapshot(): Palette {
  if (cachedPalette === null) {
    const stored = window.localStorage.getItem(PALETTE_STORAGE_KEY);
    cachedPalette = isPalette(stored) ? stored : "tidal";
  }
  return cachedPalette;
}

function getPaletteServerSnapshot(): Palette {
  return "tidal";
}

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  palette: Palette;
  setPalette: (palette: Palette) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const palette = useSyncExternalStore(
    subscribe,
    getPaletteSnapshot,
    getPaletteServerSnapshot,
  );

  useEffect(() => {
    const apply = () => {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      document.documentElement.classList.toggle(
        "dark",
        theme === "dark" || (theme === "system" && prefersDark),
      );
    };
    apply();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => {
      if (theme === "system") apply();
    };
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.palette = palette;
  }, [palette]);

  const setTheme = (next: Theme) => {
    cached = next;
    window.localStorage.setItem(STORAGE_KEY, next);
    emit();
  };

  const setPalette = (next: Palette) => {
    cachedPalette = next;
    window.localStorage.setItem(PALETTE_STORAGE_KEY, next);
    // Update the root immediately so canvas/map code reading CSS variables
    // never paints one frame with the previous palette.
    document.documentElement.dataset.palette = next;
    emit();
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, palette, setPalette }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}
