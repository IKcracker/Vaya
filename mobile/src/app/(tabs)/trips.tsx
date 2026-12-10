import { useTravelMode } from "@/providers/travel-mode-provider";
import { LightOnly } from "@/providers/appearance-provider";
import DriverRides from "../driver-rides";
import { ScreenState } from "@/components/screen-state";
import { AppIcon, type AppIconName } from "@/components/app-icon";
import { DriverAvatar, PassengerJourneyCard } from "@/components/journey-card";
import { Badge, Button, RouteDot, RouteLine, type BadgeTone } from "@/components/ui/kit";
import { PressableScale, Skeleton, enter } from "@/components/ui/motion";
import { TickRing } from "@/components/ui/tick-ring";
import { Design } from "@/constants/design";
import { themedStyles, useColors, useDesign } from "@/hooks/use-design";
import { haptic } from "@/lib/haptics";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated, {
  ReduceMotion,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from "react-native-reanimated";
import { useRouter, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { fetchPassengerTrips, PassengerTrip } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { formatRand } from "@/lib/routes";
import { describeBooking, isUpcomingBooking, type BookingTone } from "@/lib/trip-state";
import { formatTime, relativeDay, timeLeft } from "@/lib/trip-format";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

const LOAD_ERROR = "Unable to load your trips";

/** Booking tones from describeBooking, shown with the kit's Badge tones. */
const BADGE_TONE: Record<BookingTone, BadgeTone> = {
  warning: "warning",
  success: "success",
  info: "lime",
  neutral: "neutral",
};

const SEGMENTS = [
  { key: "upcoming", label: "Upcoming" },
  { key: "history", label: "Past" },
] as const;
type Tab = (typeof SEGMENTS)[number]["key"];

// Segmented control geometry: the track's inner padding and the gap between segments.
const SEGMENT_PAD = 4;
const SEGMENT_GAP = 4;
const SNAP = { damping: 22, stiffness: 260, mass: 0.9, reduceMotion: ReduceMotion.System };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}
/** Splits "From → To" into its two cities; null when the route has another shape. */
function routeStops(route: string) {
  const parts = route.split("→").map((part) => part.trim()).filter(Boolean);
  return parts.length >= 2 ? { from: parts[0], to: parts[parts.length - 1] } : null;
}

function PassengerTripsScreen() {
  const styles = useStyles();
  const C = useColors();
  const [retryVersion, setRetryVersion] = useState(0);
  const router = useRouter();
  const { loading: authLoading, session } = usePassengerAuth();
  const [trips, setTrips] = useState<PassengerTrip[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [loading, setLoading] = useState(Boolean(session));
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("upcoming");
  useFocusEffect(
    useCallback(
      () => {
        if (!session) return;
        setNow(Date.now());
        setLoading(true);
        setError(null);
        let active = true;
        fetchPassengerTrips(session)
          .then((r) => {
            if (active) setTrips(r.trips);
          })
          .catch((reason: unknown) => {
            if (active)
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to load your trips",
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
  const { upcoming, history, soonest } = useMemo(() => {
    const future: PassengerTrip[] = [];
    const past: PassengerTrip[] = [];
    for (const trip of trips) {
      if (isUpcomingBooking(trip, now))
        future.push(trip);
      else past.push(trip);
    }
    // The next departure is shown first, as a ticket.
    const next = future.reduce<PassengerTrip | null>(
      (best, trip) =>
        !best || new Date(trip.departureAt).getTime() < new Date(best.departureAt).getTime()
          ? trip
          : best,
      null,
    );
    return { upcoming: future, history: past, soonest: next };
  }, [now, trips]);
  if (authLoading)
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
        </View>
      </SafeAreaView>
    );
  if (!session) return (
    <SafeAreaView style={styles.safe}>
      <ScreenState icon="ticket" eyebrow="YOUR JOURNEYS" title={"Every journey.\nAll in one place."} description={"Sign in to manage bookings, pick up where you left off and follow your next ride."} action="Sign in" onPress={() => router.push({ pathname: "/auth", params: { next: "/trips" } })} />
    </SafeAreaView>
  );
  const data = tab === "upcoming" ? upcoming : history;
  const lead = tab === "upcoming" ? soonest : null;
  const rest = lead ? data.filter((trip) => trip !== lead) : data;
  const openBooking = (trip: PassengerTrip) => {
    const state = describeBooking(trip);
    if (state.target === "progress")
      router.push({ pathname: "/trip-progress/[id]", params: { id: trip.tripId } });
    else if (state.target === "completed")
      router.push({ pathname: "/trip-completed/[id]", params: { id: trip.tripId } });
    else router.push({ pathname: "/payment/[id]", params: { id: trip.id } });
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={enter(0)}>
          <Text style={styles.title} accessibilityRole="header">My trips</Text>
          <Text style={styles.subtitle}>Your bookings, payments and journeys.</Text>
        </Animated.View>
        {!loading && !error && trips.length ? (
          <TripSummary
            trips={trips}
            soonest={soonest}
            taken={history.filter((trip) => describeBooking(trip).target === "completed").length}
            now={now}
          />
        ) : null}
        <Animated.View entering={enter(3)}>
          <Segments value={tab} onChange={setTab} />
        </Animated.View>

        <View style={styles.content}>
          {loading ? (
            <View style={styles.list} accessible accessibilityLabel="Loading your trips…">
              {[0, 1].map((slot) => (
                <View key={slot} style={styles.card}>
                  <View style={styles.cardTop}>
                    <Skeleton style={styles.skeletonPill} />
                    <Skeleton style={styles.skeletonBadge} />
                  </View>
                  <Skeleton style={[styles.skeletonLine, styles.skeletonWide]} />
                  <Skeleton style={[styles.skeletonLine, styles.skeletonNarrow]} />
                  <View style={styles.people}>
                    <Skeleton style={styles.skeletonAvatar} />
                    <Skeleton style={[styles.skeletonLine, styles.skeletonFill]} />
                  </View>
                </View>
              ))}
            </View>
          ) : error ? (
            <Animated.View entering={enter(2)} style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <AppIcon name="ticket" size={24} color={C.primaryDark} />
              </View>
              <Text style={styles.emptyTitle}>{LOAD_ERROR}</Text>
              {error !== LOAD_ERROR ? (
                <Text style={styles.emptyText}>{error}</Text>
              ) : null}
              <Button
                label="Try again"
                variant="outline"
                onPress={() => setRetryVersion((v) => v + 1)}
                style={styles.emptyButton}
              />
            </Animated.View>
          ) : data.length ? (
            <View style={styles.list}>
              {lead ? (
                <Animated.View entering={enter(2)}>
                  <PassengerJourneyCard trip={lead} onPress={() => openBooking(lead)} />
                </Animated.View>
              ) : null}
              {rest.map((trip, index) => (
                <Animated.View key={trip.id} entering={enter(Math.min(index + (lead ? 3 : 2), 8))}>
                  <BookingCard trip={trip} onPress={() => openBooking(trip)} />
                </Animated.View>
              ))}
            </View>
          ) : (
            <Animated.View entering={enter(2)} style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <AppIcon name={tab === "upcoming" ? "ticket" : "clock"} size={24} color={C.primaryDark} />
              </View>
              <Text style={styles.emptyTitle}>
                {tab === "upcoming" ? "No upcoming trips" : "No past trips"}
              </Text>
              <Text style={styles.emptyText}>
                {tab === "upcoming"
                  ? "Find a ride and your booking will appear here."
                  : "Completed and cancelled trips will appear here."}
              </Text>
              {tab === "upcoming" ? (
                <Button
                  label="Find a Ride"
                  icon="search"
                  arrow
                  onPress={() => router.push("/search")}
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

/** The ring starts filling a week before the next departure. */
const COUNTDOWN_WINDOW = 7 * 24 * 60 * 60 * 1000;

/**
 * Summary above the list: a ring that fills as the next departure gets closer (or counts the
 * trips taken when nothing is booked), and three totals underneath.
 */
function TripSummary({ trips, soonest, taken, now }: { trips: PassengerTrip[]; soonest: PassengerTrip | null; taken: number; now: number }) {
  const styles = useStyles();
  const C = useColors();
  const { dark } = useDesign();
  const left = soonest ? timeLeft(soonest, now) : null;
  const stops = soonest ? routeStops(soonest.route) : null;
  const fill = soonest ? 1 - Math.min(1, Math.max(0, (new Date(soonest.departureAt).getTime() - now) / COUNTDOWN_WINDOW)) : 1;
  const seats = trips.reduce((sum, trip) => sum + trip.seats, 0);
  const paid = trips.filter((trip) => trip.paymentStatus === "Paid").reduce((sum, trip) => sum + trip.amountCents, 0);
  const totals: { icon: AppIconName; label: string; value: string; note: string }[] = [
    { icon: "ticket", label: "Bookings", value: String(trips.length), note: "all time" },
    { icon: "seat", label: "Seats", value: String(seats), note: "reserved" },
    { icon: "wallet", label: "Paid", value: formatRand(paid / 100), note: "through Vaya" },
  ];
  return (
    <>
      <Animated.View entering={enter(1)} style={styles.summary}>
        <TickRing
          size={188}
          value={fill}
          ticks={60}
          tick={{ width: 5, height: 16 }}
          color={C.mark}
          track={dark ? "rgba(255, 255, 255, 0.1)" : C.field}
        >
          <Text style={styles.ringLabel}>{soonest ? "Next trip in" : "Trips taken"}</Text>
          <Text style={styles.ringValue} numberOfLines={1}>
            {soonest ? (left ? left.value : "Now") : String(taken)}
          </Text>
          <Text style={styles.ringNote} numberOfLines={1}>
            {soonest ? (stops ? "to " + stops.to : "departing soon") : taken === 1 ? "journey" : "journeys"}
          </Text>
        </TickRing>
        <View style={styles.ringPill}>
          <Text style={styles.ringPillText} numberOfLines={1}>
            {soonest ? relativeDay(soonest.departureAt, now) + " · " + formatTime(soonest.departureAt) : "Ready for the next one?"}
          </Text>
        </View>
      </Animated.View>
      <Animated.View entering={enter(2)} style={styles.totals}>
        {totals.map((item) => (
          <View key={item.label} style={styles.total} accessible accessibilityLabel={item.label + ": " + item.value + ", " + item.note}>
            <AppIcon name={item.icon} size={20} color={C.primary} />
            <Text style={styles.totalLabel}>{item.label}</Text>
            <Text style={styles.totalValue} numberOfLines={1} adjustsFontSizeToFit>
              {item.value}
            </Text>
            <Text style={styles.totalNote} numberOfLines={1}>
              {item.note}
            </Text>
          </View>
        ))}
      </Animated.View>
    </>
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

/** Booking card: date, status, route rail, driver, amount and the next action. */
function BookingCard({ trip, onPress }: { trip: PassengerTrip; onPress: () => void }) {
  const styles = useStyles();
  const C = useColors();
  const state = describeBooking(trip);
  const due = state.tone === "warning";
  const paid = trip.paymentStatus === "Paid";
  const stops = routeStops(trip.route);
  return (
    <PressableScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${trip.route}, ${state.label}. ${state.action}`}
      onPress={onPress}
      style={styles.card}
    >
      <View style={styles.cardTop}>
        <View style={styles.datePill}>
          <AppIcon name="clock" size={13} color={C.text} />
          <Text style={styles.datePillText} numberOfLines={1}>
            {formatDate(trip.departureAt)}
          </Text>
        </View>
        <Badge label={state.label} tone={BADGE_TONE[state.tone]} />
      </View>

      {stops ? (
        <View style={styles.route}>
          <View style={styles.stop}>
            <View style={styles.stopMarker}><RouteDot kind="origin" /></View>
            <Text style={[styles.city, styles.flex]} numberOfLines={1}>{stops.from}</Text>
          </View>
          <View style={styles.stopMarker}><RouteLine height={14} /></View>
          <View style={styles.stop}>
            <View style={styles.stopMarker}><RouteDot kind="destination" /></View>
            <Text style={[styles.city, styles.flex]} numberOfLines={1}>{stops.to}</Text>
          </View>
        </View>
      ) : (
        <Text style={[styles.city, styles.route]}>{trip.route}</Text>
      )}

      <View style={styles.people}>
        <DriverAvatar
          name={trip.driver}
          photo={trip.driverProfileImageUrl ? { uri: `${API_URL}${trip.driverProfileImageUrl}` } : null}
          size={40}
        />
        <View style={styles.flex}>
          <Text style={styles.driver} numberOfLines={1}>{trip.driver}</Text>
          <Text style={styles.meta} numberOfLines={1}>
            {trip.seats} seat{trip.seats === 1 ? "" : "s"} · {trip.tripStatus}
          </Text>
        </View>
        <Text style={styles.amount}>{trip.amount}</Text>
      </View>

      <View style={styles.footer}>
        <View style={styles.payment}>
          <AppIcon name={paid ? "check" : "wallet"} size={14} color={paid ? C.success : C.muted} />
          <Text style={[styles.paymentText, paid && styles.paymentPaid]}>
            {paid ? "Paid" : "Not paid"}
          </Text>
        </View>
        {due ? (
          <View style={styles.payPill}>
            <Text style={styles.payPillText} numberOfLines={1}>{state.action}</Text>
            <AppIcon name="arrow" size={15} color={C.onLime} />
          </View>
        ) : (
          <View style={styles.viewLink}>
            <Text style={styles.linkText} numberOfLines={1}>{state.action}</Text>
            <AppIcon name="arrow" size={16} color={C.primary} />
          </View>
        )}
      </View>
    </PressableScale>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  page: { ...Design.page, paddingTop: 14, paddingBottom: 130 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },

  // Header and segmented control
  title: {
    color: C.text,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "800",
    letterSpacing: -1.1,
    marginTop: 8,
  },
  subtitle: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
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
  // Summary: countdown ring and totals.
  summary: {
    marginTop: 20,
    alignItems: "center",
    paddingTop: 22,
    paddingBottom: 20,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  ringLabel: { color: C.muted, fontSize: 13, fontWeight: "600" },
  ringValue: { color: C.text, fontSize: 34, fontWeight: "800", letterSpacing: -1.2, marginTop: 2, fontVariant: ["tabular-nums"] },
  ringNote: { color: C.muted, fontSize: 13, marginTop: 2, maxWidth: 130 },
  ringPill: {
    marginTop: -14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Design.radius.pill,
    backgroundColor: t.dark ? C.inkRaised : C.ink,
    borderWidth: 1,
    borderColor: t.dark ? C.inkLine : C.ink,
  },
  ringPillText: { color: C.onInk, fontSize: 12, fontWeight: "700" },
  totals: { flexDirection: "row", gap: 10, marginTop: 12 },
  total: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    paddingVertical: 14,
    paddingHorizontal: 6,
    borderRadius: 20,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  totalLabel: { color: C.muted, fontSize: 12, marginTop: 4 },
  totalValue: { color: C.text, fontSize: 19, fontWeight: "800", letterSpacing: -0.5, fontVariant: ["tabular-nums"] },
  totalNote: { color: C.placeholder, fontSize: 11 },
  content: { marginTop: 20 },
  list: { gap: 14 },

  // Loading skeletons
  skeletonPill: { width: 132, height: 26, borderRadius: 13 },
  skeletonBadge: { width: 84, height: 24, borderRadius: 12 },
  skeletonLine: { height: 16, borderRadius: 8 },
  skeletonWide: { width: "62%", marginTop: 20 },
  skeletonNarrow: { width: "44%", marginTop: 14 },
  skeletonFill: { flex: 1, marginRight: 40 },
  skeletonAvatar: { width: 40, height: 40, borderRadius: 20 },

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
  emptyTitle: { color: C.text, fontSize: 19, fontWeight: "800", letterSpacing: -0.4, textAlign: "center" },
  emptyText: { color: C.muted, fontSize: 14, lineHeight: 21, marginTop: 6, textAlign: "center", maxWidth: 300 },
  emptyButton: { alignSelf: "stretch", marginTop: 22 },
  linkText: { color: C.primary, fontSize: 14, fontWeight: "700", flexShrink: 1 },

  // Booking card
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
  route: { marginTop: 16 },
  stop: { flexDirection: "row", alignItems: "center", gap: 12 },
  stopMarker: { width: 13, alignItems: "center" },
  city: { color: C.text, fontSize: 16, fontWeight: "800", letterSpacing: -0.3 },
  people: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 16 },
  driver: { color: C.text, fontSize: 14, fontWeight: "700" },
  meta: { color: C.muted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  amount: { color: C.text, fontSize: 20, fontWeight: "800", letterSpacing: -0.5, fontVariant: ["tabular-nums"] },
  footer: {
    minHeight: 44,
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: C.divider,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  payment: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  paymentText: { color: C.muted, fontSize: 12, fontWeight: "600" },
  paymentPaid: { color: C.success },
  payPill: {
    minHeight: 38,
    paddingLeft: 16,
    paddingRight: 12,
    borderRadius: Design.radius.pill,
    backgroundColor: C.lime,
    boxShadow: t.shadow.button,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
  },
  payPillText: { color: C.onLime, fontSize: 14, fontWeight: "700", flexShrink: 1 },
  viewLink: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
}));

export default function TripsScreen() {
  const { mode } = useTravelMode();
  // Driver screens keep the light design whatever the appearance setting.
  return mode === "driver" ? (
    <LightOnly>
      <DriverRides embedded />
    </LightOnly>
  ) : (
    <PassengerTripsScreen />
  );
}
