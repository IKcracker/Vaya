import { Anton_400Regular, useFonts } from "@expo-google-fonts/anton";

/**
 * The tall condensed face for big uppercase headlines (welcome and sign-in). Falls back to the
 * system's heaviest weight until the font has loaded, so text never waits on it.
 */
export function useDisplayFont() {
  const [loaded] = useFonts({ Anton_400Regular });
  return loaded ? DISPLAY : FALLBACK;
}

const DISPLAY = { fontFamily: "Anton_400Regular", fontWeight: "400" as const, letterSpacing: 0.2 };
const FALLBACK = { fontWeight: "900" as const, letterSpacing: -0.5 };
