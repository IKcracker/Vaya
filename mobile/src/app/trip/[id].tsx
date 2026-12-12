import { TripMapLayout, TripMapLayoutSkeleton } from "@/components/trip-map-layout";
import { RetryButton } from "@/components/retry-button";
import { AppIcon } from "@/components/app-icon";
import { Badge, Button, RouteDot } from "@/components/ui/kit";
import { enter } from "@/components/ui/motion";
import { Odometer } from "@/components/ui/odometer";
import { useTripOwnership } from "@/hooks/use-trip-ownership";
import { useTravelMode } from "@/providers/travel-mode-provider";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useMemo, useState, useCallback } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  API_URL,
  getRoutePreview,
  getTrip,
  PublicTrip,
  RoutePreview,
} from "@/lib/api";

/** Seat icons drawn at most; larger vehicles still show the exact count in words. */
const MAX_SEAT_ICONS = 8;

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
function formatTime(value: string | number) {
  return new Intl.DateTimeFormat("en-ZA", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}
function formatDay(value: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).format(new Date(value));
}
function formatDistance(km: number) {
  return km.toFixed(km < 10 ? 1 : 0) + " km";
}
function formatDuration(value: number) {
  const minutes = Math.round(value);
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (hours <= 0) return `${remaining} min`;
  if (remaining === 0) return `${hours} hr`;
  return `${hours} hr ${remaining} min`;
}
function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
/**
 * The public trip API also sends the vehicle colour; the shared type doesn't list it yet.
 * The registration plate is deliberately not shown here: this screen is public, so the
 * plate is only revealed to booked passengers on the live trip screen.
 */
function vehicleDetail(trip: PublicTrip, key: "vehicleColor") {
  const value = (trip.driver as Record<string, unknown>)[key];
  return typeof value === "string" ? value.trim() : "";
}

