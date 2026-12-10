import { Palettes } from "@/constants/design";
import { useColorScheme } from "@/hooks/use-color-scheme";

/** The light or dark palette, following the phone's appearance setting. */
export function usePalette() {
  return Palettes[useColorScheme() === "dark" ? "dark" : "light"];
}
