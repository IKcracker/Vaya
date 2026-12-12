import { useRouter } from "expo-router";
import { completeOnboarding } from "@/lib/onboarding-storage";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { BrandMark } from "@/components/brand-mark";
import { journeyImage } from "@/components/journey-hero";
import { AppIcon, type AppIconName } from "@/components/app-icon";
import { PressableScale, enter } from "@/components/ui/motion";
import { themedStyles, useColors } from "@/hooks/use-design";
import { useDisplayFont } from "@/hooks/use-display-font";
import { haptic } from "@/lib/haptics";

const PROMISES: { icon: AppIconName; label: string; value: string }[] = [
  { icon: "verified", label: "Drivers", value: "Verified" },
  { icon: "lock", label: "Payments", value: "Secure" },
  { icon: "locate", label: "Trips", value: "Live" },
];

const STEPS: { icon: AppIconName; title: string; copy: string }[] = [
  { icon: "taxi", title: "Book your taxi seat", copy: "Long-distance taxis from the rank: see the fare, how full it is and when it should leave." },
  { icon: "ticket", title: "Pay online, seat secured", copy: "Your seat is yours once you pay. Show your booking code to the marshal and board." },
  { icon: "car", title: "Private rides too", copy: "Share a ride with a verified driver, or offer seats on a trip you already make." },
];

// The hero is always the dark photo, so its text is white (and lime) in both appearances.
const ON_PHOTO = "#FFFFFF";
const LIME = "#D4FF3A";
const PAGE_DARK = "#0B0B0C";

