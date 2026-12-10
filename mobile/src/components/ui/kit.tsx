/**
 * Sunset building blocks (light and dark). Screens compose these instead of restyling
 * buttons, chips and headers one by one, so the app stays consistent.
 */
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useRouter, type Href } from "expo-router";
import { Design, Themes, type ColorTokens, type Theme } from "@/constants/design";
import { AppIcon, type AppIconName } from "@/components/app-icon";
import { themedStyles, useColors, useDesign } from "@/hooks/use-design";

export type ButtonVariant = "lime" | "ink" | "outline" | "danger";

/** Full-width pill button. `lime` is the one main action on a screen (sunset orange). */
export function Button({
  label,
  onPress,
  variant = "lime",
  icon,
  arrow = false,
  loading = false,
  disabled = false,
  accessibilityLabel,
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: AppIconName;
  /** Adds the round arrow badge on the right, for forward-moving actions. */
  arrow?: boolean;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const v = buttonVariants[useDesign().dark ? "dark" : "light"][variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        v.container,
        arrow && styles.buttonWithArrow,
        pressed && !inactive && v.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      <View style={[styles.buttonLabel, arrow && styles.buttonLabelStart]}>
        {loading ? (
          <ActivityIndicator color={v.text.color} />
        ) : icon ? (
          <AppIcon name={icon} size={19} color={v.text.color} />
        ) : null}
        <Text style={[styles.buttonText, v.text]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      {arrow ? (
        <View style={[styles.arrowBadge, v.arrow]}>
          <AppIcon name="arrow" size={18} color={v.arrowIcon} />
        </View>
      ) : null}
    </Pressable>
  );
}

function makeButtonVariants(C: ColorTokens, t: Theme) {
  return {
    // The main action: bright sunset orange (named for the old lime brand colour) with dark text.
    lime: {
      container: { backgroundColor: C.lime, boxShadow: t.shadow.button },
      pressed: { backgroundColor: C.limePressed },
      text: { color: C.onLime },
      arrow: { backgroundColor: C.onLime },
      arrowIcon: C.lime,
    },
    ink: {
      container: { backgroundColor: C.ink, borderWidth: t.dark ? 1 : 0, borderColor: C.border },
      pressed: { opacity: 0.85 },
      text: { color: C.onInk },
      arrow: { backgroundColor: C.lime },
      arrowIcon: C.onLime,
    },
    outline: {
      container: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
      pressed: { backgroundColor: C.field },
      text: { color: C.text },
      arrow: { backgroundColor: C.field },
      arrowIcon: C.text,
    },
    danger: {
      container: { backgroundColor: C.dangerSoft, borderWidth: 1, borderColor: t.dark ? "rgba(255, 138, 128, 0.3)" : "#FECDCA" },
      pressed: { opacity: 0.8 },
      text: { color: C.danger },
      arrow: { backgroundColor: C.surface },
      arrowIcon: C.danger,
    },
  } as const;
}

const buttonVariants = {
  light: makeButtonVariants(Themes.light.color, Themes.light),
  dark: makeButtonVariants(Themes.dark.color, Themes.dark),
};

/** Selectable pill, for filters, dates and seat counts. */
export function Chip({
  label,
  selected = false,
  icon,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  selected?: boolean;
  icon?: AppIconName;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const styles = useStyles();
  const { dark, color: C } = useDesign();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        pressed && styles.pressed,
      ]}
    >
      {icon ? (
        <AppIcon name={icon} size={15} color={selected ? (dark ? C.onLime : C.lime) : C.text} />
      ) : null}
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Round 44pt icon button, for back, notifications and other header actions. */
export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  tone = "surface",
  size = 44,
  children,
}: {
  icon?: AppIconName;
  onPress?: () => void;
  accessibilityLabel: string;
  tone?: "surface" | "ink" | "lime" | "field";
  size?: number;
  children?: ReactNode;
}) {
  const styles = useStyles();
  const t = iconTones[useDesign().dark ? "dark" : "light"][tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={size < 44 ? (44 - size) / 2 : undefined}
      style={({ pressed }) => [
        styles.iconButton,
        { width: size, height: size, borderRadius: size / 2 },
        t.container,
        pressed && styles.pressed,
      ]}
    >
      {children ?? (icon ? <AppIcon name={icon} size={Math.round(size * 0.45)} color={t.icon} /> : null)}
    </Pressable>
  );
}

function makeIconTones(C: ColorTokens) {
  return {
    surface: { container: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border }, icon: C.text },
    field: { container: { backgroundColor: C.field }, icon: C.text },
    ink: { container: { backgroundColor: C.ink }, icon: C.lime },
    lime: { container: { backgroundColor: C.lime }, icon: C.onLime },
  } as const;
}

const iconTones = { light: makeIconTones(Themes.light.color), dark: makeIconTones(Themes.dark.color) };

export type BadgeTone = "lime" | "ink" | "neutral" | "success" | "warning" | "danger";

