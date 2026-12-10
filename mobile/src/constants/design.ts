/**
 * Vaya "Sunset" visual language, shared by passenger and driver screens.
 *
 * - Ink (warm near-black) is the voice: text, dark cards and dark tab bars.
 * - Lime is the historical name of the bright sunset-orange accent: main buttons, selected
 *   fills, badges and highlights. Text on it is always ink (white on bright orange is unreadable).
 * - Primary is the deeper orange for accent text, links and icons on light surfaces, and for
 *   fills that carry white text.
 *
 * Contrast (WCAG AA, 4.5:1 for text) has been checked for every text/background pair noted below.
 */
export const Design = {
  color: {
    // Ink family: dark surfaces and the text that sits on them.
    ink: "#17120F",
    inkRaised: "#241D18", // avatars, chips and inputs placed on an ink card
    inkLine: "#3A302A", // dividers on ink
    onInk: "#FFFFFF",
    onInkMuted: "#B9ADA5", // secondary text on ink and on inkRaised (8:1)

    // Bright sunset orange: buttons, selected fills, badges, highlights on ink.
    lime: "#FF6B2C", // ink text on it (6.6:1); also readable as text on ink
    limePressed: "#F25A1A",
    limeSoft: "#FFE8DC", // chip and badge fill; primaryDark text on it
    onLime: "#1A0E08", // text and icons on lime fills, in both themes

    // Semantic tokens used across every screen.
    primary: "#B8410C", // deep orange: links, icons and accent text on light surfaces (5.5:1); white text on it
    primaryDark: "#963409",
    primarySoft: "#FFE8DC",
    onPrimary: "#FFFFFF",
    navy: "#17120F", // legacy alias of ink
    background: "#FAF6F3",
    surface: "#FFFFFF",
    field: "#F2ECE7", // input and segmented-control fill
    text: "#1A120E",
    muted: "#6B5E55", // secondary text on surface, background and field
    placeholder: "#76685F",
    border: "#E8E0D9",
    divider: "#F0EAE4",
    accent: "#FF6B2C", // legacy alias of lime
    success: "#1E7A45",
    successSoft: "#E6F5EA",
    warning: "#A14A06",
    warningSoft: "#FFF3E0",
    danger: "#B42318",
    dangerSoft: "#FEF1EF",
  },
  radius: { control: 16, card: 24, sheet: 32, pill: 999 },
  type: { caption: 12, body: 15, label: 15, section: 20, title: 30, display: 36 },
  shadow: {
    card: "0px 10px 30px rgba(23, 18, 15, 0.06)",
    float: "0px 14px 40px rgba(23, 18, 15, 0.14)",
    button: "0px 10px 22px rgba(255, 107, 44, 0.32)",
  },
  page: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 40,
  },
} as const;

/**
 * Colours for screens that follow the phone's light or dark setting (home, trip planner, tab bar).
 * Text contrast, light / dark: text 17:1 / 17:1, muted 5.8:1 / 7.8:1, faint 5.0:1 / 4.9:1,
 * accentText 5.2:1 / 8.7:1, onAccent on accent 6.6:1.
 */
export type ColorTokens = { [K in keyof typeof Design.color]: string };

/**
 * Dark-theme values for every `Design.color` token, so a screen can switch by swapping the set.
 * Roles stay the same: ink is a raised dark surface (never text), text is the body colour,
 * primary is accent text and icons (and a fill with onPrimary text), lime is the bright fill
 * with onLime text. Contrast on surface: text 17:1, muted 7.8:1, placeholder 4.9:1, primary 8.7:1.
 */
