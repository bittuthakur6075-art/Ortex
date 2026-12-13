import React from "react"

import { lightTheme, type Colors } from "@/theme/theme"

// Colours are the only part of the design system that depends on state, so they
// are the only part behind a hook: `useTheme()` hands back the live palette.
// Geometry, rhythm and motion are static and are imported straight from
// `@/theme/tokens`, which keeps them out of every render.
//
// The app is light only (owner's decision 2026-12-13): the phone's dark setting
// is ignored. `darkTheme` stays in `theme/theme.ts` for the day it returns.

type ThemeContextValue = { theme: typeof lightTheme }

const ThemeContext = React.createContext<ThemeContextValue | undefined>(undefined)
const VALUE: ThemeContextValue = { theme: lightTheme }

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <ThemeContext.Provider value={VALUE}>{children}</ThemeContext.Provider>
}

function useThemeValue() {
  const ctx = React.useContext(ThemeContext)
  if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>")
  return ctx
}

/** The live palette. Geometry comes from `@/theme/tokens`, not from here. */
export function useTheme(): Colors {
  return useThemeValue().theme.colors
}

/** Always false: kept for the status bar and blur tint, which still ask. */
export function useIsDark(): boolean {
  return useThemeValue().theme.dark
}