export default function TripDetailScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; passengers?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const passengers = Math.max(
    1,
    Number(typeof params.passengers === "string" ? params.passengers : "1") ||
      1,
  );
  const ownership = useTripOwnership(id);
  const { mode, setMode } = useTravelMode();
  const [trip, setTrip] = useState<PublicTrip | null>(null);
  const [route, setRoute] = useState<RoutePreview | null>(null);
  const [routeMessage, setRouteMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [error, setError] = useState<string | null>(
    id ? null : "Trip reference is missing.",
  );
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      setLoading(true);
      setError(null);
      let active = true;
      getTrip(id)
        .then((r) => {
          if (!active) return;
          setTrip(r.trip);
          void getRoutePreview(r.trip.from, r.trip.to)
            .then((response) => {
              if (active) {
                setRoute(response.route);
                setRouteMessage(response.error ?? null);
              }
            })
            .catch((reason: unknown) => {
              if (active)
                setRouteMessage(
                  reason instanceof Error
                    ? reason.message
                    : "Map route unavailable",
                );
            });
        })
        .catch((reason: unknown) => {
          if (active)
            setError(
              reason instanceof Error
                ? reason.message
                : "Unable to load this trip",
            );
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [id]),
  );
  const total = useMemo(
    () =>
      trip
        ? `R${((trip.fareCents * passengers) / 100).toFixed(trip.fareCents % 100 === 0 ? 0 : 2)}`
        : "R0",
    [passengers, trip],
  );

  if (loading || !trip || error)
    return loading ? (
      <TripMapLayoutSkeleton label="Loading ride" />
    ) : (
      <SafeAreaView style={styles.safe}>
        <View style={styles.state}>
          <Animated.View entering={enter(0)} style={styles.stateCard}>
            <View style={styles.stateIcon}>
              <AppIcon name="road" size={22} color={C.primaryDark} />
            </View>
            <Text style={styles.stateTitle}>Couldn’t load this ride</Text>
            <Text style={styles.stateText}>{error ?? "Trip not found."}</Text>
            <Button
              label="Go back"
              variant="outline"
              onPress={() => router.back()}
              style={styles.stateButton}
            />
          </Animated.View>
        </View>
      </SafeAreaView>
    );

  const blocked =
    !ownership.checked ||
    (!ownership.owned && trip.availableSeats < passengers);
  const actionLabel = !ownership.checked
    ? "Checking ride…"
    : ownership.owned
      ? "Manage your ride"
      : trip.availableSeats < passengers
        ? "Not enough seats"
        : mode === "driver"
          ? "Switch to passenger to book"
          : "Continue · " + total;
  const bookable = !blocked && !ownership.owned && mode !== "driver";
  const colour = vehicleDetail(trip, "vehicleColor");
  // A taxi from a rank leaves when full: its time is an estimate and the association runs it.
  const rank = trip.rank ?? null;
  const host = rank ? rank.association : trip.driver.name;
  const departs = new Date(trip.departureAt).getTime();
  // Arrival is an estimate: departure plus the association's own travel time, or the road route's.
  const travelMinutes = rank?.durationMinutes ?? route?.durationMinutes ?? null;
  const arrives = travelMinutes ? departs + travelMinutes * 60_000 : null;
  const seatIcons = Math.max(0, Math.min(trip.seatCapacity, MAX_SEAT_ICONS));
  const freeIcons = Math.max(0, Math.min(trip.availableSeats, seatIcons));

  return (
    <TripMapLayout
      route={route}
      from={trip.from}
      to={trip.to}
      message={routeMessage}
      title={trip.from + " → " + trip.to}
      subtitle={
        formatDeparture(trip.departureAt) +
        " · " +
        passengers +
        " seat" +
        (passengers === 1 ? "" : "s") +
        " · " +
        total
      }
      status={ownership.owned ? "Your ride" : rank?.loading ? "Loading now" : trip.status}
      driver={ownership.owned}
      footer={
        ownership.error ? (
          <View>
            <Text style={styles.footerErrorText}>{ownership.error}</Text>
            <RetryButton onPress={ownership.retry} />
          </View>
        ) : (
          <View style={styles.footerRow}>
            <View style={styles.price}>
              <Odometer
                value={trip.fare}
                height={30}
                style={styles.priceValue}
                delay={250}
                accessibilityLabel={trip.fare + " per seat"}
              />
              <Text style={styles.priceCaption}>per seat</Text>
            </View>
            <Button
              label={actionLabel}
              arrow={bookable}
              disabled={blocked}
              style={styles.action}
              onPress={() => {
                if (ownership.owned) {
                  setMode("driver");
                  router.replace({
                    pathname: "/driver-trip/[id]",
                    params: { id: trip.id },
                  });
                } else {
                  if (mode === "driver") setMode("passenger");
                  router.push({
                    pathname: "/booking/[id]",
                    params: { id: trip.id, seats: String(passengers) },
                  });
                }
              }}
            />
          </View>
        )
      }
    >
      {/* Route: departure and (estimated) arrival, like a departure board. */}
      <Animated.View entering={enter(0)} style={styles.card}>
        <View style={styles.routeTop}>
          <View style={styles.dayChip}>
            <AppIcon name="calendar" size={13} color={C.primaryDark} />
            <Text style={styles.dayChipText}>{formatDay(trip.departureAt)}</Text>
          </View>
          {route ? (
            <Text style={styles.routeMeta}>
              {formatDistance(route.distanceKm)}
            </Text>
          ) : null}
        </View>
        <View style={styles.legs}>
          <View style={styles.leg}>
            <Text style={styles.legLabel}>{rank ? "Leaves about" : "Departs"}</Text>
            <Odometer
              value={formatTime(departs)}
              height={34}
              style={styles.legTime}
              delay={200}
              accessibilityLabel={
                (rank ? "Leaves when full, about " : "Departs ") +
                formatDeparture(trip.departureAt)
              }
            />
            <Text style={styles.legCity} numberOfLines={2}>
              {trip.from}
            </Text>
          </View>
          <View
            style={styles.legMiddle}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View style={styles.legTrack}>
              <RouteDot kind="origin" />
              <View style={styles.legRule} />
              <View style={styles.legCar}>
                <AppIcon name="car" size={13} color={C.onLime} />
              </View>
              <View style={styles.legRule} />
              <RouteDot kind="destination" />
            </View>
            <Text style={styles.legDuration} numberOfLines={1}>
              {travelMinutes ? formatDuration(travelMinutes) : " "}
            </Text>
          </View>
          <View style={[styles.leg, styles.legEnd]}>
            <Text style={styles.legLabel}>Est. arrival</Text>
            {arrives ? (
              <Odometer
                value={formatTime(arrives)}
                height={34}
                style={styles.legTime}
                delay={340}
                accessibilityLabel={
                  "Arrives about " +
                  formatTime(arrives) +
                  ", " +
                  formatDuration(travelMinutes ?? 0)
                }
              />
            ) : (
              <Text style={[styles.legTime, styles.legUnknown]}>--:--</Text>
            )}
            <Text style={[styles.legCity, styles.legCityEnd]} numberOfLines={2}>
              {trip.to}
            </Text>
          </View>
        </View>
      </Animated.View>

      {rank ? (
        <Animated.View entering={enter(1)} style={[styles.safety, styles.gap]}>
          <View style={styles.safetyIcon}>
            <AppIcon name="clock" size={18} color={C.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.safetyTitle}>
              {rank.loading ? "Loading at the rank now" : "Leaves when full"}
            </Text>
            <Text style={styles.safetyText}>
              {trip.seatsBooked +
                " of " +
                trip.seatCapacity +
                " seats are taken. The taxi leaves as soon as it is full, around " +
                formatTime(departs) +
                ". Booking holds your seat."}
            </Text>
          </View>
        </Animated.View>
      ) : null}

      {/* Driver and vehicle */}
      <Animated.View entering={enter(1)} style={[styles.card, styles.gap]}>
        <View style={styles.driverRow}>
          <View style={styles.avatarRing}>
            <View
              style={styles.avatar}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Text style={styles.avatarText}>{initials(host)}</Text>
              {trip.driver.profileImageUrl ? (
                <Image
                  source={{ uri: `${API_URL}${trip.driver.profileImageUrl}` }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                />
              ) : null}
            </View>
          </View>
          <View style={styles.flex}>
            <Text style={styles.kicker}>{rank ? "Taxi association" : "Your driver"}</Text>
            <View style={styles.nameRow}>
              <Text style={styles.driverName} numberOfLines={rank ? 2 : 1}>
                {host}
              </Text>
              {!rank && trip.driver.verified ? (
                <AppIcon name="verified" size={17} color={C.primary} />
              ) : null}
            </View>
            <View style={styles.driverBadge}>
              <Badge
                label={
                  rank
                    ? "Rank taxi"
                    : trip.driver.verified
                      ? "Verified driver"
                      : "Verification pending"
                }
                tone={rank || trip.driver.verified ? "lime" : "neutral"}
              />
            </View>
          </View>
        </View>
        <View style={styles.infoRow}>
          <View style={styles.infoIcon}>
            <AppIcon name={rank ? "taxi" : "car"} size={18} color={C.text} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.infoTitle} numberOfLines={2}>
              {rank?.taxi
                ? trip.driver.vehicle + " · " + rank.taxi.registration
                : trip.driver.vehicle}
            </Text>
            <Text style={styles.infoMeta} numberOfLines={1}>
              {rank
                ? rank.taxi
                  ? rank.taxi.driver
                    ? "Driver: " + rank.taxi.driver
                    : "Your taxi"
                  : "Your taxi is assigned at the rank"
                : colour || "Vehicle"}
            </Text>
          </View>
        </View>
        <View style={styles.infoRow}>
          <View style={styles.infoIcon}>
            <AppIcon name="pin" size={18} color={C.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.infoTitle} numberOfLines={rank ? 2 : 1}>
              {rank ? rank.name : trip.driver.location || "Not provided"}
            </Text>
            <Text style={styles.infoMeta} numberOfLines={2}>
              {rank ? "Board at " + (rank.address || rank.city) : "Driver area"}
            </Text>
          </View>
        </View>
        {rank?.dropOff ? (
          <View style={styles.infoRow}>
            <View style={styles.infoIcon}>
              <AppIcon name="road" size={18} color={C.text} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.infoTitle} numberOfLines={2}>
                {rank.dropOff}
              </Text>
              <Text style={styles.infoMeta}>Drop-off</Text>
            </View>
          </View>
        ) : null}
      </Animated.View>

      {/* Seats left and fare */}
      <Animated.View entering={enter(2)} style={[styles.card, styles.gap, styles.seatsCard]}>
        <View style={styles.flex}>
          <Text style={styles.kicker}>Seats left</Text>
          <View
            style={styles.seatIcons}
            accessible
            accessibilityLabel={
              trip.availableSeats + " of " + trip.seatCapacity + " seats available"
            }
          >
            {Array.from({ length: seatIcons }, (_, seat) => (
              <View
                key={seat}
                style={[styles.seat, seat < freeIcons ? styles.seatFree : styles.seatTaken]}
              >
                <AppIcon
                  name="seat"
                  size={13}
                  color={seat < freeIcons ? C.onLime : C.placeholder}
                />
              </View>
            ))}
          </View>
          <Text style={styles.seatsText}>
            <Text style={styles.seatsCount}>{trip.availableSeats}</Text>
            {" of " + trip.seatCapacity + " available"}
          </Text>
        </View>
        <View style={styles.vRule} />
        <View style={styles.fare}>
          <Text style={styles.kicker}>Per seat</Text>
          <Text style={styles.fareValue} numberOfLines={1} adjustsFontSizeToFit>
            {trip.fare}
          </Text>
          <Text style={styles.fareNote} numberOfLines={1}>
            {passengers + (passengers === 1 ? " seat" : " seats") + " · " + total}
          </Text>
        </View>
      </Animated.View>

      {/* Safety note */}
      <Animated.View entering={enter(3)} style={[styles.safety, styles.gap]}>
        <View style={styles.safetyIcon}>
          <AppIcon name="shield" size={18} color={C.primary} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.safetyTitle}>{rank ? "At the rank" : "Safe ride"}</Text>
          <Text style={styles.safetyText}>
            {rank
              ? "Pay online now, or in cash when you board. Show your booking code to the queue marshal at " +
                rank.name +
                "."
              : "Driver and vehicle verification are checked before booking."}
          </Text>
        </View>
      </Animated.View>
    </TripMapLayout>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1, minWidth: 0 },
  gap: { marginTop: 12 },

  // Error
  state: {
    flex: 1,
    justifyContent: "center",
    padding: 20,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  stateCard: {
    padding: 22,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  stateIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  stateTitle: {
    color: C.text,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  stateText: { color: C.muted, fontSize: 13, lineHeight: 20, marginTop: 6 },
  stateButton: { marginTop: 18 },

  // Footer: fare per seat and the book action
  footerRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  price: { flexShrink: 0 },
  priceValue: {
    color: C.text,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.8,
  },
  priceCaption: { color: C.muted, fontSize: 12, fontWeight: "600" },
  action: { flex: 1 },
  footerErrorText: { color: C.danger, fontSize: 14, lineHeight: 20 },

  // Shared card
  card: {
    padding: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  kicker: { color: C.muted, fontSize: 12, fontWeight: "700", letterSpacing: 0.2 },

  // Route header
  routeTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  dayChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Design.radius.pill,
    backgroundColor: C.limeSoft,
  },
  dayChipText: { color: C.primaryDark, fontSize: 12, fontWeight: "700" },
  routeMeta: { marginLeft: "auto", color: C.muted, fontSize: 12, fontWeight: "600" },
  legs: { flexDirection: "row", alignItems: "flex-start", marginTop: 14 },
  leg: { flex: 1, minWidth: 0 },
  legEnd: { alignItems: "flex-end" },
  legLabel: { color: C.muted, fontSize: 11.5, fontWeight: "600", marginBottom: 2 },
  legTime: { color: C.text, fontSize: 28, fontWeight: "800", letterSpacing: -1 },
  legUnknown: { color: C.placeholder, height: 34, lineHeight: 34 },
  legCity: { color: C.text, fontSize: 14, lineHeight: 18, fontWeight: "700", marginTop: 4 },
  legCityEnd: { textAlign: "right" },
  // Centres the track on the times (label ~17 + half a 34 time row - half the 24 car).
  legMiddle: { width: 96, alignItems: "center", paddingTop: 22, paddingHorizontal: 4 },
  legTrack: { flexDirection: "row", alignItems: "center", alignSelf: "stretch", gap: 3 },
  legRule: {
    flex: 1,
    height: 0,
    borderTopWidth: 1.5,
    borderStyle: "dashed",
    borderColor: C.border,
  },
  legCar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.lime,
  },
  legDuration: { color: C.muted, fontSize: 11.5, fontWeight: "600", marginTop: 6 },

  // Driver
  driverRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatarRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    padding: 2,
    borderWidth: 2,
    borderColor: C.mark,
  },
  avatar: {
    flex: 1,
    borderRadius: 26,
    overflow: "hidden",
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: C.primaryDark, fontSize: 17, fontWeight: "800" },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 1 },
  driverName: {
    flexShrink: 1,
    color: C.text,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  driverBadge: { marginTop: 6 },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: C.divider,
  },
  infoIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  infoTitle: { color: C.text, fontSize: 15, fontWeight: "700", letterSpacing: -0.2 },
  infoMeta: { color: C.muted, fontSize: 13, marginTop: 2 },

  // Seats and fare
  seatsCard: { flexDirection: "row", alignItems: "stretch", gap: 14 },
  seatIcons: { flexDirection: "row", flexWrap: "wrap", gap: 5, marginTop: 10 },
  seat: {
    width: 26,
    height: 26,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  seatFree: { backgroundColor: C.mark },
  seatTaken: { backgroundColor: C.field },
  seatsText: { color: C.muted, fontSize: 12.5, marginTop: 10 },
  seatsCount: { color: C.text, fontWeight: "800" },
  vRule: { width: 1, backgroundColor: C.divider },
  fare: { flexShrink: 0, maxWidth: "45%", alignItems: "flex-end" },
  fareValue: {
    color: C.text,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "800",
    letterSpacing: -1.1,
    marginTop: 6,
  },
  fareNote: { color: C.muted, fontSize: 12.5, marginTop: 4 },

  // Safety note
  safety: {
    padding: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.limeSoft,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
  },
  safetyIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  safetyTitle: {
    color: C.text,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  safetyText: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 2 },
}));
