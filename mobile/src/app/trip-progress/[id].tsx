import { TripMapLayout, TripMapLayoutSkeleton } from "@/components/trip-map-layout";
import { AppIcon } from "@/components/app-icon";
import { Badge, Button, RouteDot, RouteLine } from "@/components/ui/kit";
import { PressableScale, PulseRing, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { Image } from "expo-image";
import type { ReactNode } from "react";
import { useState, useCallback } from "react";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { Linking, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  fetchPassengerTripExperience,
  PassengerTripExperience,
} from "@/lib/auth";
import { API_URL, getRoutePreview, RoutePreview } from "@/lib/api";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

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
function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
function liveLocationText(trip: PassengerTripExperience) {
  if (!trip.liveLocation)
    return "Waiting for the driver to start live location.";
  const ageSeconds = Math.max(
    0,
    Math.round(
      (Date.now() - new Date(trip.liveLocation.recordedAt).getTime()) / 1000,
    ),
  );
  const age =
    ageSeconds < 60
      ? `${ageSeconds}s ago`
      : `${Math.floor(ageSeconds / 60)}m ago`;
  const speed =
    trip.liveLocation.speedMps != null
      ? Math.round(trip.liveLocation.speedMps * 3.6)
      : null;
  return `${trip.liveLocation.isFresh ? "Live" : "Last known"} · ${age}${speed != null ? ` · ${speed} km/h` : ""}`;
}

export default function TripProgressScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const { session } = usePassengerAuth();
  const tripId = typeof params.id === "string" ? params.id : "";
  const [trip, setTrip] = useState<PassengerTripExperience | null>(null);
  const [route, setRoute] = useState<RoutePreview | null>(null);
  const [routeMessage, setRouteMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(session && tripId));
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!session || !tripId) return;
      setLoading(true);
      setError(null);
      let active = true;
      fetchPassengerTripExperience(session, tripId)
        .then(async (r) => {
          if (!active) return;
          setTrip(r.trip);
          const routeResponse = await getRoutePreview(
            r.trip.from,
            r.trip.to,
          ).catch(() => ({ route: null, error: "Map route unavailable" }));
          if (active) {
            setRoute(routeResponse.route);
            setRouteMessage(routeResponse.error ?? null);
          }
        })
        .catch((reason: unknown) => {
          if (active)
            setError(
              reason instanceof Error ? reason.message : "Unable to load trip",
            );
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [session, tripId]),
  );

  useFocusEffect(
    useCallback(() => {
      if (!session || !tripId) return;
      let active = true;
      const refresh = () => {
        fetchPassengerTripExperience(session, tripId)
          .then((r) => {
            if (active) setTrip(r.trip);
          })
          .catch(() => {});
      };
      const timer = setInterval(refresh, 8000);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [session, tripId]),
  );

  if (loading) return <TripMapLayoutSkeleton label="Loading trip" />;

  if (!trip || error)
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Animated.View entering={enter(0)} style={styles.stateCard}>
            <View style={styles.stateIcon}>
              <AppIcon name="car" size={22} color={C.primary} />
            </View>
            <Text style={styles.stateTitle}>Trip unavailable</Text>
            <Text style={styles.stateText}>
              {error ?? "This trip could not be loaded."}
            </Text>
            <Button
              label="Back to trips"
              variant="outline"
              onPress={() => router.replace("/trips")}
              style={styles.stateButton}
            />
          </Animated.View>
        </View>
      </SafeAreaView>
    );

  const fresh = Boolean(trip.liveLocation?.isFresh);
  const completed = trip.tripStatus === "Completed";
  // Every branch below renders an element or null, never bare text: the sheet
  // and footer of TripMapLayout are plain Views.
  return (
    <TripMapLayout
      route={route}
      from={trip.from}
      to={trip.to}
      message={routeMessage}
      title={trip.from + " → " + trip.to}
      subtitle={trip.driver.name + " · " + liveLocationText(trip)}
      status={trip.tripStatus}
      liveLocation={trip.liveLocation}
      footer={
        completed ? (
          <Button
            label={trip.review ? "View Review" : "Review This Trip"}
            arrow
            onPress={() =>
              router.replace({
                pathname: "/trip-completed/[id]",
                params: { id: trip.tripId },
              })
            }
          />
        ) : (
          <Button
            label="View Trip Details"
            variant="outline"
            onPress={() =>
              router.push({
                pathname: "/trip/[id]",
                params: { id: trip.tripId, passengers: String(trip.seats) },
              })
            }
          />
        )
      }
    >
      <View style={styles.sheetContent}>
        {/* Live location */}
        <Animated.View
          entering={enter(0)}
          style={[styles.liveStrip, fresh && styles.liveStripActive]}
        >
          <View style={[styles.liveIndicator, fresh && styles.liveIndicatorActive]}>
            {fresh ? (
              <PulseRing size={10} color={C.lime}>
                <View style={[styles.liveDot, styles.liveDotActive]} />
              </PulseRing>
            ) : (
              <View style={styles.liveDot} />
            )}
          </View>
          <View style={styles.flex}>
            <Text style={styles.liveTitle}>
              {fresh ? "Driver location is live" : "Driver location"}
            </Text>
            <Text style={styles.liveText}>{liveLocationText(trip)}</Text>
          </View>
        </Animated.View>

        {/* Driver */}
        <Animated.View entering={enter(1)} style={styles.card}>
          <View style={styles.driverRow}>
            <View style={styles.avatar}>
              {trip.driver.profileImageUrl ? (
                <Image
                  source={{ uri: `${API_URL}${trip.driver.profileImageUrl}` }}
                  style={styles.avatarImage}
                  contentFit="cover"
                />
              ) : (
                <Text style={styles.avatarText}>{initials(trip.driver.name)}</Text>
              )}
            </View>
            <View style={styles.flex}>
              <View style={styles.nameRow}>
                <Text style={styles.driverName} numberOfLines={1}>
                  {trip.driver.name}
                </Text>
                {trip.driver.verified ? (
                  <AppIcon name="verified" size={16} color={C.primary} />
                ) : null}
              </View>
              {trip.driver.phone ? (
                <Text style={styles.driverMeta} numberOfLines={1}>
                  {trip.driver.phone}
                </Text>
              ) : null}
            </View>
            <RoundAction
              label="Message driver"
              disabled={!trip.driver.email}
              onPress={() =>
                trip.driver.email &&
                router.push({
                  pathname: "/conversation/[email]",
                  params: { email: trip.driver.email },
                })
              }
            >
              <AppIcon name="chat" size={20} color={C.text} />
            </RoundAction>
            {trip.driver.phone ? (
              <RoundAction
                label="Call driver"
                tone="lime"
                onPress={() => {
                  void Linking.openURL(`tel:${trip.driver.phone}`).catch(() =>
                    setError(
                      "Unable to open the phone app. Please message your driver.",
                    ),
                  );
                }}
              >
                <AppIcon name="phone" size={19} color={C.onLime} />
              </RoundAction>
            ) : null}
          </View>
          <View style={styles.driverBadge}>
            <Badge
              label={
                trip.driver.verified
                  ? "✓ Verified driver"
                  : "Driver verification pending"
              }
              tone={trip.driver.verified ? "success" : "neutral"}
            />
          </View>
        </Animated.View>

        {/* Route */}
        <Animated.View entering={enter(2)} style={styles.card}>
          <View style={styles.stop}>
            <View style={styles.marker}>
              <RouteDot kind="origin" />
            </View>
            <View style={styles.flex}>
              <Text style={styles.stopLabel}>Pickup</Text>
              <Text style={styles.city}>{trip.from}</Text>
              <Text style={styles.stopMeta}>{formatDeparture(trip.departureAt)}</Text>
            </View>
          </View>
          <View style={styles.marker}>
            <RouteLine height={22} />
          </View>
          <View style={styles.stop}>
            <View style={styles.marker}>
              <RouteDot kind="destination" />
            </View>
            <View style={styles.flex}>
              <Text style={styles.stopLabel}>Destination</Text>
              <Text style={styles.city}>{trip.to}</Text>
            </View>
          </View>
        </Animated.View>

        {/* Vehicle */}
        <Animated.View entering={enter(3)} style={[styles.card, styles.vehicle]}>
          <View style={styles.vehicleIcon}>
            <AppIcon name="car" size={20} color={C.text} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.vehicleText}>{trip.vehicle.label}</Text>
            {trip.vehicle.registration ? null : (
              <Text style={styles.vehicleMeta}>
                {trip.vehicle.color || "Verified trip vehicle"}
              </Text>
            )}
          </View>
          {trip.vehicle.registration ? (
            <View style={styles.plate}>
              <Text style={styles.plateText}>{trip.vehicle.registration}</Text>
            </View>
          ) : null}
        </Animated.View>

        {/* Current status */}
        <Animated.View entering={enter(4)} style={styles.statusCard}>
          <View style={styles.statusHead}>
            <View style={styles.flex}>
              <Text style={styles.statusLabel}>CURRENT STATUS</Text>
              <Text style={styles.statusValue}>{trip.tripStatus}</Text>
            </View>
            <View style={styles.statusIcon}>
              <AppIcon name={completed ? "check" : "road"} size={20} color={C.onLime} />
            </View>
          </View>
          <Text style={styles.statusText}>
            {completed
              ? "Your trip is complete and ready for review."
              : "The driver controls trip progress. Updates will appear here automatically."}
          </Text>
        </Animated.View>
      </View>
    </TripMapLayout>
  );
}