/** Small status label. */
export function Badge({ label, tone = "lime" }: { label: string; tone?: BadgeTone }) {
  const styles = useStyles();
  const t = badgeTones(useColors())[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      <Text style={[styles.badgeText, { color: t.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function badgeTones(C: ColorTokens): Record<BadgeTone, { bg: string; fg: string }> {
  return {
    lime: { bg: C.limeSoft, fg: C.primaryDark },
    ink: { bg: C.ink, fg: C.lime },
    neutral: { bg: C.field, fg: C.muted },
    success: { bg: C.successSoft, fg: C.success },
    warning: { bg: C.warningSoft, fg: C.warning },
    danger: { bg: C.dangerSoft, fg: C.danger },
  };
}

/** Section title with an optional link on the right. */
export function SectionHeader({
  title,
  description,
  action,
  onAction,
}: {
  title: string;
  description?: string;
  action?: string;
  onAction?: () => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.flex}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {title}
        </Text>
        {description ? <Text style={styles.sectionDescription}>{description}</Text> : null}
      </View>
      {action && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8} style={styles.sectionAction}>
          <Text style={styles.sectionActionText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Top bar for stacked screens: round back button, centred title, optional right action.
 * Falls back to `fallback` (home by default) when there is no screen to go back to.
 */
export function ScreenHeader({
  title,
  right,
  fallback = "/",
  onBack,
}: {
  title?: string;
  right?: ReactNode;
  fallback?: Href;
  onBack?: () => void;
}) {
  const styles = useStyles();
  const router = useRouter();
  return (
    <View style={styles.screenHeader}>
      <IconButton
        icon="back"
        accessibilityLabel="Go back"
        onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace(fallback)))}
      />
      {title ? (
        <Text style={styles.screenTitle} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
      ) : (
        <View style={styles.flex} />
      )}
      <View style={styles.screenRight}>{right}</View>
    </View>
  );
}

/** Route markers: a ring for the start, a lime-centred square for the destination. */
export function RouteDot({ kind, onInk = false }: { kind: "origin" | "destination"; onInk?: boolean }) {
  const styles = useStyles();
  return kind === "origin" ? (
    <View style={[styles.origin, onInk && styles.originOnInk]} />
  ) : (
    <View style={[styles.destination, onInk && styles.destinationOnInk]}>
      <View style={styles.destinationCore} />
    </View>
  );
}

/** Vertical line between two RouteDots. */
export function RouteLine({ height = 26, onInk = false }: { height?: number; onInk?: boolean }) {
  const styles = useStyles();
  return <View style={[styles.routeLine, { height }, onInk && styles.routeLineOnInk]} />;
}

/** Rounded surface card. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return <View style={[styles.card, style]}>{children}</View>;
}

const useStyles = themedStyles((C, t) => ({
  flex: { flex: 1 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.45, boxShadow: [] },

  button: {
    minHeight: 56,
    borderRadius: Design.radius.pill,
    paddingHorizontal: 22,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  buttonWithArrow: { justifyContent: "space-between", paddingLeft: 24, paddingRight: 8 },
  buttonLabel: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, flexShrink: 1 },
  buttonLabelStart: { justifyContent: "flex-start" },
  buttonText: { fontSize: 16, fontWeight: "700", letterSpacing: -0.2, flexShrink: 1 },
  arrowBadge: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },

  chip: {
    minHeight: 40,
    paddingHorizontal: 15,
    borderRadius: Design.radius.pill,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  chipSelected: t.dark ? { backgroundColor: C.lime, borderColor: C.lime } : { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { color: C.text, fontSize: 13, fontWeight: "600" },
  chipTextSelected: { color: t.dark ? C.onLime : C.onInk },

  iconButton: { alignItems: "center", justifyContent: "center" },

  badge: { alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 5, borderRadius: Design.radius.pill },
  badgeText: { fontSize: 12, fontWeight: "700", letterSpacing: 0.1 },

  sectionHeader: { flexDirection: "row", alignItems: "flex-end", gap: 12, marginTop: 30, marginBottom: 14 },
  sectionTitle: { color: C.text, fontSize: 20, fontWeight: "800", letterSpacing: -0.5 },
  sectionDescription: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 4 },
  sectionAction: { minHeight: 32, justifyContent: "center" },
  sectionActionText: { color: C.primary, fontSize: 13, fontWeight: "700" },

  screenHeader: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12 },
  screenTitle: { flex: 1, textAlign: "center", color: C.text, fontSize: 17, fontWeight: "700", letterSpacing: -0.2 },
  screenRight: { minWidth: 44, alignItems: "flex-end" },

  origin: { width: 12, height: 12, borderRadius: 6, borderWidth: 3, borderColor: C.text, backgroundColor: C.surface },
  originOnInk: { borderColor: C.lime, backgroundColor: t.dark ? C.surface : C.ink },
  destination: { width: 13, height: 13, borderRadius: 4, backgroundColor: C.text, alignItems: "center", justifyContent: "center" },
  destinationOnInk: { backgroundColor: C.onInk },
  destinationCore: { width: 5, height: 5, borderRadius: 2, backgroundColor: C.lime },
  routeLine: { width: 2, borderRadius: 1, backgroundColor: C.border, marginVertical: 4, alignSelf: "center" },
  routeLineOnInk: { backgroundColor: C.inkLine },

  card: {
    backgroundColor: C.surface,
    borderRadius: Design.radius.card,
    borderWidth: 1,
    borderColor: C.border,
    padding: 20,
  },
}));
