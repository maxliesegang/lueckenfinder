import { useEffect, useState } from "react";
import {
  applyThemePreference,
  getThemePreference,
  type ResolvedTheme,
  resolveThemePreference,
  saveThemePreference,
  subscribeToSystemThemeChange,
  type ThemePreference,
} from "../theme";

export interface ThemeSettings {
  themePreference: ThemePreference;
  setThemePreference: (preference: ThemePreference) => void;
  /** What the preference currently comes down to; the map needs to know. */
  theme: ResolvedTheme;
}

export function useTheme(): ThemeSettings {
  const [themePreference, setThemePreference] =
    useState<ThemePreference>(getThemePreference);
  const [theme, setTheme] = useState<ResolvedTheme>(() =>
    resolveThemePreference(themePreference),
  );

  useEffect(() => {
    saveThemePreference(themePreference);
    setTheme(applyThemePreference(themePreference));
    if (themePreference !== "system") return undefined;
    return subscribeToSystemThemeChange(() => {
      setTheme(applyThemePreference("system"));
    });
  }, [themePreference]);

  return { themePreference, setThemePreference, theme };
}
