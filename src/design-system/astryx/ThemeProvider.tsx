"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  applyAstryxThemeToDocument,
  AstryxColorMode,
  AstryxThemeId,
} from "./themes";

interface AstryxThemeContextValue {
  themeId: AstryxThemeId;
  mode: AstryxColorMode;
  setThemeId: (id: AstryxThemeId) => void;
  setMode: (mode: AstryxColorMode) => void;
  toggleMode: () => void;
}

const AstryxThemeContext = createContext<AstryxThemeContextValue>({
  themeId: "obsidian",
  mode: "dark",
  setThemeId: () => {},
  setMode: () => {},
  toggleMode: () => {},
});

const STORAGE_THEME_KEY = "gaadiclear.astryx.theme.v4";
const STORAGE_MODE_KEY = "gaadiclear.astryx.mode.v4";

function applyWithoutTransitionFlash(fn: () => void): void {
  if (typeof document === "undefined") {
    fn();
    return;
  }
  const root = document.documentElement;
  root.classList.add("theme-switching");
  fn();
  // Force reflow so transition-disabled styles flush in this exact frame
  void root.offsetHeight;
  requestAnimationFrame(() => {
    root.classList.remove("theme-switching");
  });
}

export function AstryxThemeProvider({
  children,
  defaultTheme = "obsidian",
  defaultMode = "dark",
}: {
  children: React.ReactNode;
  defaultTheme?: AstryxThemeId;
  defaultMode?: AstryxColorMode;
}) {
  const [themeId, setThemeIdState] = useState<AstryxThemeId>(defaultTheme);
  const [mode, setModeState] = useState<AstryxColorMode>(defaultMode);

  useEffect(() => {
    try {
      const savedMode = window.localStorage.getItem(STORAGE_MODE_KEY) as AstryxColorMode | null;
      const validMode = savedMode === "light" || savedMode === "dark" ? savedMode : defaultMode;
      setThemeIdState(defaultTheme);
      setModeState(validMode);
      applyWithoutTransitionFlash(() => {
        applyAstryxThemeToDocument(defaultTheme, validMode);
      });
    } catch {
      applyAstryxThemeToDocument(defaultTheme, defaultMode);
    }
  }, [defaultTheme, defaultMode]);

  const setThemeId = useCallback(
    (nextTheme: AstryxThemeId) => {
      setThemeIdState(nextTheme);
      applyWithoutTransitionFlash(() => {
        applyAstryxThemeToDocument(nextTheme, mode);
      });
      try {
        window.localStorage.setItem(STORAGE_THEME_KEY, nextTheme);
      } catch {
        // Ignore storage errors in restricted iframes
      }
    },
    [mode]
  );

  const setMode = useCallback(
    (nextMode: AstryxColorMode) => {
      setModeState(nextMode);
      applyWithoutTransitionFlash(() => {
        applyAstryxThemeToDocument(themeId, nextMode);
      });
      try {
        window.localStorage.setItem(STORAGE_MODE_KEY, nextMode);
      } catch {
        // Ignore storage errors
      }
    },
    [themeId]
  );

  const toggleMode = useCallback(() => {
    setMode(mode === "light" ? "dark" : "light");
  }, [mode, setMode]);

  return (
    <AstryxThemeContext.Provider value={{ themeId, mode, setThemeId, setMode, toggleMode }}>
      {children}
    </AstryxThemeContext.Provider>
  );
}

export function useAstryxTheme(): AstryxThemeContextValue {
  return useContext(AstryxThemeContext);
}
