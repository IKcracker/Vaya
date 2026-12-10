import { TripMapLayout, TripMapLayoutSkeleton } from "@/components/trip-map-layout";
import { RetryButton } from "@/components/retry-button";
import { DriverPassengers } from "@/components/driver-passengers";
import { AppIcon, type AppIconName } from "@/components/app-icon";
import { Button, RouteDot } from "@/components/ui/kit";
import { PressableScale, PulseRing, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useRef, useState, useCallback } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  getBackgroundDriverTrackingState,
  startBackgroundDriverTracking,
  stopBackgroundDriverTracking,
} from "@/lib/background-driver-location";
import {
  fetchMobileDriver,
  fetchMobilePrivacyPreferences,
  MobileDriverTrip,
  stopDriverLiveLocation,
  updateDriverLiveLocation,
  updateDriverTripStatus,
} from "@/lib/auth";
import { getRoutePreview, RoutePreview } from "@/lib/api";
import { startNavigation } from "@/lib/navigation";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

/** The operational steps a ride moves through before it closes. */
const LIFECYCLE = ["Scheduled", "On schedule", "Boarding", "Completed"] as const;

function formatDeparture(value: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    weekday: "long",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export default function DriverTripScreen() {
  const styles = useStyles();
  const C = useColors();
  const [retryVersion, setRetryVersion] = useState(0);
  const [passengerVersion, setPassengerVersion] = useState(0);
  const [pendingStatus, setPendingStatus] = useState<"Completed" | "Cancelled" | null>(null);
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const { loading: authLoading, session } = usePassengerAuth();

  const [trip, setTrip] = useState<MobileDriverTrip | null>(null);
  const [route, setRoute] = useState<RoutePreview | null>(null);
  const [routeMessage, setRouteMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(session && id));
  const [saving, setSaving] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [trackingMessage, setTrackingMessage] = useState<string | null>(null);
  const [liveLocation, setLiveLocation] = useState<{
    latitude: number;
    longitude: number;
    heading: number | null;
    isFresh: boolean;
  } | null>(null);
  const locationSubscription = useRef<Location.LocationSubscription | null>(
    null,
  );
  const [error, setError] = useState<string | null>(
    id ? null : "Trip reference is missing.",
  );

  async function reload() {
    if (!session || !id) return;

    const response = await fetchMobileDriver(session);
    const found = response.trips.find((item) => item.id === id) ?? null;
    setTrip(found);

    if (!found) {
      setError("This trip was not found in your driver account.");
    }
  }

  useFocusEffect(
    useCallback(
      () => {
        if (!session || !id) return;

        setLoading(true);
        setError(null);
        let active = true;

        fetchMobileDriver(session)
          .then((response) => {
            if (!active) return;
            const found = response.trips.find((item) => item.id === id) ?? null;
            setTrip(found);
            if (!found) {
              setError("This trip was not found in your driver account.");
              return;
            }
            getRoutePreview(found.from, found.to)
              .then((routeResponse) => {
                if (!active) return;
                setRoute(routeResponse.route);
                setRouteMessage(routeResponse.error ?? null);
              })
              .catch(() => {
                if (active) setRouteMessage("Map route unavailable");
              });
          })
          .catch((reason: unknown) => {
            if (active) {
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to load driver trip",
              );
            }
          })
          .finally(() => {
            if (active) setLoading(false);
          });

        return () => {
          active = false;
        };
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps -- Retry and refresh counters intentionally reload this request.
      [id, session, retryVersion],
    ),
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;

      getBackgroundDriverTrackingState()
        .then((state) => {
          if (!active) return;
          const sharing = state.active && state.tripId === id;
          setTracking(sharing);
          if (!sharing) {
            locationSubscription.current?.remove();
            locationSubscription.current = null;
            setLiveLocation(null);
          }
          if (sharing)
            setTrackingMessage(
              "Background live location is active for this trip.",
            );
        })
        .catch(() => {});

      return () => {
        active = false;
        locationSubscription.current?.remove();
        locationSubscription.current = null;
      };
    }, [id]),
  );

  async function startLiveTracking() {
    if (!session || !trip || tracking) return;

    if (trip.status !== "On schedule" && trip.status !== "Boarding") {
      setTrackingMessage(
        "Set the trip to On schedule or Boarding before sharing live location.",
      );
      return;
    }

    try {
      const { preferences } = await fetchMobilePrivacyPreferences(session);
      if (!preferences.locationSharing) {
        setTrackingMessage(
          "Turn on Location sharing in Privacy & Security before starting live tracking.",
        );
        return;
      }
    } catch (reason) {
      setTrackingMessage(
        reason instanceof Error
          ? reason.message
          : "Unable to check location preferences",
      );
      return;
    }

    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== "granted") {
      setTrackingMessage(
        "Location permission is required to share your live position.",
      );
      return;
    }

    setTrackingMessage("Starting live location…");

    try {
      const backgroundStarted = await startBackgroundDriverTracking(
        session,
        trip.id,
      );
      if (!backgroundStarted) {
        setTrackingMessage(
          "Background location permission is required so passengers can keep seeing your position when Vaya is not open.",
        );
        return;
      }

      const subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 8000,
          distanceInterval: 30,
        },
        (position) => {
          const nextLocation = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            heading:
              position.coords.heading == null || position.coords.heading < 0
                ? null
                : position.coords.heading,
            isFresh: true,
          };
          setLiveLocation(nextLocation);
          void updateDriverLiveLocation(session, trip.id, {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracyMeters: position.coords.accuracy ?? null,
            heading:
              position.coords.heading == null || position.coords.heading < 0
                ? null
                : position.coords.heading,
            speedMps:
              position.coords.speed == null || position.coords.speed < 0
                ? null
                : position.coords.speed,
            recordedAt: new Date(position.timestamp).toISOString(),
          }).catch((reason: unknown) => {
            if (
              [401, 409].includes((reason as { status?: number })?.status ?? 0)
            ) {
              locationSubscription.current?.remove();
              locationSubscription.current = null;
              setTracking(false);
              setLiveLocation(null);
              void stopBackgroundDriverTracking().catch(() => {});
            }
            setTrackingMessage(
              reason instanceof Error
                ? reason.message
                : "Unable to share live location",
            );
          });
        },
      );

      locationSubscription.current?.remove();
      locationSubscription.current = subscription;
      setTracking(true);
      setTrackingMessage(
        "Live location is being shared in the foreground and background.",
      );
    } catch (reason) {
      setTrackingMessage(
        reason instanceof Error
          ? reason.message
          : "Unable to start live location",
      );
    }
  }

  async function stopLiveTracking() {
    locationSubscription.current?.remove();
    locationSubscription.current = null;
    setTracking(false);
    setLiveLocation(null);

    await stopBackgroundDriverTracking().catch(() => {});

    if (!session || !trip) return;

    try {
      await stopDriverLiveLocation(session, trip.id);
      setTrackingMessage("Live location sharing stopped.");
    } catch (reason) {
      setTrackingMessage(
        reason instanceof Error
          ? reason.message
          : "Unable to stop live location",
      );
    }
  }

  async function setStatus(
    status:
      "Scheduled" | "On schedule" | "Boarding" | "Completed" | "Cancelled",
  ) {
    if (!session || !trip || saving) return;

    setSaving(true);
    setError(null);

    try {
      await updateDriverTripStatus(session, trip.id, status);
      setPendingStatus(null);
      setPassengerVersion((value) => value + 1);
      if (status === "Completed" || status === "Cancelled") {
        await stopLiveTracking();
      }
      await reload();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to update trip",
      );
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || loading) {
    return <TripMapLayoutSkeleton label="Loading driver trip" />;
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Animated.View entering={enter(0)} style={styles.stateCard}>
            <View style={styles.stateIcon}>
              <AppIcon name="lock" size={22} color={C.primary} />
            </View>
            <Text style={styles.stateTitle}>Sign in to manage this trip</Text>
          </Animated.View>
        </View>
      </SafeAreaView>
    );
  }

  if (!trip) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Animated.View entering={enter(0)} style={styles.stateCard}>
            <View style={styles.stateIcon}>
              <AppIcon name="road" size={22} color={C.primary} />
            </View>
            <Text style={styles.stateTitle}>Trip unavailable</Text>
            <Text style={styles.stateText}>{error || "Trip not found."}</Text>
            <Button
              label="Back to Driver"
              variant="outline"
              onPress={() => router.replace("/explore")}
              style={styles.stateButton}
            />
          </Animated.View>
        </View>
      </SafeAreaView>
    );
  }

  const active = trip.status !== "Completed" && trip.status !== "Cancelled";
  const editable =
    trip.status !== "Boarding" &&
    trip.status !== "Completed" &&
    trip.status !== "Cancelled";
  const expected = "R" + ((trip.fareCents * trip.seatsBooked) / 100).toFixed(0);
  // Presentation only: how full the ride is and which lifecycle step comes next.
  const bookedShare =
    trip.seatCapacity > 0
      ? Math.min(1, Math.max(0, trip.seatsBooked / trip.seatCapacity))
      : 0;
  const step = (LIFECYCLE as readonly string[]).indexOf(trip.status);
  const next =
    trip.status === "Scheduled"
      ? "On schedule"
      : trip.status === "On schedule"
        ? "Boarding"
        : "Completed";

  return (
    <TripMapLayout
      driver
      route={route}
      from={trip.from}
      to={trip.to}
      message={routeMessage}
      title={trip.route}
      subtitle={
        formatDeparture(trip.departureAt) +
        " · " +
        trip.seatsBooked +
        "/" +
        trip.seatCapacity +
        " seats booked · " +
        expected +
        " expected"
      }
      status={trip.status}
      liveLocation={liveLocation}
      footer={
        <Button
          label={
            tracking
              ? "Stop sharing live location"
              : active
                ? "Share live location"
                : "Ride " + trip.status.toLowerCase()
          }
          icon={
            tracking
              ? "close"
              : active
                ? "locate"
                : trip.status === "Completed"
                  ? "check"
                  : undefined
          }
          variant={tracking ? "ink" : active ? "lime" : "outline"}
          disabled={saving || !active}
          onPress={() =>
            void (tracking ? stopLiveTracking() : startLiveTracking())
          }
        />
      }
    >
      <View style={styles.sheetContent}>
        {/* The ride at a glance: route, departure, seats and earnings. */}
        <Animated.View entering={enter(0)} style={styles.hero}>
          {/* Route rail: the line runs from the pickup dot down to the destination dot. */}
          <View style={styles.stop}>
            <View style={[styles.marker, styles.markerOrigin]}>
              <RouteDot kind="origin" onInk />
              <View style={[styles.rail, styles.railDown]} />
            </View>
            <View style={[styles.flex, styles.stopBody]}>
              <Text style={styles.heroLabel}>Pickup</Text>
              <Text style={styles.city} numberOfLines={2}>
                {trip.from}
              </Text>
              <View style={styles.departs}>
                <AppIcon name="clock" size={13} color={C.lime} />
                <Text style={styles.departsText} numberOfLines={1}>
                  {formatDeparture(trip.departureAt)}
                </Text>
              </View>
            </View>
          </View>
          <View style={styles.stop}>
            <View style={styles.marker}>
              <View style={[styles.rail, styles.railUp]} />
              <RouteDot kind="destination" onInk />
            </View>
            <View style={styles.flex}>
              <Text style={styles.heroLabel}>Destination</Text>
              <Text style={styles.city} numberOfLines={2}>
                {trip.to}
              </Text>
            </View>
          </View>

          <View style={styles.heroRule} />

          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={
              trip.seatsBooked +
              " of " +
              trip.seatCapacity +
              " seats booked, " +
              trip.availableSeats +
              " remaining"
            }
            accessibilityValue={{
              min: 0,
              max: Math.max(trip.seatCapacity, trip.seatsBooked),
              now: trip.seatsBooked,
            }}
          >
            <View style={styles.seatsHead}>
              <View style={styles.flex}>
                <Text style={styles.heroLabel}>Passenger seats booked</Text>
                <Text style={styles.seatsValue}>
                  {trip.seatsBooked}
                  <Text style={styles.seatsOf}>{" / " + trip.seatCapacity}</Text>
                </Text>
              </View>
              <View style={styles.remaining}>
                <Text style={styles.remainingValue}>{trip.availableSeats}</Text>
                <Text style={styles.heroLabel}>seats remaining</Text>
              </View>
            </View>
            <View style={styles.track}>
              <View
                style={[styles.fill, { width: `${Math.round(bookedShare * 100)}%` }]}
              />
            </View>
          </View>

          <View style={styles.tiles}>
            <HeroTile icon="ticket" label="Fare per seat" value={trip.fare} />
            <HeroTile icon="wallet" label="Expected" value={expected} accent />
          </View>
        </Animated.View>

        {/* Directions: to the pickup until passengers board, then to the destination. */}
        {active ? (
          <Animated.View entering={enter(1)}>
            <PressableScale
              scaleTo={0.98}
              accessibilityRole="button"
              accessibilityHint="Opens Google Maps or Waze with directions"
              onPress={() =>
                startNavigation(
                  trip.status === "Boarding"
                    ? { place: trip.to, coordinate: route?.destination }
                    : { place: trip.from, coordinate: route?.origin },
                )
              }
              style={styles.row}
            >
              <View style={styles.rowIcon}>
                <AppIcon name="road" size={18} color={C.primary} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>
                  {trip.status === "Boarding" ? "Navigate to " + trip.to : "Navigate to pickup"}
                </Text>
                <Text style={styles.rowText}>
                  Fastest route with live traffic in Google Maps or Waze
                </Text>
              </View>
              <AppIcon name="onward" size={16} color={C.placeholder} />
            </PressableScale>
          </Animated.View>
        ) : null}

        {editable ? (
          <Animated.View entering={enter(1)}>
            <PressableScale
              scaleTo={0.98}
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: "/driver-trip-edit/[id]",
                  params: { id: trip.id },
                })
              }
              style={styles.row}
            >
              <View style={styles.rowIcon}>
                <AppIcon name="edit" size={18} color={C.primary} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>Edit trip</Text>
                <Text style={styles.rowText}>
                  Route, departure, seat capacity and fare
                </Text>
              </View>
              <AppIcon name="chevron" size={16} color={C.placeholder} />
            </PressableScale>
          </Animated.View>
        ) : null}

        {/* Live location */}
        <Animated.View
          entering={enter(2)}
          style={[styles.live, tracking && styles.liveOn]}
        >
          <View style={[styles.liveIndicator, tracking && styles.liveIndicatorOn]}>
            {tracking ? (
              <PulseRing size={10} color={C.lime}>
                <View style={styles.liveDot} />
              </PulseRing>
            ) : (
              <AppIcon name="locate" size={16} color={C.primary} />
            )}
          </View>
          <View style={styles.flex}>
            <Text style={styles.liveTitle}>
              {tracking ? "Live location on" : "Share live location"}
            </Text>
            <Text style={styles.liveText}>
              {trackingMessage ??
                (trip.status === "On schedule" || trip.status === "Boarding"
                  ? "Passengers on this trip can keep seeing your position even when Vaya is in the background."
                  : "Change the trip to On schedule or Boarding to start tracking.")}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              tracking ? "Stop sharing live location" : "Start sharing live location"
            }
            accessibilityState={{ disabled: saving }}
            disabled={saving}
            onPress={() =>
              void (tracking ? stopLiveTracking() : startLiveTracking())
            }
            style={({ pressed }) => [
              styles.liveButton,
              tracking && styles.liveButtonStop,
              pressed && styles.pressed,
              saving && styles.disabled,
            ]}
          >
            <Text
              style={[
                styles.liveButtonText,
                tracking && styles.liveButtonStopText,
              ]}
            >
              {tracking ? "Stop" : "Start"}
            </Text>
          </Pressable>
        </Animated.View>

        {error ? (
          <View style={styles.errorCard}>
            <View style={styles.errorHead}>
              <AppIcon name="alert" size={18} color={C.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
            <RetryButton onPress={() => setRetryVersion((v) => v + 1)} />
          </View>
        ) : null}

        {/* Trip lifecycle: status changes, then complete or cancel. */}
        <Animated.View entering={enter(3)}>
          <Text style={styles.sectionLabel} accessibilityRole="header">
            Trip lifecycle
          </Text>
          {active ? (
            <>
              <View style={[styles.card, styles.lifecycle]}>
                <View
                  style={styles.steps}
                  accessible
                  accessibilityLabel={"Trip status: " + trip.status}
                >
                  {LIFECYCLE.map((label, i) => (
                    <View key={label} style={styles.step}>
                      <View style={styles.stepTrack}>
                        <View
                          style={[
                            styles.stepLine,
                            i <= step && styles.stepLineDone,
                            i === 0 && styles.hidden,
                          ]}
                        />
                        <View
                          style={[
                            styles.stepDot,
                            i < step && styles.stepDotDone,
                            i === step && styles.stepDotCurrent,
                          ]}
                        >
                          {i < step ? (
                            <AppIcon name="check" size={11} color={C.onPrimary} />
                          ) : i === step ? (
                            <View style={styles.stepCore} />
                          ) : null}
                        </View>
                        <View
                          style={[
                            styles.stepLine,
                            i < step && styles.stepLineDone,
                            i === LIFECYCLE.length - 1 && styles.hidden,
                          ]}
                        />
                      </View>
                      <Text
                        style={[styles.stepText, i === step && styles.stepTextCurrent]}
                        numberOfLines={1}
                      >
                        {label}
                      </Text>
                    </View>
                  ))}
                </View>
                <View style={styles.actionRow}>
                  <Button
                    label="On schedule"
                    variant={next === "On schedule" ? "lime" : "outline"}
                    disabled={saving || trip.status === "Boarding"}
                    onPress={() => void setStatus("On schedule")}
                    style={styles.half}
                  />
                  <Button
                    label="Boarding"
                    variant={next === "Boarding" ? "lime" : "outline"}
                    disabled={saving}
                    onPress={() => void setStatus("Boarding")}
                    style={styles.half}
                  />
                </View>
                <Button
                  label="Complete trip"
                  icon="check"
                  variant={next === "Completed" ? "lime" : "outline"}
                  disabled={saving}
                  onPress={() => setPendingStatus("Completed")}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cancel trip"
                  accessibilityState={{ disabled: saving }}
                  disabled={saving}
                  onPress={() => setPendingStatus("Cancelled")}
                  style={({ pressed }) => [
                    styles.cancelLink,
                    pressed && styles.cancelPressed,
                    saving && styles.disabled,
                  ]}
                >
                  <AppIcon name="close" size={16} color={C.danger} />
                  <Text style={styles.cancelText}>Cancel trip</Text>
                </Pressable>
              </View>
              {pendingStatus ? (
                <Animated.View
                  entering={enter(0)}
                  style={[
                    styles.card,
                    styles.confirm,
                    pendingStatus === "Cancelled" && styles.confirmDanger,
                  ]}
                >
                  <View style={styles.confirmHead}>
                    <View
                      style={[
                        styles.confirmIcon,
                        pendingStatus === "Cancelled" && styles.confirmIconDanger,
                      ]}
                    >
                      <AppIcon
                        name={pendingStatus === "Completed" ? "check" : "warning"}
                        size={19}
                        color={pendingStatus === "Completed" ? C.primary : C.danger}
                      />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.confirmTitle}>
                        {pendingStatus === "Completed"
                          ? "Complete this ride?"
                          : "Cancel this ride?"}
                      </Text>
                      <Text style={styles.confirmText}>
                        {pendingStatus === "Completed"
                          ? "Confirm that the journey has ended. This closes the ride and its passenger bookings."
                          : "All passenger bookings will be cancelled. Paid passengers should contact support for refund assistance."}
                      </Text>
                    </View>
                  </View>
                  <Button
                    label={
                      "Confirm " +
                      (pendingStatus === "Completed" ? "completion" : "cancellation")
                    }
                    variant={pendingStatus === "Completed" ? "lime" : "danger"}
                    loading={saving}
                    onPress={() => void setStatus(pendingStatus)}
                  />
                  <Button
                    label="Keep ride open"
                    variant="outline"
                    disabled={saving}
                    onPress={() => setPendingStatus(null)}
                  />
                </Animated.View>
              ) : null}
            </>
          ) : (
            <View style={[styles.card, styles.closed]}>
              <View
                style={[
                  styles.closedIcon,
                  trip.status === "Cancelled" && styles.closedIconDanger,
                ]}
              >
                <AppIcon
                  name={trip.status === "Cancelled" ? "close" : "check"}
                  size={20}
                  color={trip.status === "Cancelled" ? C.danger : C.primary}
                />
              </View>
              <View style={styles.flex}>
                <Text style={styles.closedTitle}>
                  Trip is {trip.status.toLowerCase()}
                </Text>
                <Text style={styles.closedText}>
                  This journey is no longer accepting operational status changes
                  from Driver mode.
                </Text>
              </View>
            </View>
          )}
        </Animated.View>

        <Animated.View entering={enter(4)} style={styles.passengers}>
          <DriverPassengers tripId={trip.id} version={passengerVersion} />
        </Animated.View>

        <Animated.View entering={enter(5)} style={styles.note}>
          <View style={styles.noteIcon}>
            <AppIcon name="info" size={18} color={C.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.noteTitle}>Passenger lifecycle stays linked</Text>
            <Text style={styles.noteText}>
              Completing or cancelling this trip updates the linked passenger
              bookings in the Vaya CRM.
            </Text>
          </View>
        </Animated.View>

        {saving ? (
          <View style={styles.saving}>
            <ActivityIndicator color={C.primary} />
            <Text style={styles.savingText}>Updating trip…</Text>
          </View>
        ) : null}
      </View>
    </TripMapLayout>
  );
}

