/**
 * Vaya "Volt" visual language, shared by passenger and driver screens: near-black surfaces,
 * white type and one neon-lime accent.
 *
 * - Ink (near-black) is the voice: dark cards, the tab bar in light mode and text.
 * - Lime is the bright accent: main buttons, selected fills, badges, progress and highlights.
 *   Text on it is always ink (white on neon lime is unreadable).
 * - Primary is the accent for text, links and icons. On light surfaces it is a deep olive (lime
 *   itself is unreadable on white); in dark mode it is the lime.
 *
 * Contrast (WCAG AA, 4.5:1 for text) has been checked for every text/background pair noted below.
 */
export const Design = {
  color: {
    // Ink family: dark surfaces and the text that sits on them.
    ink: "#111211",
    inkRaised: "#1E1F1D", // avatars, chips and inputs placed on an ink card
    inkLine: "#2E302C", // dividers on ink
    onInk: "#FFFFFF",
    onInkMuted: "#A9ABA4", // secondary text on ink and on inkRaised (7:1)

    // Neon lime: buttons, selected fills, badges, highlights on ink.
    lime: "#D4FF3A", // ink text on it (17:1); also readable as text on ink
    limePressed: "#C2EE24",
    limeSoft: "#EDFAC8", // chip and badge fill; primaryDark text on it
    onLime: "#0B0B0C", // text and icons on lime fills, in both themes
    mark: "#679100", // the accent as thin lines, dots and rings on light surfaces (3.7:1)

    // Semantic tokens used across every screen.
    primary: "#4D6B00", // deep olive: links, icons and accent text on light surfaces (6.1:1); white text on it
    primaryDark: "#3B5200",
    primarySoft: "#EDFAC8",
    onPrimary: "#FFFFFF",
    navy: "#111211", // legacy alias of ink
    background: "#F4F5F1",
    surface: "#FFFFFF",
    field: "#EDEEE9", // input and segmented-control fill
    text: "#0C0D0B",
    muted: "#5E6058", // secondary text on surface, background and field (5.4:1+)
    placeholder: "#686A62",
    border: "#E3E4DE",
    divider: "#EEEFEA",
    accent: "#D4FF3A", // legacy alias of lime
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
    card: "0px 10px 30px rgba(12, 13, 11, 0.06)",
    float: "0px 14px 40px rgba(12, 13, 11, 0.14)",
    button: "0px 10px 22px rgba(140, 180, 0, 0.3)",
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
 * Text contrast, light / dark: text 17:1 / 19:1, muted 5.8:1 / 7.8:1, faint 4.7:1 / 5.3:1,
 * accentText 5.6:1 / 17:1, onAccent on accent 17:1.
 */
export type ColorTokens = { [K in keyof typeof Design.color]: string };

/**
 * Dark-theme values for every `Design.color` token, so a screen can switch by swapping the set.
 * Roles stay the same: ink is a raised dark surface (never text), text is the body colour,
 * primary is accent text and icons (and a fill with onPrimary text), lime is the bright fill
 * with onLime text. Contrast on surface: text 18:1, muted 7.2:1, placeholder 5.3:1, primary 15:1.
 */
export const DarkColors: ColorTokens = {
  ink: "#1C1C1F",
  inkRaised: "#28282C",
  inkLine: "#34343A",
  onInk: "#FFFFFF",
  onInkMuted: "#B5B6B0",
  lime: "#D4FF3A",
  limePressed: "#C2EE24",
  limeSoft: "rgba(212, 255, 58, 0.14)",
  onLime: "#0B0B0C",
  mark: "#D4FF3A",
  primary: "#D4FF3A",
  primaryDark: "#E6FF85",
  primarySoft: "rgba(212, 255, 58, 0.14)",
  onPrimary: "#0B0B0C",
  navy: "#1C1C1F",
  background: "#0B0B0C",
  surface: "#161618",
  field: "#1F1F22",
  text: "#FFFFFF",
  muted: "#A3A49E",
  placeholder: "#8A8B85",
  border: "rgba(255, 255, 255, 0.08)",
  divider: "rgba(255, 255, 255, 0.06)",
  accent: "#D4FF3A",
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
      card: "0px 12px 30px rgba(0, 0, 0, 0.45)",
      float: "0px 16px 44px rgba(0, 0, 0, 0.6)",
      button: "0px 10px 26px rgba(212, 255, 58, 0.22)",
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
  mark: string; // the accent as thin lines, dots and rings (lime on dark, a deeper green on white)
  glow: string;
  shadow: string;
  danger: string;
};

const ON_ACCENT = "#0B0B0C";

export const Palettes: Record<"light" | "dark", Palette> = {
  light: {
    dark: false,
    page: "#F4F5F1",
    card: "#FFFFFF",
    raised: "#EDEEE9",
    line: "rgba(12, 13, 11, 0.08)",
    lineStrong: "rgba(12, 13, 11, 0.16)",
    text: "#0C0D0B",
    muted: "#5E6058",
    faint: "#686A62",
    accent: "#D4FF3A",
    onAccent: ON_ACCENT,
    accentText: "#4D6B00",
    accentSoft: "#EDFAC8",
    mark: "#679100",
    glow: "0px 10px 24px rgba(140, 180, 0, 0.3)",
    shadow: "0px 10px 30px rgba(12, 13, 11, 0.07)",
    danger: "#B42318",
  },
  dark: {
    dark: true,
    page: "#0B0B0C",
    card: "#161618",
    raised: "#1F1F22",
    line: "rgba(255, 255, 255, 0.08)",
    lineStrong: "rgba(255, 255, 255, 0.16)",
    text: "#FFFFFF",
    muted: "#A3A49E",
    faint: "#8A8B85",
    accent: "#D4FF3A",
    onAccent: ON_ACCENT,
    accentText: "#D4FF3A",
    accentSoft: "rgba(212, 255, 58, 0.14)",
    mark: "#D4FF3A",
    glow: "0px 10px 26px rgba(212, 255, 58, 0.25)",
    shadow: "0px 12px 30px rgba(0, 0, 0, 0.45)",
    danger: "#FF8A80",
  },
};

/** The bright hero gradient: a soft white highlight over neon lime. Ink text on it. */
export const VOLT =
  "radial-gradient(circle at 100% 0%, rgba(255, 255, 255, 0.5) 0%, rgba(255, 255, 255, 0) 55%), linear-gradient(135deg, #E4FF6B 0%, #D4FF3A 45%, #BDF01C 100%)";
