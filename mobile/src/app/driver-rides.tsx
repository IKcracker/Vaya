import { AppIcon } from "@/components/app-icon";
import {
  Badge,
  Button,
  IconButton,
  RouteDot,
  RouteLine,
  type BadgeTone,
} from "@/components/ui/kit";
import { PressableScale, Skeleton, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { haptic } from "@/lib/haptics";
import { useEffect, useMemo, useState, useCallback } from "react";
import { useRouter, useFocusEffect } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import Animated, {
  ReduceMotion,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { fetchMobileDriver, MobileDriverTrip } from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

type Tab = "active" | "history";

const SEGMENTS: { key: Tab; label: string }[] = [
  { key: "active", label: "Upcoming" },
  { key: "history", label: "Past" },
];

// Segmented control geometry: the track's inner padding and the gap between segments.
const SEGMENT_PAD = 4;
const SEGMENT_GAP = 4;
const SNAP = { damping: 22, stiffness: 260, mass: 0.9, reduceMotion: ReduceMotion.System };

function formatDeparture(value: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

/** Trip statuses shown with the kit's Badge tones. */
function statusTone(status: string): BadgeTone {
  if (["Scheduled", "On schedule", "Boarding"].includes(status)) return "lime";
  if (status === "Cancelled") return "danger";
  return "neutral";
}

export default function DriverRidesScreen({
  embedded = false,
}: {
  embedded?: boolean;
}) {
  const styles = useStyles();
  const C = useColors();
  const [retryVersion, setRetryVersion] = useState(0);
  const router = useRouter();
  const { session } = usePassengerAuth();
  const [trips, setTrips] = useState<MobileDriverTrip[]>([]);
  const [loading, setLoading] = useState(Boolean(session));
  const [tab, setTab] = useState<Tab>("active");
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(
    useCallback(
      () => {
        if (!session) return;
        setLoading(true);
        setError(null);
        let active = true;
        fetchMobileDriver(session)
          .then((r) => {
            if (active) setTrips(r.trips);
          })
          .catch((reason: unknown) => {
            if (active)
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to load rides",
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
  const data = useMemo(
    () =>
      trips.filter((t) =>
        tab === "active"
          ? !["Completed", "Cancelled"].includes(t.status)
          : ["Completed", "Cancelled"].includes(t.status),
      ),
    [tab, trips],
  );
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={[styles.page, embedded && styles.pageEmbedded]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <IconButton
            icon="back"
            accessibilityLabel="Go back"
            onPress={() => (embedded ? router.replace("/") : router.back())}
          />
          <IconButton
            icon="plus"
            tone="lime"
            accessibilityLabel="Publish a ride"
            onPress={() => router.push("/driver-publish")}
          />
        </View>
        <Animated.View entering={enter(0)}>
          <Text style={styles.title} accessibilityRole="header">
            My rides
          </Text>
          <Text style={styles.subtitle}>
            Trips you publish, the seats booked and your fares.
          </Text>
        </Animated.View>
        <Animated.View entering={enter(1)}>
          <Segments value={tab} onChange={setTab} />
        </Animated.View>

        <View style={styles.content}>
          {loading ? (
            <View
              style={styles.list}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel="Loading your rides"
            >
              {[0, 1].map((slot) => (
                <View key={slot} style={styles.card}>
                  <View style={styles.cardTop}>
                    <Skeleton style={styles.skeletonPill} />
                    <Skeleton style={styles.skeletonBadge} />
                  </View>
                  <Skeleton style={[styles.skeletonLine, styles.skeletonWide]} />
                  <Skeleton style={[styles.skeletonLine, styles.skeletonNarrow]} />
                  <Skeleton style={styles.skeletonBar} />
                </View>
              ))}
            </View>
          ) : error ? (
            <Animated.View entering={enter(2)} style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <AppIcon name="alert" size={24} color={C.primary} />
              </View>
              <Text style={styles.emptyTitle}>Rides unavailable</Text>
              <Text style={styles.emptyText}>{error}</Text>
              <Button
                label="Try again"
                variant="outline"
                onPress={() => setRetryVersion((v) => v + 1)}
                style={styles.emptyButton}
              />
            </Animated.View>
          ) : data.length ? (
            <View style={styles.list}>
              {data.map((trip, index) => (
                <Animated.View key={trip.id} entering={enter(Math.min(index + 2, 6))}>
                  <RideCard
                    trip={trip}
                    onPress={() =>
                      router.push({
                        pathname: "/driver-trip/[id]",
                        params: { id: trip.id },
                      })
                    }
                  />
                </Animated.View>
              ))}
            </View>
          ) : (
            <Animated.View entering={enter(2)} style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <AppIcon
                  name={tab === "active" ? "road" : "history"}
                  size={24}
                  color={C.primary}
                />
              </View>
              <Text style={styles.emptyTitle}>
                {tab === "active" ? "No upcoming rides" : "No ride history yet"}
              </Text>
              <Text style={styles.emptyText}>
                {tab === "active"
                  ? "Publish a verified trip and it will appear here."
                  : "Completed and cancelled rides will appear here."}
              </Text>
              {tab === "active" ? (
                <Button
                  label="Publish a ride"
                  icon="plus"
                  arrow
                  onPress={() => router.push("/driver-publish")}
                  style={styles.emptyButton}
                />
              ) : null}
            </Animated.View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Upcoming / Past switch: a lime pill springs between the segments. */
function Segments({ value, onChange }: { value: Tab; onChange: (key: Tab) => void }) {
  const styles = useStyles();
  const index = SEGMENTS.findIndex((segment) => segment.key === value);
  const position = useSharedValue(index);
  const cell = useSharedValue(0);
  useEffect(() => {
    position.set(withSpring(index, SNAP));
  }, [index, position]);
  const indicator = useAnimatedStyle(() => ({
    width: cell.get(),
    opacity: cell.get() > 0 ? 1 : 0,
    transform: [{ translateX: position.get() * (cell.get() + SEGMENT_GAP) }],
  }));
  return (
    <View
      style={styles.segments}
      accessibilityRole="tablist"
      onLayout={(event) =>
        cell.set(
          (event.nativeEvent.layout.width - SEGMENT_PAD * 2 - SEGMENT_GAP * (SEGMENTS.length - 1)) /
            SEGMENTS.length,
        )
      }
    >
      <Animated.View pointerEvents="none" style={[styles.segmentIndicator, indicator]} />
      {SEGMENTS.map((segment, slot) => {
        const selected = value === segment.key;
        return (
          <Pressable
            key={segment.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) haptic.select();
              onChange(segment.key);
            }}
            style={({ pressed }) => [styles.segment, pressed && !selected && styles.pressed]}
          >
            <SegmentLabel label={segment.label} slot={slot} position={position} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Segment text that fades to dark as the pill slides under it. */
function SegmentLabel({ label, slot, position }: { label: string; slot: number; position: SharedValue<number> }) {
  const styles = useStyles();
  const C = useColors();
  const on = C.onLime;
  const off = C.muted;
  const tint = useAnimatedStyle(() => ({
    color: interpolateColor(Math.min(1, Math.abs(position.get() - slot)), [0, 1], [on, off]),
  }));
  return <Animated.Text style={[styles.segmentText, tint]}>{label}</Animated.Text>;
}

/** Ride card: departure, status, route rail, fare, seats booked and the vehicle. */
function RideCard({ trip, onPress }: { trip: MobileDriverTrip; onPress: () => void }) {
  const styles = useStyles();
  const C = useColors();
  const booked = trip.seatCapacity > 0 ? Math.min(1, trip.seatsBooked / trip.seatCapacity) : 0;
  return (
    <PressableScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${trip.route}, ${formatDeparture(trip.departureAt)}, ${trip.status}. ${trip.seatsBooked} of ${trip.seatCapacity} seats booked, ${trip.fare}`}
      onPress={onPress}
      style={styles.card}
    >
      <View style={styles.cardTop}>
        <View style={styles.datePill}>
          <AppIcon name="clock" size={13} color={C.text} />
          <Text style={styles.datePillText} numberOfLines={1}>
            {formatDeparture(trip.departureAt)}
          </Text>
        </View>
        <Badge label={trip.status} tone={statusTone(trip.status)} />
      </View>

      <View style={styles.routeRow}>
        {trip.from && trip.to ? (
          <View style={styles.route}>
            <View style={styles.stop}>
              <View style={styles.stopMarker}>
                <RouteDot kind="origin" />
              </View>
              <Text style={[styles.city, styles.flex]} numberOfLines={1}>
                {trip.from}
              </Text>
            </View>
            <View style={styles.stopMarker}>
              <RouteLine height={14} />
            </View>
            <View style={styles.stop}>
              <View style={styles.stopMarker}>
                <RouteDot kind="destination" />
              </View>
              <Text style={[styles.city, styles.flex]} numberOfLines={1}>
                {trip.to}
              </Text>
            </View>
          </View>
        ) : (
          <Text style={[styles.city, styles.route]}>{trip.route}</Text>
        )}
        <View style={styles.fareBox}>
          <Text style={styles.fare} numberOfLines={1}>
            {trip.fare}
          </Text>
          <Text style={styles.fareNote}>per seat</Text>
        </View>
      </View>

      <View style={styles.seats}>
        <View style={styles.seatsHead}>
          <AppIcon name="seat" size={14} color={C.primary} />
          <Text style={styles.seatsText}>
            {trip.seatsBooked}/{trip.seatCapacity} booked
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${booked * 100}%` }]} />
        </View>
      </View>

      <View style={styles.footer}>
        <AppIcon name="car" size={16} color={C.muted} />
        <Text style={styles.vehicle} numberOfLines={1}>
          {trip.vehicle || "Vehicle"}
        </Text>
        {trip.vehicleRegistration ? (
          <View style={styles.plate}>
            <Text style={styles.plateText} numberOfLines={1}>
              {trip.vehicleRegistration}
            </Text>
          </View>
        ) : null}
        <AppIcon name="chevron" size={15} color={C.placeholder} />
      </View>
    </PressableScale>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  page: { ...Design.page, paddingTop: 14 },
  pageEmbedded: { paddingBottom: 130 },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },

  header: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  title: {
    color: C.text,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "800",
    letterSpacing: -1.1,
    marginTop: 14,
  },
  subtitle: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },

  // Segmented control
  segments: {
    flexDirection: "row",
    gap: SEGMENT_GAP,
    marginTop: 22,
    padding: SEGMENT_PAD,
    borderRadius: Design.radius.pill,
    backgroundColor: C.field,
    borderWidth: t.dark ? 1 : 0,
    borderColor: C.border,
  },
  segmentIndicator: {
    position: "absolute",
    top: SEGMENT_PAD,
    bottom: SEGMENT_PAD,
    left: SEGMENT_PAD,
    borderRadius: Design.radius.pill,
    backgroundColor: C.lime,
    boxShadow: t.shadow.button,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Design.radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentText: { color: C.muted, fontSize: 14, fontWeight: "700" },

  content: { marginTop: 20 },
  list: { gap: 14 },

  // Loading skeletons
  skeletonPill: { width: 132, height: 26, borderRadius: 13 },
  skeletonBadge: { width: 84, height: 24, borderRadius: 12 },
  skeletonLine: { height: 16, borderRadius: 8 },
  skeletonWide: { width: "62%", marginTop: 20 },
  skeletonNarrow: { width: "44%", marginTop: 14 },
  skeletonBar: { height: 6, borderRadius: 3, marginTop: 22 },

  // Error and empty states
  emptyCard: {
    alignItems: "center",
    paddingHorizontal: 22,
    paddingVertical: 28,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginBottom: 16,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { color: C.text, fontSize: 17, fontWeight: "800", letterSpacing: -0.4, textAlign: "center" },
  emptyText: { color: C.muted, fontSize: 14, lineHeight: 21, marginTop: 6, textAlign: "center", maxWidth: 300 },
  emptyButton: { alignSelf: "stretch", marginTop: 22 },

  // Ride card
  card: {
    padding: 18,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  datePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Design.radius.pill,
    backgroundColor: C.field,
  },
  datePillText: { color: C.text, fontSize: 12, fontWeight: "600", flexShrink: 1 },
  routeRow: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 16 },
  route: { flex: 1 },
  stop: { flexDirection: "row", alignItems: "center", gap: 12 },
  stopMarker: { width: 13, alignItems: "center" },
  city: { color: C.text, fontSize: 17, fontWeight: "800", letterSpacing: -0.4 },
  fareBox: { alignItems: "flex-end" },
  fare: { color: C.text, fontSize: 22, fontWeight: "800", letterSpacing: -0.6, fontVariant: ["tabular-nums"] },
  fareNote: { color: C.muted, fontSize: 12, marginTop: 1 },
  seats: { marginTop: 16, gap: 8 },
  seatsHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  seatsText: { color: C.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: C.field, overflow: "hidden" },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: C.lime },
  footer: {
    minHeight: 44,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: C.divider,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  vehicle: { flex: 1, color: C.muted, fontSize: 13, fontWeight: "600" },
  plate: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: C.field,
    borderWidth: 1,
    borderColor: C.border,
  },
  plateText: { color: C.text, fontSize: 12, fontWeight: "700", letterSpacing: 0.6 },
}));