/** A small figure on the ink hero card (fare, expected earnings). */
function HeroTile({
  icon,
  label,
  value,
  accent = false,
}: {
  icon: AppIconName;
  label: string;
  value: string;
  accent?: boolean;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={styles.tile}>
      <View style={styles.tileIcon}>
        <AppIcon name={icon} size={15} color={C.lime} />
      </View>
      <Text
        style={[styles.tileValue, accent && styles.tileValueAccent]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      <Text style={styles.tileLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.45 },
  hidden: { opacity: 0 },

  // Signed-out and unavailable states
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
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

  // Hero: the ride on an ink card
  hero: {
    borderRadius: 26,
    backgroundColor: C.ink,
    borderWidth: t.dark ? 1 : 0,
    borderColor: C.border,
    padding: 18,
  },
  stop: { flexDirection: "row", alignItems: "stretch", gap: 14 },
  stopBody: { paddingBottom: 16 },
  // Dots line up with the city names (label 16 + city line 24).
  marker: { width: 14, alignItems: "center" },
  markerOrigin: { paddingTop: 23 },
  rail: { width: 2, borderRadius: 1, backgroundColor: C.inkLine },
  railDown: { flex: 1, marginTop: 4 },
  railUp: { height: 19, marginBottom: 4 },
  heroLabel: {
    color: C.onInkMuted,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  city: {
    color: C.onInk,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: "800",
    letterSpacing: -0.4,
    marginTop: 1,
  },
  departs: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  departsText: { flexShrink: 1, color: C.onInkMuted, fontSize: 13 },
  heroRule: { height: 1, backgroundColor: C.inkLine, marginVertical: 16 },
  seatsHead: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  seatsValue: {
    color: C.onInk,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "800",
    letterSpacing: -1,
    marginTop: 2,
  },
  seatsOf: { color: C.onInkMuted, fontSize: 18, fontWeight: "700", letterSpacing: -0.4 },
  remaining: { alignItems: "flex-end" },
  remainingValue: {
    color: C.lime,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
  },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: C.inkRaised,
    overflow: "hidden",
    marginTop: 12,
  },
  fill: { height: "100%", borderRadius: 4, backgroundColor: C.lime },
  tiles: { flexDirection: "row", gap: 10, marginTop: 16 },
  tile: { flex: 1, minWidth: 0, borderRadius: 18, backgroundColor: C.inkRaised, padding: 12 },
  tileIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: C.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  tileValue: {
    color: C.onInk,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
    marginTop: 10,
  },
  tileValueAccent: { color: C.lime },
  tileLabel: { color: C.onInkMuted, fontSize: 12, marginTop: 1 },

  // Edit trip row
  row: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { color: C.text, fontSize: 15, fontWeight: "700", letterSpacing: -0.2 },
  rowText: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },

  // Live location strip
  live: {
    minHeight: 64,
    borderRadius: 20,
    backgroundColor: C.field,
    paddingLeft: 14,
    paddingRight: 10,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  liveOn: { backgroundColor: C.limeSoft },
  liveIndicator: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  liveIndicatorOn: { backgroundColor: C.ink, borderColor: C.ink },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.lime },
  liveTitle: { color: C.text, fontSize: 15, fontWeight: "800", letterSpacing: -0.2 },
  liveText: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  liveButton: {
    minHeight: 44,
    minWidth: 68,
    paddingHorizontal: 16,
    borderRadius: Design.radius.pill,
    backgroundColor: C.ink,
    borderWidth: 1,
    borderColor: t.dark ? C.inkLine : C.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  liveButtonStop: { backgroundColor: C.surface, borderColor: C.border },
  liveButtonText: { color: C.lime, fontSize: 14, fontWeight: "800" },
  liveButtonStopText: { color: C.danger },

  // Error notice
  errorCard: { borderRadius: 18, backgroundColor: C.dangerSoft, padding: 14 },
  errorHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  errorText: {
    flex: 1,
    color: C.danger,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
  },

  // Lifecycle
  sectionLabel: {
    color: C.muted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    marginTop: 10,
    marginBottom: 10,
    marginLeft: 4,
  },
  lifecycle: { gap: 10 },
  steps: { flexDirection: "row", marginBottom: 6 },
  step: { flex: 1, minWidth: 0, alignItems: "center", gap: 6 },
  stepTrack: { height: 22, flexDirection: "row", alignItems: "center", alignSelf: "stretch" },
  stepLine: { flex: 1, height: 2, borderRadius: 1, backgroundColor: C.border },
  stepLineDone: { backgroundColor: C.mark },
  stepDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: C.field,
    borderWidth: 1.5,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  stepDotDone: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: C.mark,
    borderColor: C.mark,
  },
  stepDotCurrent: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: C.lime,
    borderWidth: 2,
    borderColor: C.mark,
  },
  stepCore: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.onLime },
  stepText: { color: C.muted, fontSize: 11, fontWeight: "600" },
  stepTextCurrent: { color: C.text, fontWeight: "800" },
  actionRow: { flexDirection: "row", gap: 10 },
  half: { flex: 1, paddingHorizontal: 12 },
  cancelLink: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    alignSelf: "center",
    paddingHorizontal: 18,
    borderRadius: Design.radius.pill,
  },
  cancelPressed: { backgroundColor: C.dangerSoft },
  cancelText: { color: C.danger, fontSize: 14, fontWeight: "700" },

  // Complete / cancel confirmation
  confirm: { gap: 10, marginTop: 12, borderColor: C.mark },
  confirmDanger: { borderColor: C.danger },
  confirmHead: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 4 },
  confirmIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmIconDanger: { backgroundColor: C.dangerSoft },
  confirmTitle: { color: C.text, fontSize: 17, fontWeight: "800", letterSpacing: -0.3 },
  confirmText: { color: C.muted, fontSize: 13.5, lineHeight: 20, marginTop: 4 },

  // Closed ride
  closed: { flexDirection: "row", alignItems: "center", gap: 14 },
  closedIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  closedIconDanger: { backgroundColor: C.dangerSoft },
  closedTitle: { color: C.text, fontSize: 16, fontWeight: "800", letterSpacing: -0.3 },
  closedText: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 3 },

  passengers: { marginTop: 10 },

  // Linked bookings note
  note: {
    padding: 16,
    borderRadius: 18,
    backgroundColor: C.limeSoft,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  noteIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  noteTitle: { color: C.text, fontSize: 15, fontWeight: "800", letterSpacing: -0.2 },
  noteText: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 2 },

  saving: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 4,
  },
  savingText: { color: C.muted, fontSize: 14, fontWeight: "600" },
}));
