import Constants from "expo-constants";
import { Image } from "expo-image";
import { useRouter, useFocusEffect } from "expo-router";
import { useState, useCallback, useEffect, useRef, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon, type AppIconName } from "@/components/app-icon";
import { Badge, Button, ScreenHeader, type BadgeTone } from "@/components/ui/kit";
import { enter } from "@/components/ui/motion";
import { themedStyles, useColors } from "@/hooks/use-design";
import { fetchMobileDriver, MobileDriver } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { locateCity, openLocationSettings, useCurrentCity } from "@/lib/location";
import { useAppearancePreference, type AppearancePreference } from "@/providers/appearance-provider";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

const SNAP = { damping: 22, stiffness: 260, mass: 0.9, reduceMotion: ReduceMotion.System };
const SEGMENT_PAD = 4;
const APPEARANCES: { value: AppearancePreference; label: string; icon: AppIconName; note: string }[] = [
  { value: "system", label: "System", icon: "appearance", note: "Matches your phone" },
  { value: "light", label: "Light", icon: "sun", note: "Always light" },
  { value: "dark", label: "Dark", icon: "moon", note: "Always dark" },
];

function statusTone(status: string): BadgeTone {
  if (status === "Approved") return "success";
  if (status === "Rejected" || status === "Suspended") return "danger";
  return "warning";
}

