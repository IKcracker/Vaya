import * as SecureStore from "expo-secure-store";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Appearance, Platform, useColorScheme as useSystemScheme } from "react-native";

/** What the person picked in Settings → Appearance. */
export type AppearancePreference = "system" | "light" | "dark";
export type Scheme = "light" | "dark";

const KEY = "vaya.appearance";
const PreferenceContext = createContext<{ preference: AppearancePreference; setPreference: (value: AppearancePreference) => void }>({
  preference: "system",
  setPreference: () => {},
});

async function readPreference(): Promise<AppearancePreference> {
  const value = Platform.OS === "web" ? (typeof localStorage === "undefined" ? null : localStorage.getItem(KEY)) : await SecureStore.getItemAsync(KEY);
  return value === "light" || value === "dark" ? value : "system";
}

async function writePreference(value: AppearancePreference) {
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") localStorage.setItem(KEY, value);
    return;
  }
  await SecureStore.setItemAsync(KEY, value);
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<AppearancePreference>("system");
  useEffect(() => {
    let active = true;
    readPreference()
      .then((value) => {
        if (active) setPreferenceState(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  // Native chrome (keyboard, alerts, the system tab bar) follows the app's choice too.
  useEffect(() => {
    if (Platform.OS !== "web") Appearance.setColorScheme(preference === "system" ? "auto" : preference);
  }, [preference]);
  function setPreference(value: AppearancePreference) {
    setPreferenceState(value);
    writePreference(value).catch(() => {});
  }
  return <PreferenceContext.Provider value={{ preference, setPreference }}>{children}</PreferenceContext.Provider>;
}

export function useAppearancePreference() {
  return useContext(PreferenceContext);
}

/** The appearance to draw with: the person's choice, then the phone's setting. */
export function useColorScheme(): Scheme {
  const { preference } = useContext(PreferenceContext);
  const system = useSystemScheme();
  if (preference !== "system") return preference;
  return system === "dark" ? "dark" : "light";
}

