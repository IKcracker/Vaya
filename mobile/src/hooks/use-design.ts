import { StyleSheet } from "react-native";
import { Themes, type ColorTokens, type Theme } from "@/constants/design";
import { useColorScheme } from "@/hooks/use-color-scheme";

type Styles = Parameters<typeof StyleSheet.create>[0];

/** The light or dark theme: colour tokens, shadows and whether it is dark. */
export function useDesign(): Theme {
  return Themes[useColorScheme()];
}

/** The colour tokens for the current appearance (same keys as `Design.color`). */
export function useColors(): ColorTokens {
  return Themes[useColorScheme()].color;
}

/**
 * Builds a screen's styles for both appearances once, at load time, and returns a hook that
 * picks the right set. Write the styles exactly as before, reading colours from `C` (and
 * shadows from `t.shadow`):
 *
 *   const useStyles = themedStyles((C, t) => ({ page: { backgroundColor: C.background } }));
 *   function Screen() { const styles = useStyles(); ... }
 */
export function themedStyles<S extends Styles>(make: (C: ColorTokens, t: Theme) => S & Styles) {
  const sheets = {
    light: StyleSheet.create(make(Themes.light.color, Themes.light)),
    dark: StyleSheet.create(make(Themes.dark.color, Themes.dark)),
  };
  return function useStyles(): Readonly<S> {
    return sheets[useColorScheme()];
  };
}
