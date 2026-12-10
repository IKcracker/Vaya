import { AppIcon, type AppIconName } from "@/components/app-icon";
import { ModeSwitch } from "@/components/mode-switch";
import { VehicleCard } from "@/components/vehicle-card";
import {
  Badge,
  Button,
  IconButton,
  SectionHeader,
  type BadgeTone,
} from "@/components/ui/kit";
import { PressableScale, Skeleton, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors, useDesign } from "@/hooks/use-design";
import { Image } from "expo-image";
import { useState, useCallback, type ReactNode } from "react";
import { useRouter, useFocusEffect } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { fetchMobileDriver, MobileDriver } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

function driverTone(status?: string): BadgeTone {
  if (status === "Approved") return "success";
  if (status === "Rejected" || status === "Suspended") return "danger";
  return "warning";
}

function reviewDate(value: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export default function DriverProfileScreen({
  embedded = false,
}: {
  embedded?: boolean;
}) {
  const styles = useStyles();
  const { color: C, dark } = useDesign();
  const [retryVersion, setRetryVersion] = useState(0);
  const router = useRouter();
  const { session, passenger } = usePassengerAuth();
  const [driver, setDriver] = useState<MobileDriver | null>(null);
  const [loading, setLoading] = useState(Boolean(session));
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(
      () => {
        if (!session) return;
        setLoading(true);
        setError(null);
        let active = true;
        fetchMobileDriver(session)
          .then((response) => {
            if (active) setDriver(response.driver);
          })
          .catch((reason) => {
            if (active)
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to load your driver profile",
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
      [session, retryVersion],
    ),
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View
          style={[styles.page, embedded && styles.pageEmbedded]}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Loading driver profile"
        >
          <View style={styles.topBar}>
            <Skeleton style={styles.skeletonTitle} />
          </View>
          <Skeleton style={styles.skeletonHero} />
          <Skeleton style={styles.skeletonLabel} />
          <Skeleton style={styles.skeletonGroup} />
        </View>
      </SafeAreaView>
    );
  }

  if (!driver || !session) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Animated.View entering={enter(0)} style={styles.stateCard}>
            <View style={styles.stateIcon}>
              <AppIcon
                name={error ? "alert" : "car"}
                size={26}
                color={C.primary}
              />
            </View>
            <Text style={styles.stateTitle} accessibilityRole="header">
              {error ? "Unable to load profile" : "Driver profile unavailable"}
            </Text>
            {error ? (
              <>
                <Text style={styles.stateText}>{error}</Text>
                <Button
                  label="Try again"
                  variant="outline"
                  onPress={() => setRetryVersion((v) => v + 1)}
                  style={styles.stateButton}
                />
              </>
            ) : null}
            <Button
              label="Open driver mode"
              arrow
              onPress={() => router.replace("/explore")}
              style={styles.stateButton}
            />
          </Animated.View>
        </View>
      </SafeAreaView>
    );
  }

  const imageSource = passenger?.profileImageUrl
    ? {
        uri: `${API_URL}${passenger.profileImageUrl}`,
        headers: { "x-vaya-session": session },
      }
    : null;
  const vehicles = driver.vehicles ?? [];
  const approved = driver.status === "Approved";
  const initials =
    driver.initials ||
    driver.name
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  const memberSince = driver.stats?.memberSince
    ? new Intl.DateTimeFormat("en-ZA", {
        month: "short",
        year: "numeric",
      }).format(new Date(driver.stats.memberSince))
    : "Not available";
  const reviews = driver.reviews ?? [];

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={[styles.page, embedded && styles.pageEmbedded]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={enter(0)} style={styles.topBar}>
          {embedded ? null : (
            <IconButton
              icon="back"
              accessibilityLabel="Go back"
              onPress={() => router.back()}
            />
          )}
          <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
            Driver profile
          </Text>
          {embedded ? (
            <IconButton
              icon="settings"
              accessibilityLabel="Open settings"
              onPress={() => router.push("/settings")}
            />
          ) : null}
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
                  <Text style={styles.avatarText}>{initials}</Text>
                )}
              </View>
            </View>
            <View style={styles.flex}>
              <Text style={styles.name} numberOfLines={2}>
                {driver.name}
              </Text>
              {approved ? (
                <View style={styles.verified}>
                  <AppIcon name="verified" size={14} color={C.lime} />
                  <Text style={styles.verifiedText}>Verified Driver</Text>
                </View>
              ) : (
                <View style={styles.statusBadge}>
                  <Badge label={driver.status} tone={driverTone(driver.status)} />
                </View>
              )}
              <View style={styles.ratingRow}>
                <AppIcon name="star" size={14} color={C.lime} />
                <Text style={styles.rating} numberOfLines={1}>
                  {driver.stats?.ratingAverage
                    ? `${driver.stats.ratingAverage.toFixed(1)} (${driver.stats.ratingCount} review${driver.stats.ratingCount === 1 ? "" : "s"})`
                    : "No ratings yet"}{" "}
                  · {driver.stats?.yearsDriving ?? 0}+ years
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.stats}>
            <Stat value={String(driver.stats?.totalTrips ?? 0)} label="Trips" />
            <View style={styles.statDivider} />
            <Stat
              value={String(driver.stats?.completedTrips ?? 0)}
              label="Completed"
            />
            <View style={styles.statDivider} />
            <Stat value={String(driver.stats?.yearsDriving ?? 0)} label="Years" />
          </View>

          <PressableScale
            scaleTo={0.97}
            accessibilityRole="button"
            onPress={() => router.push("/profile-edit")}
            style={styles.edit}
          >
            <AppIcon name="edit" size={15} color={C.onInk} />
            <Text style={styles.editText}>Edit Profile</Text>
          </PressableScale>
        </Animated.View>

        <Animated.View entering={enter(2)}>
          <Text style={styles.groupLabel}>Driver details</Text>
          <View style={styles.group}>
            <DetailRow icon="pin" label="Operating area">
              <Text style={styles.detailValue} numberOfLines={1}>
                {driver.location}
              </Text>
            </DetailRow>
            <View style={styles.divider} />
            <DetailRow icon="shield" label="Verification">
              <Badge label={driver.status} tone={driverTone(driver.status)} />
            </DetailRow>
            <View style={styles.divider} />
            <DetailRow icon="calendar" label="Member since">
              <Text style={styles.detailValue} numberOfLines={1}>
                {memberSince}
              </Text>
            </DetailRow>
          </View>
        </Animated.View>

        <Animated.View entering={enter(3)}>
          <SectionHeader
            title="Recent reviews"
            description={
              driver.stats?.ratingAverage
                ? `${driver.stats.ratingAverage.toFixed(1)} average from ${driver.stats.ratingCount} review${driver.stats.ratingCount === 1 ? "" : "s"}`
                : undefined
            }
          />
          {reviews.length ? (
            <View style={styles.reviews}>
              {reviews.map((review, index) => {
                const stars = Math.max(1, Math.min(5, Math.round(review.rating)));
                return (
                  <View
                    key={`${review.createdAt}-${index}`}
                    style={styles.reviewCard}
                  >
                    <View style={styles.reviewTop}>
                      <View
                        style={styles.stars}
                        accessible
                        accessibilityLabel={`${stars} out of 5 stars`}
                      >
                        {[1, 2, 3, 4, 5].map((slot) => (
                          <AppIcon
                            key={slot}
                            name="star"
                            size={15}
                            color={slot <= stars ? C.mark : dark ? C.inkLine : C.border}
                          />
                        ))}
                      </View>
                      <Text style={styles.reviewDate}>
                        {reviewDate(review.createdAt)}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.reviewComment,
                        !review.comment && styles.reviewEmpty,
                      ]}
                    >
                      {review.comment || "No written comment"}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.reviewCard}>
              <View style={styles.reviewNone}>
                <View style={styles.rowIcon}>
                  <AppIcon name="star" size={18} color={C.primary} />
                </View>
                <Text style={styles.reviewNoneText}>
                  No passenger reviews yet.
                </Text>
              </View>
            </View>
          )}
        </Animated.View>

        <Animated.View entering={enter(4)}>
          <SectionHeader
            title={`Vehicles (${vehicles.length})`}
            action="View all"
            onAction={() => router.push("/driver-vehicle")}
          />
          <View style={styles.vehicles}>
            {vehicles.length ? (
              vehicles.map((vehicle) => (
                <VehicleCard
                  key={vehicle.id}
                  vehicle={vehicle}
                  onVerify={() =>
                    router.push({
                      pathname: "/driver-verification",
                      params: { vehicleId: vehicle.id },
                    })
                  }
                  onManage={() => router.push("/driver-vehicle")}
                />
              ))
            ) : (
              <View style={styles.emptyVehicle}>
                <View style={styles.stateIcon}>
                  <AppIcon name="car" size={24} color={C.primary} />
                </View>
                <Text style={styles.stateText}>
                  Add a vehicle to begin offering rides.
                </Text>
                <Button
                  label="Add vehicle"
                  icon="plus"
                  onPress={() => router.push("/add-vehicle")}
                  style={styles.stateButton}
                />
              </View>
            )}
          </View>
        </Animated.View>

        <Animated.View entering={enter(5)}>
          <Text style={styles.groupLabel}>Driving</Text>
          <View style={styles.group}>
            <MenuRow
              icon="road"
              title="My Rides"
              subtitle="Upcoming and past trips you publish"
              onPress={() => router.push("/driver-rides")}
            />
          </View>
          <View style={styles.modeSwitch}>
            <ModeSwitch />
          </View>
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

/** Read-only row in the driver details group: icon tile, label and value. */
function DetailRow({
  icon,
  label,
  children,
}: {
  icon: AppIconName;
  label: string;
  children: ReactNode;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={styles.row}>
      <View style={styles.rowIcon}>
        <AppIcon name={icon} size={18} color={C.primary} />
      </View>
      <Text style={styles.rowTitle} numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.detailEnd}>{children}</View>
    </View>
  );
}

