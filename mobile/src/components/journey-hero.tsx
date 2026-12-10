import type { ReactNode } from "react";
import { Image } from "expo-image";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { AppIcon } from "./app-icon";

export const journeyImage = require("../../assets/images/journey-hero.png");

/**
 * Photo hero for the welcome and sign-in screens. The copy sits on a warm shade over the
 * photo, so it stays white in both appearances.
 */
export function JourneyHero({ title, subtitle, eyebrow = "GO TOGETHER", compact = false, showTag = true, children }: {
  title: string; subtitle?: string; eyebrow?: string; compact?: boolean; showTag?: boolean; children?: ReactNode;
}) {
  const styles = useStyles();
  const C = useColors();
  const { width } = useWindowDimensions();
  return <View style={[styles.hero, compact && styles.compact]}>
    <Image source={journeyImage} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="center" />
    <View style={styles.shade} />
    <View style={styles.copy}>
      <View style={styles.eyebrowRow}><View style={styles.signal} /><Text style={styles.eyebrow}>{eyebrow}</Text></View>
      <Text style={[styles.title, compact && styles.compactTitle, width < 360 && styles.smallTitle]}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      {children}
    </View>
    {!compact && showTag ? <View style={styles.routeTag}><AppIcon name="road" size={14} color={C.lime} /><Text style={styles.routeText}>MADE FOR THE JOURNEY</Text></View> : null}
  </View>;
}

// Text here sits on the photo, never on a page surface, so it is white in both themes.
const ON_PHOTO = "#FFFFFF";

const useStyles = themedStyles((C, t) => ({
  hero: { minHeight: 260, borderRadius: 28, overflow: "hidden", backgroundColor: C.ink, boxShadow: t.shadow.card },
  compact: { minHeight: 190, borderRadius: Design.radius.card },
  shade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(23, 18, 15, 0.44)",
    backgroundImage:
      "radial-gradient(circle at 100% 100%, rgba(255, 107, 44, 0.34) 0%, rgba(255, 107, 44, 0) 58%), linear-gradient(180deg, rgba(23, 18, 15, 0) 40%, rgba(23, 18, 15, 0.4) 100%)",
  },
  copy: { padding: 24, flex: 1, justifyContent: "center", paddingBottom: 45 },
  eyebrowRow: {
    flexDirection: "row",
    gap: 7,
    alignItems: "center",
    alignSelf: "flex-start",
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    marginBottom: 14,
    backgroundColor: "rgba(23, 18, 15, 0.42)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.16)",
  },
  signal: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.lime },
  eyebrow: { color: ON_PHOTO, fontSize: 11, fontWeight: "800", letterSpacing: 1 },
  title: { color: ON_PHOTO, fontSize: 35, fontWeight: "800", lineHeight: 39, letterSpacing: -1.2, maxWidth: 340 },
  compactTitle: { fontSize: 30, lineHeight: 35 },
  smallTitle: { fontSize: 27, lineHeight: 32, letterSpacing: -0.8 },
  subtitle: { color: "rgba(255, 255, 255, 0.86)", fontSize: 13.5, lineHeight: 20, maxWidth: 260, marginTop: 12 },
  routeTag: {
    position: "absolute",
    bottom: 18,
    right: 18,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Design.radius.pill,
    backgroundColor: "rgba(23, 18, 15, 0.55)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  routeText: { color: ON_PHOTO, fontSize: 11, fontWeight: "800", letterSpacing: 1 },
}));
