import { useTravelMode } from "@/providers/travel-mode-provider";
import DriverProfile from "../driver-profile";
import { ScreenState } from "@/components/screen-state";
import { AppIcon, type AppIconName } from "@/components/app-icon";
import { Badge, Button, IconButton, type BadgeTone } from "@/components/ui/kit";
import { PressableScale, Skeleton, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { haptic } from "@/lib/haptics";
import { initials } from "@/lib/trip-format";
import { Image } from "expo-image";
import { useState, useCallback } from "react";
import { useRouter, useFocusEffect, type Href } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { fetchMarshalProfile, fetchMobileDriver, MobileDriver, type MarshalProfile } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

function joinedValue(value?: string) {
  return value
    ? new Intl.DateTimeFormat("en-ZA", { month: "short", year: "numeric" }).format(new Date(value))
    : "New";
}
function driverTone(status?: string): BadgeTone {
  if (status === "Approved") return "success";
  if (status === "Rejected" || status === "Suspended") return "danger";
  return "warning";
}

type MenuItem = { icon: AppIconName; title: string; subtitle: string; href: Href };

const ACCOUNT: MenuItem[] = [
  { icon: "profile", title: "Personal Details", subtitle: "Name, phone and home city", href: "/profile-edit" },
  { icon: "card", title: "Payment Methods", subtitle: "PayFast checkout and payment activity", href: "/payment-methods" },
  { icon: "lock", title: "Privacy & Security", subtitle: "Photo visibility, location sharing and sign-in", href: "/privacy-security" },
];

const GENERAL: MenuItem[] = [
  { icon: "bell", title: "Notifications", subtitle: "Trip updates and alerts", href: "/notifications" },
  { icon: "help", title: "Help & Support", subtitle: "Answers, support requests and safety", href: "/help-support" },
];

function PassengerProfileScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const { setMode } = useTravelMode();
  const { loading, session, user, passenger, signOut } = usePassengerAuth();
  const [driver, setDriver] = useState<MobileDriver | null>(null);
  // Set when this account loads taxis at a rank for an association.
  const [marshal, setMarshal] = useState<MarshalProfile | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      let active = true;
      fetchMarshalProfile(session)
        .then((r) => {
          if (active) setMarshal(r.marshal);
        })
        .catch(() => {
          if (active) setMarshal(null);
        });
      fetchMobileDriver(session)
        .then((r) => {
          if (active) setDriver(r.driver);
        })
        .catch(() => {
          if (active) setDriver(null);
        });
      return () => {
        active = false;
      };
    }, [session]),
  );
  if (loading)
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.page} accessible accessibilityRole="progressbar" accessibilityLabel="Loading profile">
          <View style={styles.topBar}>
            <Skeleton style={styles.skeletonTitle} />
          </View>
          <Skeleton style={styles.skeletonHero} />
          <Skeleton style={styles.skeletonLabel} />
          <Skeleton style={styles.skeletonGroup} />
        </View>
      </SafeAreaView>
    );
  if (!session) return (
    <SafeAreaView style={styles.safe}>
      <ScreenState icon="profile" eyebrow="YOUR VAYA PROFILE" title={"Make it\nyour journey."} description={"Your details, your bookings and your travel story. Keep it all in one place."} action="Sign in" onPress={() => router.push({ pathname: "/auth", params: { next: "/profile" } })} />
    </SafeAreaView>
  );

  const displayName = passenger?.name || user?.name || "Vaya Passenger";
  const email = passenger?.email || user?.email || "";
  const city = passenger?.city?.trim();
  const imageSource = passenger?.profileImageUrl
    ? {
        uri: `${API_URL}${passenger.profileImageUrl}`,
        headers: { "x-vaya-session": session },
      }
    : null;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={enter(0)} style={styles.topBar}>
          <Text style={styles.title} accessibilityRole="header">
            Profile
          </Text>
          <IconButton
            icon="settings"
            accessibilityLabel="Open settings"
            onPress={() => router.push("/settings")}
          />
        </Animated.View>

        <Animated.View entering={enter(1)} style={styles.hero}>
          <View pointerEvents="none" style={styles.heroGlow} />
          <View style={styles.identity}>
            <View style={styles.ring}>
              <View style={styles.avatar}>
                {imageSource ? (
                  <Image
                    source={imageSource}
                    style={styles.avatarImage}
                    contentFit="cover"
                  />
                ) : (
                  <Text style={styles.avatarText}>{initials(displayName)}</Text>
                )}
              </View>
            </View>
            <View style={styles.flex}>
              <Text style={styles.name} numberOfLines={2}>
                {displayName}
              </Text>
              {email ? (
                <Text style={styles.email} numberOfLines={1}>
                  {email}
                </Text>
              ) : null}
              {city ? (
                <View style={styles.cityRow}>
                  <AppIcon name="pin" size={13} color={C.primary} />
                  <Text style={styles.city} numberOfLines={1}>
                    {city}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <View style={styles.stats}>
            <Stat value={String(passenger?.tripsCount ?? 0)} label="Trips" />
            <View style={styles.statDivider} />
            <Stat value={joinedValue(passenger?.joinedAt)} label="Member since" />
            <View style={styles.statDivider} />
            <Stat value={passenger?.status || "Active"} label="Status" />
          </View>

          <PressableScale
            scaleTo={0.97}
            accessibilityRole="button"
            onPress={() => router.push("/profile-edit")}
            style={styles.edit}
          >
            <AppIcon name="edit" size={15} color={C.text} />
            <Text style={styles.editText}>Edit Profile</Text>
          </PressableScale>
        </Animated.View>

        {marshal ? (
          <Animated.View entering={enter(2)}>
            <Text style={styles.groupLabel}>Taxi rank</Text>
            <View style={styles.group}>
              <MenuRow
                item={{
                  icon: "taxi",
                  title: "Rank marshal",
                  subtitle: marshal.association,
                  href: "/rank-marshal",
                }}
                onPress={() => router.push("/rank-marshal")}
                last
              />
            </View>
          </Animated.View>
        ) : null}

        <Animated.View entering={enter(2)}>
          <Text style={styles.groupLabel}>Account</Text>
          <View style={styles.group}>
            {ACCOUNT.map((item, index) => (
              <MenuRow
                key={item.title}
                item={item}
                onPress={() => router.push(item.href)}
                last={index === ACCOUNT.length - 1}
              />
            ))}
          </View>
        </Animated.View>

        <Animated.View entering={enter(3)}>
          <Text style={styles.groupLabel}>General</Text>
          <View style={styles.group}>
            {GENERAL.map((item, index) => (
              <MenuRow
                key={item.title}
                item={item}
                onPress={() => router.push(item.href)}
                last={index === GENERAL.length - 1}
              />
            ))}
          </View>
        </Animated.View>

        <Animated.View entering={enter(4)}>
          <Text style={styles.groupLabel}>Driver</Text>
          <View style={styles.driverCard}>
            <View pointerEvents="none" style={styles.driverGlow} />
            <View style={styles.driverTop}>
              <View style={styles.driverIcon}>
                <AppIcon name="car" size={20} color={C.onLime} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.driverTitle}>
                  {driver ? "Driver Profile" : "Become a Driver"}
                </Text>
                <Text style={styles.driverNote}>
                  {driver
                    ? driver.vehicle || driver.checks
                    : "Offer rides and earn from trips you already make."}
                </Text>
              </View>
              {driver ? <Badge label={driver.status} tone={driverTone(driver.status)} /> : null}
            </View>
            <Button
              label={driver ? "Switch to Driver Mode" : "Start Driver Setup"}
              arrow
              onPress={() => {
                haptic.tap();
                setMode("driver");
                router.replace("/");
              }}
              style={styles.driverButton}
            />
          </View>
        </Animated.View>

        <Animated.View entering={enter(5)}>
          <Button
            label="Sign Out"
            variant="danger"
            icon="logout"
            onPress={() => void signOut()}
            style={styles.signOut}
          />
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function MenuRow({
  item,
  onPress,
  last,
}: {
  item: MenuItem;
  onPress: () => void;
  last?: boolean;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <>
      <PressableScale
        scaleTo={0.98}
        accessibilityRole="button"
        onPress={onPress}
        style={styles.row}
      >
        <View style={styles.rowIcon}>
          <AppIcon name={item.icon} size={18} color={C.primary} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.rowSubtitle} numberOfLines={1}>
            {item.subtitle}
          </Text>
        </View>
        <AppIcon name="chevron" size={15} color={C.placeholder} />
      </PressableScale>
      {last ? null : <View style={styles.divider} />}
    </>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  page: { ...Design.page, paddingBottom: 120 },
  flex: { flex: 1 },

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 52,
    marginBottom: 14,
  },
  title: {
    color: C.text,
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -0.9,
    flexShrink: 1,
  },

  // Header card: avatar in the accent ring, who you are and a few numbers.
  hero: {
    padding: 18,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  heroGlow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundImage: `radial-gradient(circle at 100% 0%, rgba(212, 255, 58, ${t.dark ? 0.3 : 0.18}) 0%, rgba(212, 255, 58, 0) 62%)`,
  },
  identity: { flexDirection: "row", alignItems: "center", gap: 14 },
  ring: {
    width: 76,
    height: 76,
    borderRadius: 38,
    padding: 3,
    borderWidth: 2,
    borderColor: C.mark,
    boxShadow: t.shadow.button,
  },
  avatar: {
    flex: 1,
    borderRadius: 34,
    overflow: "hidden",
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: { width: "100%", height: "100%" },
  avatarText: { color: C.text, fontSize: 24, fontWeight: "800", letterSpacing: -0.5 },
  name: { color: C.text, fontSize: 22, lineHeight: 27, fontWeight: "800", letterSpacing: -0.6 },
  email: { color: C.muted, fontSize: 13, marginTop: 2 },
  cityRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  city: { flexShrink: 1, color: C.text, fontSize: 13, fontWeight: "600" },

  stats: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 18,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: C.field,
  },
  stat: { flex: 1, alignItems: "center", paddingHorizontal: 6 },
  statDivider: { width: 1, alignSelf: "stretch", marginVertical: 2, backgroundColor: C.border },
  statValue: {
    color: C.text,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.4,
    fontVariant: ["tabular-nums"],
  },
  statLabel: { color: C.muted, fontSize: 12, marginTop: 2 },

  edit: {
    marginTop: 12,
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
    borderRadius: Design.radius.pill,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
  },
  editText: { color: C.text, fontSize: 14, fontWeight: "700" },

  // Settings-style groups.
  groupLabel: {
    color: C.muted,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 26,
    marginBottom: 10,
    marginLeft: 4,
  },
  group: {
    borderRadius: Design.radius.card,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
    boxShadow: t.shadow.card,
    overflow: "hidden",
  },
  row: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: C.surface,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { color: C.text, fontSize: 15, fontWeight: "600" },
  rowSubtitle: { color: C.muted, fontSize: 13, marginTop: 2 },
  divider: { height: 1, marginLeft: 64, backgroundColor: C.divider },

  // Driver invitation / switch.
  driverCard: {
    padding: 18,
    borderRadius: Design.radius.card,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
    boxShadow: t.shadow.card,
  },
  driverGlow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundImage: `radial-gradient(circle at 100% 0%, rgba(212, 255, 58, ${t.dark ? 0.32 : 0.2}) 0%, rgba(212, 255, 58, 0) 60%)`,
  },
  driverTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  driverIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.lime,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: t.shadow.button,
  },
  driverTitle: { color: C.text, fontSize: 17, fontWeight: "800", letterSpacing: -0.4 },
  driverNote: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 3 },
  driverButton: { marginTop: 16 },

  signOut: { marginTop: 28 },

  // Loading placeholders.
  skeletonTitle: { width: 130, height: 32, borderRadius: 10 },
  skeletonHero: { height: 250, borderRadius: 28 },
  skeletonLabel: { width: 90, height: 12, borderRadius: 6, marginTop: 30, marginBottom: 12 },
  skeletonGroup: { height: 200, borderRadius: Design.radius.card },
}));

export default function ProfileScreen() {
  const { mode } = useTravelMode();
  return mode === "driver" ? (
    <DriverProfile embedded />
  ) : (
    <PassengerProfileScreen />
  );
}
