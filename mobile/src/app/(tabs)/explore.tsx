import { DriverDashboard } from "@/components/driver-dashboard";
import { ModeSwitch } from "@/components/mode-switch";
import { ScreenState } from "@/components/screen-state";
import { AppIcon, type AppIconName } from "@/components/app-icon";
import { Badge, Button, type BadgeTone } from "@/components/ui/kit";
import { PressableScale, Skeleton, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useState, useCallback } from "react";
import { ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { API_URL } from "@/lib/api";
import { DriverEarnings, fetchDriverEarnings, fetchMobileDriver, MobileDriver, MobileDriverTrip } from "@/lib/auth";
import { initials } from "@/lib/trip-format";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

function statusTone(status: string): BadgeTone {
  if (status === "Approved") return "success";
  if (status === "Rejected" || status === "Suspended") return "danger";
  return "warning";
}

const SETUP_STEPS: { title: string; note: string; icon: AppIconName }[] = [
  { title: "Driver details", note: "Your name, phone and operating area", icon: "profile" },
  { title: "Vehicle verification", note: "Registration, roadworthy and licence documents", icon: "shield" },
  { title: "Start publishing", note: "Offer seats on the trips you already make", icon: "road" },
];

export default function DriverScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ refresh?: string }>();
  const { loading: authLoading, session, passenger, user } = usePassengerAuth();
  const [driver, setDriver] = useState<MobileDriver | null>(null);
  const [trips, setTrips] = useState<MobileDriverTrip[]>([]);
  // Undefined while loading, null when earnings could not be loaded (the dashboard still works).
  const [earnings, setEarnings] = useState<DriverEarnings | null | undefined>(undefined);
  const [loading, setLoading] = useState(Boolean(session));
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const refreshKey = typeof params.refresh === "string" ? params.refresh : "";
  useFocusEffect(
    useCallback(
      () => {
        if (!session) return;
        setLoading(true);
        setError(null);
        let active = true;
        fetchMobileDriver(session)
          .then((r) => {
            if (!active) return;
            setDriver(r.driver);
            setTrips(r.trips);
            if (r.driver?.status === "Approved")
              fetchDriverEarnings(session)
                .then((e) => {
                  if (active) setEarnings(e.earnings);
                })
                .catch(() => {
                  if (active) setEarnings(null);
                });
          })
          .catch((reason: unknown) => {
            if (active)
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to load driver mode",
              );
          })
          .finally(() => {
            if (active) setLoading(false);
          });
        return () => {
          active = false;
        };
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps -- Retry and refresh counters intentionally reload this request.
      [refreshKey, retry, session],
    ),
  );

  if (authLoading || loading)
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.page} accessibilityLabel="Loading driver mode">
          <View style={styles.skeletonHead}>
            <Skeleton style={styles.skeletonAvatar} />
            <View style={styles.flex}>
              <Skeleton style={styles.skeletonLine} />
              <Skeleton style={styles.skeletonLineShort} />
            </View>
          </View>
          <Skeleton style={styles.skeletonHero} />
          <Skeleton style={styles.skeletonGlance} />
          <Skeleton style={styles.skeletonCard} />
        </View>
      </SafeAreaView>
    );
  if (!session) return (
    <SafeAreaView style={styles.safe}>
      <ScreenState icon="car" eyebrow="DRIVE WITH VAYA" title={"More seats.\nMore possibilities."} description={"Offer a seat on journeys you already make. One account for travelling and driving."} action="Sign in" onPress={() => router.push({ pathname: "/auth", params: { next: "/explore" } })} />
    </SafeAreaView>
  );
  if (error)
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.page}>
          <ModeSwitch />
          <Animated.View entering={enter(0)} style={styles.stateCard}>
            <View style={[styles.stateIcon, styles.stateIconDanger]}>
              <AppIcon name="offline" size={24} color={C.danger} />
            </View>
            <Text style={styles.stateTitle}>Driver mode unavailable</Text>
            <Text style={styles.stateCopy}>{error}</Text>
            <Button label="Try again" variant="outline" icon="history" onPress={() => setRetry((count) => count + 1)} style={styles.stateButton} />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    );

  if (!driver) {
    const name = passenger?.name || user?.name || "Vaya passenger";
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
          <ModeSwitch />
          <Animated.View entering={enter(0)}>
            <Text style={styles.eyebrow}>DRIVE WITH VAYA</Text>
            <Text style={styles.title} accessibilityRole="header">Become a driver</Text>
            <Text style={styles.subtitle}>{name}, complete these steps before publishing rides.</Text>
          </Animated.View>

          <Animated.View entering={enter(1)} style={styles.invite}>
            <View style={styles.inviteTop}>
              <View style={styles.flex}>
                <Text style={styles.inviteKicker}>ONE ACCOUNT</Text>
                <Text style={styles.inviteTitle}>Travel and drive with the same profile.</Text>
              </View>
              <View style={styles.inviteIcon}><AppIcon name="car" size={26} color={C.onLime} /></View>
            </View>
            <View style={styles.invitePerks}>
              <Perk icon="verified" label="Verified riders" />
              <Perk icon="wallet" label="Paid via PayFast" />
              <Perk icon="people" label="Share the road" />
            </View>
          </Animated.View>

          <Animated.View entering={enter(2)} style={styles.card}>
            {SETUP_STEPS.map((step, index) => (
              <Step key={step.title} number={index + 1} {...step} first={index === 0} last={index === SETUP_STEPS.length - 1} />
            ))}
          </Animated.View>

          <Animated.View entering={enter(3)}>
            <Button label="Start driver setup" arrow onPress={() => router.push("/driver-application")} style={styles.cta} />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const approved = driver.status === "Approved";

  if (!approved) {
    const verification = driver.verification;
    const progress = verification && verification.requiredCount > 0 ? Math.min(1, verification.uploadedRequiredCount / verification.requiredCount) : 0;
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
          <ModeSwitch />

          <Animated.View entering={enter(0)} style={styles.header}>
            <View style={styles.flex}>
              <Text style={styles.eyebrow}>DRIVER MODE</Text>
              <Text style={styles.title} accessibilityRole="header">Driver verification</Text>
            </View>
            <Badge label={driver.status} tone={statusTone(driver.status)} />
          </Animated.View>

          <Animated.View entering={enter(1)} style={styles.reviewCard}>
            <View style={styles.reviewHead}>
              <View style={styles.reviewAvatar}><Text style={styles.reviewInitials}>{driver.initials || initials(driver.name) || "V"}</Text></View>
              <View style={styles.flex}>
                <Text style={styles.reviewName} numberOfLines={1}>{driver.name}</Text>
                {driver.vehicle ? <Text style={styles.reviewMeta} numberOfLines={1}>{driver.vehicle}</Text> : null}
                {driver.location ? <Text style={styles.reviewMeta} numberOfLines={1}>{driver.location}</Text> : null}
              </View>
            </View>
            <View style={styles.reviewDivider} />
            <View style={styles.checksRow}>
              <AppIcon name="shield" size={18} color={C.lime} />
              <Text style={styles.checks}>{driver.checks}</Text>
            </View>
            {verification ? (
              <View style={styles.progressBlock}>
                <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${progress * 100}%` }]} /></View>
                <Text style={styles.progressText}>{verification.uploadedRequiredCount} of {verification.requiredCount} required documents uploaded</Text>
              </View>
            ) : null}
          </Animated.View>

          <Animated.View entering={enter(2)}>
            <PressableScale
              scaleTo={0.98}
              accessibilityRole="button"
              accessibilityLabel="Verification documents"
              onPress={() => router.push("/driver-verification")}
              style={styles.rowLink}
            >
              <View style={styles.rowIcon}><AppIcon name="document" size={19} color={C.primary} /></View>
              <View style={styles.flex}>
                <Text style={styles.rowLinkTitle}>Verification documents</Text>
                <Text style={styles.rowLinkMeta}>
                  {driver.verification
                    ? `${driver.verification.uploadedRequiredCount}/${driver.verification.requiredCount} uploaded`
                    : driver.checks}
                </Text>
              </View>
              <AppIcon name="onward" size={16} color={C.placeholder} />
            </PressableScale>
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const avatarSource = passenger?.profileImageUrl
    ? { uri: `${API_URL}${passenger.profileImageUrl}`, headers: { "x-vaya-session": session } }
    : null;

  return (
    <SafeAreaView style={styles.safe}>
      <DriverDashboard
        driver={driver}
        trips={trips}
        earnings={earnings}
        modeSwitch={<ModeSwitch />}
        avatarSource={avatarSource}
        onNavigate={(destination) => router.push(destination)}
        onManageRide={(id) => router.push({ pathname: "/driver-trip/[id]", params: { id } })}
      />
    </SafeAreaView>
  );
}

function Perk({ icon, label }: { icon: AppIconName; label: string }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={styles.perk}>
      <AppIcon name={icon} size={16} color={C.lime} />
      <Text style={styles.perkText} numberOfLines={2}>{label}</Text>
    </View>
  );
}

function Step({ number, title, note, icon, first, last }: { number: number; title: string; note: string; icon: AppIconName; first: boolean; last: boolean }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={styles.step}>
      <View style={styles.stepRail}>
        <View style={[styles.stepNumber, first && styles.stepNumberActive]}>
          <Text style={[styles.stepNumberText, first && styles.stepNumberTextActive]}>{number}</Text>
        </View>
        {last ? null : <View style={styles.stepLine} />}
      </View>
      <View style={[styles.stepBody, !last && styles.stepBodyGap]}>
        <View style={styles.flex}>
          <Text style={styles.stepTitle}>{title}</Text>
          <Text style={styles.stepNote}>{note}</Text>
        </View>
        <AppIcon name={icon} size={19} color={first ? C.primary : C.placeholder} />
      </View>
    </View>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  page: { ...Design.page, paddingTop: 8, paddingBottom: 120 },
  flex: { flex: 1 },

  skeletonHead: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 },
  skeletonAvatar: { width: 50, height: 50, borderRadius: 25 },
  skeletonLine: { width: 150, height: 18, borderRadius: 9 },
  skeletonLineShort: { width: 100, height: 12, borderRadius: 6, marginTop: 8 },
  skeletonHero: { height: 230, borderRadius: 28, marginTop: 24 },
  skeletonGlance: { height: 100, borderRadius: 24, marginTop: 14 },
  skeletonCard: { height: 120, borderRadius: 28, marginTop: 14 },

  eyebrow: { color: C.primary, fontSize: 12, fontWeight: "800", letterSpacing: 1.2, marginTop: 12 },
  title: { color: C.text, fontSize: 32, lineHeight: 38, fontWeight: "800", letterSpacing: -1, marginTop: 6 },
  subtitle: { color: C.muted, fontSize: 14, lineHeight: 21, marginTop: 6 },
  header: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 },

  stateCard: { alignItems: "center", marginTop: 24, padding: 24, borderRadius: Design.radius.card, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, boxShadow: t.shadow.card },
  stateIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: C.limeSoft },
  stateIconDanger: { backgroundColor: C.dangerSoft },
  stateTitle: { color: C.text, fontSize: 17, fontWeight: "800", marginTop: 14, textAlign: "center" },
  stateCopy: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 6, textAlign: "center" },
  stateButton: { alignSelf: "stretch", marginTop: 18 },

  // Invitation: the ink card on the "become a driver" page.
  invite: { marginTop: 22, padding: 18, borderRadius: 28, backgroundColor: C.ink, boxShadow: t.shadow.card },
  inviteTop: { flexDirection: "row", alignItems: "flex-start", gap: 14 },
  inviteKicker: { color: C.lime, fontSize: 11.5, fontWeight: "800", letterSpacing: 1 },
  inviteTitle: { color: C.onInk, fontSize: 20, lineHeight: 25, fontWeight: "800", letterSpacing: -0.5, marginTop: 6 },
  inviteIcon: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: C.lime },
  invitePerks: { flexDirection: "row", gap: 8, marginTop: 18 },
  perk: { flex: 1, gap: 8, padding: 12, borderRadius: 16, backgroundColor: C.inkRaised },
  perkText: { color: C.onInk, fontSize: 12.5, lineHeight: 16, fontWeight: "700" },

  card: { marginTop: 14, padding: 18, borderRadius: Design.radius.card, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, boxShadow: t.shadow.card },
  step: { flexDirection: "row", gap: 14 },
  stepRail: { alignItems: "center", width: 32 },
  stepNumber: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: C.field },
  stepNumberActive: { backgroundColor: C.lime },
  stepNumberText: { color: C.muted, fontSize: 14, fontWeight: "800" },
  stepNumberTextActive: { color: C.onLime },
  stepLine: { flex: 1, width: 2, minHeight: 18, marginVertical: 4, borderRadius: 1, backgroundColor: C.divider },
  stepBody: { flex: 1, flexDirection: "row", alignItems: "flex-start", gap: 10, paddingTop: 5 },
  stepBodyGap: { paddingBottom: 18 },
  stepTitle: { color: C.text, fontSize: 16, fontWeight: "700" },
  stepNote: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 3 },
  cta: { marginTop: 22 },

  // Pending review.
  reviewCard: { marginTop: 20, padding: 18, borderRadius: 28, backgroundColor: C.ink, boxShadow: t.shadow.card },
  reviewHead: { flexDirection: "row", alignItems: "center", gap: 14 },
  reviewAvatar: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: C.lime },
  reviewInitials: { color: C.onLime, fontSize: 16, fontWeight: "800" },
  reviewName: { color: C.onInk, fontSize: 18, fontWeight: "800", letterSpacing: -0.4 },
  reviewMeta: { color: C.onInkMuted, fontSize: 13, marginTop: 3 },
  reviewDivider: { height: 1, backgroundColor: C.inkLine, marginVertical: 16 },
  checksRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  checks: { flex: 1, color: C.onInk, fontSize: 15, lineHeight: 22 },
  progressBlock: { marginTop: 16, gap: 8 },
  progressTrack: { height: 6, borderRadius: 3, overflow: "hidden", backgroundColor: C.inkRaised },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: C.lime },
  progressText: { color: C.onInkMuted, fontSize: 12.5 },
  rowLink: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 14, minHeight: 72, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 22, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  rowIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: C.limeSoft },
  rowLinkTitle: { color: C.text, fontSize: 15, fontWeight: "700" },
  rowLinkMeta: { color: C.muted, fontSize: 13, marginTop: 3 },
}));