/** Round 44pt action for the driver card; unlike the kit IconButton it can be disabled. */
function RoundAction({
  label,
  tone = "field",
  disabled = false,
  onPress,
  children,
}: {
  label: string;
  tone?: "field" | "lime";
  disabled?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <PressableScale
      scaleTo={0.92}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.round,
        tone === "lime" ? styles.roundLime : styles.roundField,
        disabled && styles.roundDisabled,
      ]}
    >
      {children}
    </PressableScale>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1, minWidth: 0 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },

  // Unavailable state
  stateCard: {
    width: "100%",
    maxWidth: 440,
    alignItems: "center",
    padding: 24,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  stateIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  stateTitle: {
    color: C.text,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.3,
    marginTop: 14,
    textAlign: "center",
  },
  stateText: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 6,
  },
  stateButton: { alignSelf: "stretch", marginTop: 20 },

  // Sheet content
  sheetContent: { gap: 12, paddingTop: 6 },
  card: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: Design.radius.card,
    padding: 16,
    boxShadow: t.shadow.card,
  },

  // Live status strip
  liveStrip: {
    minHeight: 64,
    borderRadius: 20,
    backgroundColor: C.field,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  liveStripActive: { backgroundColor: C.limeSoft },
  liveIndicator: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  liveIndicatorActive: { backgroundColor: C.ink, borderColor: C.ink },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.placeholder },
  liveDotActive: { backgroundColor: C.lime },
  liveTitle: { color: C.text, fontSize: 15, fontWeight: "800", flexShrink: 1 },
  liveText: { color: C.muted, fontSize: 13, marginTop: 2, flexShrink: 1 },

  // Driver
  driverRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: C.limeSoft,
    borderWidth: 2,
    borderColor: C.lime,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: { width: "100%", height: "100%" },
  avatarText: { color: C.primaryDark, fontSize: 15, fontWeight: "800" },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  driverName: {
    flexShrink: 1,
    color: C.text,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  driverMeta: { color: C.muted, fontSize: 13, marginTop: 2 },
  driverBadge: { marginTop: 10, marginLeft: 60 },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  roundField: { backgroundColor: C.field },
  roundLime: { backgroundColor: C.lime, boxShadow: t.shadow.button },
  roundDisabled: { opacity: 0.45, boxShadow: [] },

  // Route timeline
  stop: { flexDirection: "row", alignItems: "center", gap: 14 },
  marker: { width: 14, alignItems: "center" },
  stopLabel: { color: C.muted, fontSize: 11.5, fontWeight: "700", letterSpacing: 0.2 },
  city: {
    color: C.text,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.3,
    flexShrink: 1,
  },
  stopMeta: { color: C.muted, fontSize: 13, marginTop: 2, flexShrink: 1 },

  // Vehicle
  vehicle: { flexDirection: "row", alignItems: "center", gap: 12 },
  vehicleIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  vehicleText: { color: C.text, fontSize: 15, fontWeight: "800", flexShrink: 1 },
  vehicleMeta: { color: C.muted, fontSize: 13, marginTop: 2, flexShrink: 1 },
  plate: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: C.field,
    borderWidth: 1,
    borderColor: C.border,
    flexShrink: 1,
  },
  plateText: {
    color: C.text,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1,
  },

  // Current status: the one dark card in the sheet
  statusCard: {
    borderRadius: Design.radius.card,
    backgroundColor: C.ink,
    borderWidth: t.dark ? 1 : 0,
    borderColor: C.border,
    padding: 18,
  },
  statusHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  statusLabel: {
    color: C.onInkMuted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  statusValue: {
    color: C.onInk,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
    marginTop: 4,
    flexShrink: 1,
  },
  statusIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.lime,
    alignItems: "center",
    justifyContent: "center",
  },
  statusText: {
    color: C.onInkMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 10,
  },
}));