export const DarkColors: ColorTokens = {
  ink: "#2A211B",
  inkRaised: "#362B24",
  inkLine: "#4A3D34",
  onInk: "#FFFFFF",
  onInkMuted: "#C9BCB3",
  lime: "#FF6B2C",
  limePressed: "#F25A1A",
  limeSoft: "rgba(255, 107, 44, 0.16)",
  onLime: "#1A0E08",
  primary: "#FF9A6B",
  primaryDark: "#FFB48F",
  primarySoft: "rgba(255, 107, 44, 0.16)",
  onPrimary: "#1A0E08",
  navy: "#2A211B",
  background: "#0F0B09",
  surface: "#1B1512",
  field: "#261E19",
  text: "#FFFFFF",
  muted: "#B5A89F",
  placeholder: "#8F8279",
  border: "rgba(255, 255, 255, 0.10)",
  divider: "rgba(255, 255, 255, 0.06)",
  accent: "#FF6B2C",
  success: "#5BD48A",
  successSoft: "rgba(91, 212, 138, 0.14)",
  warning: "#FFB547",
  warningSoft: "rgba(255, 181, 71, 0.14)",
  danger: "#FF8A80",
  dangerSoft: "rgba(255, 138, 128, 0.14)",
};

export type Theme = {
  dark: boolean;
  color: ColorTokens;
  shadow: { card: string; float: string; button: string };
};

export const Themes: Record<"light" | "dark", Theme> = {
  light: { dark: false, color: Design.color, shadow: Design.shadow },
  dark: {
    dark: true,
    color: DarkColors,
    shadow: {
      card: "0px 12px 30px rgba(0, 0, 0, 0.35)",
      float: "0px 16px 44px rgba(0, 0, 0, 0.5)",
      button: "0px 10px 26px rgba(255, 107, 44, 0.4)",
    },
  },
};

export type Palette = {
  dark: boolean;
  page: string;
  card: string;
  raised: string; // chips, fields and pressed rows
  line: string;
  lineStrong: string;
  text: string;
  muted: string;
  faint: string; // placeholders and tertiary text only
  accent: string; // fills, with onAccent text
  onAccent: string;
  accentText: string; // the accent as text and icons
  accentSoft: string; // tinted chip fill; accentText on it
  glow: string;
  shadow: string;
  danger: string;
};

const ON_ACCENT = "#1A0E08";

export const Palettes: Record<"light" | "dark", Palette> = {
  light: {
    dark: false,
    page: "#FAF6F3",
    card: "#FFFFFF",
    raised: "#F2ECE7",
    line: "rgba(26, 18, 14, 0.08)",
    lineStrong: "rgba(26, 18, 14, 0.16)",
    text: "#1A120E",
    muted: "#6B5E55",
    faint: "#76685F",
    accent: "#FF6B2C",
    onAccent: ON_ACCENT,
    accentText: "#B8410C",
    accentSoft: "#FFE8DC",
    glow: "0px 10px 24px rgba(255, 107, 44, 0.35)",
    shadow: "0px 10px 30px rgba(26, 18, 14, 0.07)",
    danger: "#B42318",
  },
  dark: {
    dark: true,
    page: "#0F0B09",
    card: "#1B1512",
    raised: "#261E19",
    line: "rgba(255, 255, 255, 0.08)",
    lineStrong: "rgba(255, 255, 255, 0.16)",
    text: "#FFFFFF",
    muted: "#B5A89F",
    faint: "#8F8279",
    accent: "#FF6B2C",
    onAccent: ON_ACCENT,
    accentText: "#FF9A6B",
    accentSoft: "rgba(255, 107, 44, 0.16)",
    glow: "0px 10px 26px rgba(255, 107, 44, 0.4)",
    shadow: "0px 12px 30px rgba(0, 0, 0, 0.35)",
    danger: "#FF8A80",
  },
};

/** The bright hero gradient: a warm highlight over sunset orange. Ink text on it. */
export const SUNSET =
  "radial-gradient(circle at 100% 0%, rgba(255, 214, 170, 0.6) 0%, rgba(255, 214, 170, 0) 58%), linear-gradient(135deg, #FF8A3D 0%, #FF6B2C 45%, #F0521C 100%)";
