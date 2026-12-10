import { useRouter } from "expo-router";
import { completeOnboarding } from "@/lib/onboarding-storage";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { Design } from "@/constants/design";
import { BrandMark } from "@/components/brand-mark";
import { JourneyHero } from "@/components/journey-hero";
import { AppIcon, type AppIconName } from "@/components/app-icon";
import { Button } from "@/components/ui/kit";
import { enter } from "@/components/ui/motion";
import { themedStyles, useColors } from "@/hooks/use-design";

const benefits: { title: string; copy: string; icon: AppIconName }[] = [
  {
    title: "Find your next ride",
    copy: "Search routes, compare fares and choose a trip that works for you.",
    icon: "search",
  },
  {
    title: "Keep every trip together",
    copy: "Manage your bookings, payments and conversations in one place.",
    icon: "ticket",
  },
  {
    title: "Make room for someone",
    copy: "Apply to drive and offer seats on journeys you already make.",
    icon: "car",
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const styles = useStyles();
  const C = useColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function finishOnboarding(destination: "/auth" | "/") {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await completeOnboarding();
      router.replace(destination);
    } catch {
      setError("Unable to save your preferences. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.top}><BrandMark /><Text style={styles.topLabel}>GO TOGETHER</Text></View>
        <Animated.View entering={enter(0)}>
          <JourneyHero title={"Good company.\nGreat journeys."} subtitle="Discover a better way to travel across South Africa." eyebrow="WELCOME TO VAYA" />
        </Animated.View>
        <Animated.View entering={enter(1)} style={styles.intro}>
          <Text style={styles.title}>More than a seat.</Text>
          <Text style={styles.copy}>A simpler way to get there, together.</Text>
        </Animated.View>
        <Animated.View entering={enter(2)} style={styles.benefits}>
          {benefits.map((item, index) => (
            <View key={item.title} style={[styles.benefit, index > 0 && styles.benefitDivider]}>
              <View style={styles.icon}>
                <AppIcon name={item.icon} size={20} color={C.primary} />
              </View>
              <View style={styles.benefitCopy}>
                <Text style={styles.benefitTitle}>{item.title}</Text>
                <Text style={styles.benefitText}>{item.copy}</Text>
              </View>
            </View>
          ))}
        </Animated.View>
        {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
        <Animated.View entering={enter(3)} style={styles.actions}>
          <Button
            label={busy ? "Getting ready…" : "Let’s go"}
            arrow
            loading={busy}
            onPress={() => void finishOnboarding("/auth")}
          />
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void finishOnboarding("/")}
            style={({ pressed }) => [styles.browse, pressed && styles.pressed]}
          >
            <Text style={styles.browseText}>Browse rides first</Text>
          </Pressable>
        </Animated.View>
        <Text style={styles.footer}>Your next journey, with Vaya.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  page: { ...Design.page, flexGrow: 1, paddingTop: 20, paddingBottom: 24 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 22 },
  topLabel: { fontSize: 12, fontWeight: "800", letterSpacing: 1.2, color: C.muted },
  intro: { marginTop: 26, marginBottom: 16 },
  title: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "800",
    letterSpacing: -0.8,
    color: C.text,
  },
  copy: {
    fontSize: 15,
    lineHeight: 22,
    color: C.muted,
    marginTop: 6,
  },
  benefits: {
    marginBottom: 24,
    paddingHorizontal: 18,
    paddingVertical: 4,
    borderRadius: 24,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  benefit: { flexDirection: "row", gap: 14, alignItems: "flex-start", paddingVertical: 16 },
  benefitDivider: { borderTopWidth: 1, borderTopColor: C.divider },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  benefitCopy: { flex: 1 },
  benefitTitle: { fontSize: 15, fontWeight: "700", color: C.text, letterSpacing: -0.2 },
  benefitText: {
    fontSize: 13,
    lineHeight: 19,
    color: C.muted,
    marginTop: 3,
  },
  error: {
    color: C.danger,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "600",
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: C.dangerSoft,
    overflow: "hidden",
  },
  actions: { marginTop: "auto" },
  browse: { minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 8 },
  browseText: { fontSize: 14, color: C.primary, fontWeight: "700" },
  pressed: { opacity: 0.7 },
  footer: {
    textAlign: "center",
    fontSize: 12,
    color: C.muted,
    marginTop: 12,
  },
}));