export default function SettingsScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const { loading, session, user, passenger, signOut } = usePassengerAuth();
  const [driver, setDriver] = useState<MobileDriver | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      fetchMobileDriver(session)
        .then((r) => setDriver(r.driver))
        .catch(() => setDriver(null));
    }, [session]),
  );
  if (loading)
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.page}>
          <ScreenHeader title="Settings" />
        </View>
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
        </View>
      </SafeAreaView>
    );
  if (!session)
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
          <ScreenHeader title="Settings" />
          <Animated.View entering={enter(0)} style={styles.signIn}>
            <View style={styles.signInIcon}>
              <AppIcon name="profile" size={28} color={C.primary} />
            </View>
            <Text style={styles.signInText}>Sign in to manage your Vaya settings.</Text>
            <Button
              label="Sign In"
              arrow
              onPress={() =>
                router.replace({
                  pathname: "/auth",
                  params: { next: "/settings" },
                })
              }
              style={styles.signInButton}
            />
          </Animated.View>
          <Animated.View entering={enter(1)}>
            <Preferences />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    );

  const name = passenger?.name || user?.name || "Vaya member";
  const email = passenger?.email || user?.email || "";
  const imageSource = passenger?.profileImageUrl
    ? {
        uri: `${API_URL}${passenger.profileImageUrl}`,
        headers: { "x-vaya-session": session },
      }
    : null;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const version = Constants.expoConfig?.version ?? "1.0.0";

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Settings" />

        <Animated.View entering={enter(0)} style={styles.account}>
          <View style={styles.avatar}>
            {imageSource ? (
              <Image source={imageSource} style={styles.avatarImage} contentFit="cover" />
            ) : (
              <Text style={styles.avatarText}>{initials}</Text>
            )}
          </View>
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            {email ? (
              <Text style={styles.email} numberOfLines={1}>
                {email}
              </Text>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            hitSlop={6}
            onPress={() => router.push("/profile-edit")}
            style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}
          >
            <AppIcon name="edit" size={14} color={C.primary} />
            <Text style={styles.edit}>Edit</Text>
          </Pressable>
        </Animated.View>

        <Animated.View entering={enter(1)}>
          <Text style={styles.section}>ACCOUNT</Text>
          <View style={styles.group}>
            <Row icon="profile" title="Account" onPress={() => router.push("/profile-edit")} />
            <Row icon="card" title="Payment Methods" onPress={() => router.push("/payment-methods")} />
            <Row icon="lock" title="Privacy & Security" onPress={() => router.push("/privacy-security")} />
            <Row icon="bell" title="Notifications" onPress={() => router.push("/notifications")} last />
          </View>
        </Animated.View>

        <Animated.View entering={enter(2)}>
          <Preferences />
        </Animated.View>

        {driver ? (
          <Animated.View entering={enter(3)}>
            <Text style={styles.section}>DRIVER</Text>
            <View style={styles.group}>
              <Row
                icon="verified"
                title="Verification"
                trailing={
                  <View>
                    <Badge label={driver.status} tone={statusTone(driver.status)} />
                  </View>
                }
                onPress={() => router.push("/driver-verification")}
              />
              <Row
                icon="car"
                title="Vehicles"
                value={String(driver.vehicles?.length ?? 0)}
                onPress={() => router.push("/driver-vehicle")}
                last
              />
            </View>
          </Animated.View>
        ) : null}

        <Animated.View entering={enter(4)}>
          <Text style={styles.section}>SUPPORT</Text>
          <View style={styles.group}>
            <Row icon="shield" title="Safety" onPress={() => router.push("/profile-safety")} />
            <Row icon="help" title="Help & Support" onPress={() => router.push("/help-support")} />
            <InfoRow icon="info" title="Version" value={version} last />
          </View>
        </Animated.View>

        <Animated.View entering={enter(5)}>
          <Button label="Sign Out" variant="danger" icon="logout" onPress={() => void signOut()} style={styles.signOut} />
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Appearance and location: available whether or not the person is signed in. */
function Preferences() {
  const styles = useStyles();
  return (
    <>
      <Text style={styles.section}>APPEARANCE</Text>
      <View style={styles.group}>
        <AppearanceControl />
      </View>
      <Text style={styles.section}>PREFERENCES</Text>
      <View style={styles.group}>
        <LocationRow />
        <InfoRow icon="globe" title="Language" value="English" last />
      </View>
    </>
  );
}

/** System / Light / Dark, with an indicator that springs to the chosen option. Re-themes the app live. */
function AppearanceControl() {
  const styles = useStyles();
  const C = useColors();
  const { preference, setPreference } = useAppearancePreference();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const placedFor = useRef(0);
  const index = Math.max(
    0,
    APPEARANCES.findIndex((option) => option.value === preference),
  );
  const segment = width > 0 ? (width - SEGMENT_PAD * 2) / APPEARANCES.length : 0;

  useEffect(() => {
    if (!segment) return;
    const target = index * segment;
    // Jump into place on first layout (or a resize); spring when the choice changes.
    if (placedFor.current !== segment) {
      placedFor.current = segment;
      x.set(target);
    } else {
      x.set(withSpring(target, SNAP));
    }
  }, [index, segment, x]);

  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  function choose(value: AppearancePreference) {
    if (value === preference) return;
    haptic.select();
    setPreference(value);
  }

  return (
    <View style={styles.appearance}>
      <View style={styles.appearanceHead}>
        <RowIcon icon="appearance" accent />
        <View style={styles.flex}>
          <Text style={styles.rowTitle}>Appearance</Text>
          <Text style={styles.rowSubtitle}>{APPEARANCES[index].note}</Text>
        </View>
      </View>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Appearance"
        style={styles.segments}
        onLayout={(event) => {
          const next = event.nativeEvent.layout.width;
          if (Math.abs(next - width) > 0.5) setWidth(next);
        }}
      >
        {segment ? (
          <Animated.View pointerEvents="none" style={[styles.segmentIndicator, { width: segment }, indicator]} />
        ) : null}
        {APPEARANCES.map((option) => {
          const selected = option.value === preference;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: selected }}
              onPress={() => choose(option.value)}
              style={styles.segment}
            >
              <AppIcon name={option.icon} size={16} color={selected ? C.onLime : C.muted} />
              <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Whether Vaya knows the person's town; tapping finds it again or opens the system settings. */
function LocationRow() {
  const C = useColors();
  const location = useCurrentCity();
  const blocked = location.status === "denied" && !location.canAsk;
  const subtitle =
    location.status === "ready"
      ? location.city
        ? `On · ${location.place ?? location.city}`
        : "On"
      : location.status === "locating"
        ? "Finding you…"
        : location.status === "denied"
          ? "Off"
          : "Find rides near you";

  // Refresh the status quietly (no prompt) whenever Settings is shown.
  useFocusEffect(
    useCallback(() => {
      void locateCity();
    }, []),
  );

  function onPress() {
    haptic.tap();
    if (blocked) openLocationSettings();
    else void locateCity({ ask: true, force: true });
  }

  return (
    <Row
      icon="locate"
      title="Location"
      subtitle={subtitle}
      accent={location.status === "ready"}
      accessibilityLabel={`Location, ${subtitle}`}
      accessibilityHint={blocked ? "Opens your phone's settings to allow location" : "Finds your town to show rides near you"}
      trailing={location.status === "locating" ? <ActivityIndicator size="small" color={C.primary} /> : undefined}
      onPress={onPress}
    />
  );
}

function RowIcon({ icon, accent = false }: { icon: AppIconName; accent?: boolean }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={[styles.tile, accent && styles.tileAccent]}>
      <AppIcon name={icon} size={18} color={accent ? C.primary : C.text} />
    </View>
  );
}

function Row({
  icon,
  title,
  subtitle,
  value,
  trailing,
  accent,
  onPress,
  last,
  accessibilityLabel,
  accessibilityHint,
}: {
  icon: AppIconName;
  title: string;
  subtitle?: string;
  value?: string;
  trailing?: ReactNode;
  accent?: boolean;
  onPress: () => void;
  last?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      >
        <RowIcon icon={icon} accent={accent} />
        <View style={styles.flex}>
          <Text style={styles.rowTitle}>{title}</Text>
          {subtitle ? (
            <Text style={styles.rowSubtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {value ? <Text style={styles.rowValue}>{value}</Text> : null}
        {trailing}
        <AppIcon name="chevron" size={16} color={C.placeholder} />
      </Pressable>
      {last ? null : <View style={styles.divider} />}
    </>
  );
}

function InfoRow({ icon, title, value, last }: { icon: AppIconName; title: string; value: string; last?: boolean }) {
  const styles = useStyles();
  return (
    <>
      <View style={styles.row}>
        <RowIcon icon={icon} />
        <Text style={[styles.rowTitle, styles.flex]}>{title}</Text>
        <Text style={styles.rowValue}>{value}</Text>
      </View>
      {last ? null : <View style={styles.divider} />}
    </>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  page: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 40,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },

  signIn: {
    marginTop: 16,
    alignItems: "center",
    padding: 22,
    backgroundColor: C.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  signInIcon: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  signInText: { color: C.text, fontSize: 16, fontWeight: "700", textAlign: "center", marginTop: 14, letterSpacing: -0.2 },
  signInButton: { alignSelf: "stretch", marginTop: 18 },

  account: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    backgroundColor: C.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    overflow: "hidden",
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: { width: "100%", height: "100%" },
  avatarText: { color: C.primaryDark, fontSize: 17, fontWeight: "800" },
  name: { color: C.text, fontSize: 17, fontWeight: "800", letterSpacing: -0.3 },
  email: { color: C.muted, fontSize: 13, marginTop: 2 },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: C.field,
  },
  edit: { color: C.primary, fontSize: 13, fontWeight: "700" },

  section: {
    color: C.muted,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.6,
    marginTop: 26,
    marginBottom: 10,
    marginLeft: 4,
  },
  group: {
    backgroundColor: C.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
    overflow: "hidden",
  },
  row: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rowPressed: { backgroundColor: C.field },
  divider: { height: 1, marginLeft: 62, backgroundColor: C.divider },
  tile: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  tileAccent: { backgroundColor: C.limeSoft },
  rowTitle: { color: C.text, fontSize: 15, fontWeight: "600" },
  rowSubtitle: { color: C.muted, fontSize: 13, marginTop: 2 },
  rowValue: { color: C.muted, fontSize: 14, fontWeight: "600" },

  appearance: { padding: 14, gap: 14 },
  appearanceHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  segments: {
    flexDirection: "row",
    padding: SEGMENT_PAD,
    borderRadius: 16,
    backgroundColor: C.field,
  },
  segmentIndicator: {
    position: "absolute",
    top: SEGMENT_PAD,
    bottom: SEGMENT_PAD,
    left: SEGMENT_PAD,
    borderRadius: 12,
    backgroundColor: C.lime,
    boxShadow: t.shadow.button,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 12,
  },
  segmentText: { color: C.muted, fontSize: 14, fontWeight: "600" },
  segmentTextSelected: { color: C.onLime, fontWeight: "700" },

  signOut: { marginTop: 28 },
}));