export default function OnboardingScreen() {
  const router = useRouter();
  const styles = useStyles();
  const C = useColors();
  const display = useDisplayFont();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [busy, setBusy] = useState<"/auth" | "/" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function finishOnboarding(destination: "/auth" | "/") {
    if (busy) return;
    haptic.tap();
    setBusy(destination);
    setError(null);
    try {
      await completeOnboarding();
      router.replace(destination);
    } catch {
      setError("Unable to save your preferences. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right", "bottom"]}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} bounces={false}>
        <View style={[styles.hero, { minHeight: Math.max(470, Math.round(height * 0.64)), paddingTop: insets.top + 10 }]}>
          <Image source={journeyImage} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" />
          <View style={styles.shade} />

          <View style={styles.topBar}>
            <BrandMark inverted />
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Skips sign-in and shows rides"
              disabled={!!busy}
              hitSlop={8}
              onPress={() => void finishOnboarding("/")}
              style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
            >
              <Text style={styles.skipText}>Browse trips</Text>
            </Pressable>
          </View>

          <Animated.View entering={enter(0)} style={styles.copy}>
            <Text style={[styles.headline, display]} accessibilityRole="header" accessibilityLabel="Ride together. Go further.">
              RIDE{"\n"}
              <Text style={styles.headlineLime}>TOGETHER</Text>
              {"\n"}GO FURTHER
            </Text>
            <Text style={styles.lede}>
              Good company.{"\n"}Great journeys.
            </Text>
            <PressableScale
              scaleTo={0.96}
              accessibilityRole="button"
              accessibilityState={{ busy: busy === "/auth" }}
              disabled={!!busy}
              onPress={() => void finishOnboarding("/auth")}
              style={styles.start}
            >
              <Text style={styles.startText}>Get started</Text>
              {busy === "/auth" ? (
                <ActivityIndicator size="small" color={C.onLime} />
              ) : (
                <AppIcon name="arrow" size={20} color={C.onLime} />
              )}
            </PressableScale>
          </Animated.View>
        </View>

        <View style={styles.body}>
          {error ? (
            <Text accessibilityLiveRegion="polite" style={styles.error}>
              {error}
            </Text>
          ) : null}

          <Animated.View entering={enter(1)} style={styles.card}>
            <Text style={styles.cardTitle}>Why riders choose Vaya</Text>
            <View style={styles.promises}>
              {PROMISES.map((item, index) => (
                <View key={item.label} style={[styles.promise, index > 0 && styles.promiseDivider]}>
                  <AppIcon name={item.icon} size={22} color={C.primary} />
                  <Text style={styles.promiseLabel}>{item.label}</Text>
                  <Text style={styles.promiseValue}>{item.value}</Text>
                </View>
              ))}
            </View>
          </Animated.View>

          <Animated.View entering={enter(2)} style={styles.steps}>
            {STEPS.map((item, index) => (
              <View key={item.title} style={[styles.step, index > 0 && styles.stepDivider]}>
                <View style={styles.stepIcon}>
                  <AppIcon name={item.icon} size={19} color={C.primary} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.stepTitle}>{item.title}</Text>
                  <Text style={styles.stepText}>{item.copy}</Text>
                </View>
              </View>
            ))}
          </Animated.View>

          <Text style={styles.footer}>Your next journey, with Vaya.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  page: { flexGrow: 1, paddingBottom: 24 },

  // Full-bleed photo with the headline at its foot. In dark mode it melts into the page.
  hero: {
    justifyContent: "space-between",
    paddingHorizontal: 22,
    paddingBottom: 30,
    overflow: "hidden",
    backgroundColor: PAGE_DARK,
    borderBottomLeftRadius: t.dark ? 0 : 36,
    borderBottomRightRadius: t.dark ? 0 : 36,
  },
  shade: {
    ...StyleSheet.absoluteFill,
    backgroundImage: `linear-gradient(180deg, rgba(11, 11, 12, 0.55) 0%, rgba(11, 11, 12, 0) 22%, rgba(11, 11, 12, 0.35) 48%, rgba(11, 11, 12, 0.92) 78%, ${PAGE_DARK} 100%)`,
  },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  skip: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: "rgba(11, 11, 12, 0.45)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.16)",
  },
  skipText: { color: ON_PHOTO, fontSize: 13, fontWeight: "700" },
  copy: { marginTop: 40 },
  headline: { color: ON_PHOTO, fontSize: 54, lineHeight: 60, textTransform: "uppercase" },
  headlineLime: { color: LIME },
  lede: { color: "rgba(255, 255, 255, 0.78)", fontSize: 15, lineHeight: 22, marginTop: 10 },
  start: {
    alignSelf: "flex-start",
    minHeight: 54,
    marginTop: 22,
    paddingLeft: 26,
    paddingRight: 22,
    flexDirection: "row",
    alignItems: "center",
    gap: 34,
    borderRadius: 27,
    backgroundColor: LIME,
    boxShadow: "0px 12px 28px rgba(212, 255, 58, 0.3)",
  },
  startText: { color: C.onLime, fontSize: 16, fontWeight: "800", letterSpacing: -0.2 },

  body: { paddingHorizontal: 20, width: "100%", maxWidth: 600, alignSelf: "center" },
  error: {
    color: C.danger,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "600",
    marginTop: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: C.dangerSoft,
    overflow: "hidden",
  },

  // Promise strip, like a stats card: icon, label, value, split by hairlines.
  card: {
    marginTop: t.dark ? 4 : 20,
    paddingTop: 16,
    paddingBottom: 18,
    borderRadius: 24,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  cardTitle: { color: C.text, fontSize: 15, fontWeight: "700", paddingHorizontal: 18 },
  promises: { flexDirection: "row", marginTop: 16 },
  promise: { flex: 1, alignItems: "center", gap: 6 },
  promiseDivider: { borderLeftWidth: 1, borderLeftColor: C.divider },
  promiseLabel: { color: C.muted, fontSize: 12.5, marginTop: 2 },
  promiseValue: { color: C.text, fontSize: 18, fontWeight: "800", letterSpacing: -0.4 },

  steps: {
    marginTop: 14,
    paddingHorizontal: 16,
    borderRadius: 24,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  step: { flexDirection: "row", gap: 14, alignItems: "center", paddingVertical: 14 },
  stepDivider: { borderTopWidth: 1, borderTopColor: C.divider },
  stepIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: C.limeSoft },
  stepTitle: { color: C.text, fontSize: 15, fontWeight: "700", letterSpacing: -0.2 },
  stepText: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 2 },
  footer: { textAlign: "center", fontSize: 12, color: C.muted, marginTop: 18 },
}));