function MenuRow({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: AppIconName;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <PressableScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={styles.row}
    >
      <View style={styles.rowIcon}>
        <AppIcon name={icon} size={18} color={C.primary} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.rowSubtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <AppIcon name="chevron" size={15} color={C.placeholder} />
    </PressableScale>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  page: Design.page,
  pageEmbedded: { paddingBottom: 130 },
  flex: { flex: 1 },
  center: {
    flex: 1,
    justifyContent: "center",
    padding: 20,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 52,
    marginBottom: 14,
  },
  title: {
    flex: 1,
    color: C.text,
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -0.9,
  },

  // Ink hero: who the driver is and their numbers.
  hero: {
    padding: 18,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: C.ink,
    borderWidth: t.dark ? 1 : 0,
    borderColor: C.border,
    boxShadow: t.shadow.float,
  },
  heroGlow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundImage:
      "radial-gradient(circle at 100% 0%, rgba(212, 255, 58, 0.22) 0%, rgba(212, 255, 58, 0) 60%)",
  },
  identity: { flexDirection: "row", alignItems: "center", gap: 14 },
  ring: {
    width: 80,
    height: 80,
    borderRadius: 40,
    padding: 3,
    borderWidth: 2,
    borderColor: C.lime,
  },
  avatar: {
    flex: 1,
    borderRadius: 36,
    overflow: "hidden",
    backgroundColor: C.lime,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: { width: "100%", height: "100%" },
  avatarText: { color: C.onLime, fontSize: 25, fontWeight: "800", letterSpacing: -0.5 },
  name: { color: C.onInk, fontSize: 22, lineHeight: 27, fontWeight: "800", letterSpacing: -0.6 },
  verified: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Design.radius.pill,
    backgroundColor: C.inkRaised,
  },
  verifiedText: { color: C.lime, fontSize: 12, fontWeight: "700" },
  statusBadge: { marginTop: 6 },
  ratingRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 8 },
  rating: { flexShrink: 1, color: C.onInkMuted, fontSize: 13, fontWeight: "600" },

  stats: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 18,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: C.inkRaised,
  },
  stat: { flex: 1, alignItems: "center", paddingHorizontal: 6 },
  statDivider: { width: 1, alignSelf: "stretch", marginVertical: 2, backgroundColor: C.inkLine },
  statValue: {
    color: C.onInk,
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.6,
    fontVariant: ["tabular-nums"],
  },
  statLabel: { color: C.onInkMuted, fontSize: 12, marginTop: 2 },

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
    borderColor: C.inkLine,
    backgroundColor: C.inkRaised,
  },
  editText: { color: C.onInk, fontSize: 14, fontWeight: "700" },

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
    minHeight: 60,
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
  rowTitle: { flexShrink: 1, color: C.text, fontSize: 15, fontWeight: "600" },
  rowSubtitle: { color: C.muted, fontSize: 13, marginTop: 2 },
  detailEnd: { flex: 1, flexDirection: "row", justifyContent: "flex-end" },
  detailValue: { flexShrink: 1, color: C.muted, fontSize: 14, fontWeight: "600", textAlign: "right" },
  divider: { height: 1, marginLeft: 64, backgroundColor: C.divider },

  modeSwitch: { marginTop: 8 },

  // Reviews.
  reviews: { gap: 10 },
  reviewCard: {
    padding: 16,
    borderRadius: 20,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  reviewTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  stars: { flexDirection: "row", gap: 2 },
  reviewDate: { color: C.placeholder, fontSize: 12, fontWeight: "600" },
  reviewComment: { color: C.text, fontSize: 14, lineHeight: 21, marginTop: 8 },
  reviewEmpty: { color: C.muted, fontStyle: "italic" },
  reviewNone: { flexDirection: "row", alignItems: "center", gap: 12 },
  reviewNoneText: { flex: 1, color: C.muted, fontSize: 14, lineHeight: 21 },

  // Vehicles.
  vehicles: { gap: 16 },
  emptyVehicle: {
    alignItems: "center",
    paddingHorizontal: 22,
    paddingVertical: 24,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },

  // Unavailable and error states.
  stateCard: {
    alignItems: "center",
    padding: 24,
    paddingTop: 30,
    borderRadius: 28,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  stateIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginBottom: 16,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  stateTitle: {
    color: C.text,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.5,
    textAlign: "center",
  },
  stateText: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 6,
    maxWidth: 300,
  },
  stateButton: { alignSelf: "stretch", marginTop: 16 },

  // Loading placeholders.
  skeletonTitle: { width: 190, height: 32, borderRadius: 10 },
  skeletonHero: { height: 250, borderRadius: 28 },
  skeletonLabel: { width: 120, height: 12, borderRadius: 6, marginTop: 30, marginBottom: 12 },
  skeletonGroup: { height: 190, borderRadius: Design.radius.card },
}));
