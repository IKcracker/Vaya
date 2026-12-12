import { Design } from "@/constants/design";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useMemo, useState, useCallback } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { RouteMap, RouteMapFallback } from "@/components/route-map";
import {
  Badge,
  Chip,
  IconButton,
  RouteDot,
  RouteLine,
  ScreenHeader,
} from "@/components/ui/kit";
import { PressableScale, Skeleton, enter } from "@/components/ui/motion";
import { Odometer } from "@/components/ui/odometer";
import { themedStyles, useDesign } from "@/hooks/use-design";
import { haptic } from "@/lib/haptics";
import { distanceToTown, useCurrentCity } from "@/lib/location";
import {
  API_URL,
  getRoutePreview,
  PublicTrip,
  RoutePreview,
  searchTrips,
} from "@/lib/api";

type SortBy = "time" | "price" | "seats" | "near";
/** Which kind of trip to list when a route has both rank taxis and private rides. */
type Kind = "all" | "taxi" | "ride";

/** Where the passenger gets off: the searched town on the way, or the trip's last town. */
function endTown(trip: PublicTrip) {
  return trip.rank?.stop?.name ?? trip.to;
}

/** The fare per seat to where the passenger gets off. */
function seatFare(trip: PublicTrip) {
  return trip.rank?.stop?.fare ?? trip.fare;
}

function seatFareCents(trip: PublicTrip) {
  return trip.rank?.stop?.fareCents ?? trip.fareCents;
}

/** What a taxi passes: where it carries on to after the passenger's stop, or its towns on the way. */
function viaText(trip: PublicTrip) {
  const rank = trip.rank;
  if (!rank) return null;
  if (rank.stop) return "Taxi goes on to " + trip.to;
  return rank.stops?.length ? "via " + rank.stops.map((stop) => stop.name).join(" · ") : null;
}

function tripParams(trip: PublicTrip, passengers: number) {
  const stop = trip.rank?.stop?.name;
  return { id: trip.id, passengers: String(passengers), ...(stop ? { stop } : {}) };
}

/** Within this distance a ride's departure town counts as "near you". */
const NEAR_KM = 25;

function formatDeparture(value: string) {
  const d = new Date(value);
  return {
    day: new Intl.DateTimeFormat("en-ZA", {
      weekday: "short",
      day: "2-digit",
      month: "short",
    }).format(d),
    time: new Intl.DateTimeFormat("en-ZA", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d),
  };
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
function byDeparture(a: PublicTrip, b: PublicTrip) {
  return new Date(a.departureAt).getTime() - new Date(b.departureAt).getTime();
}

/** One row of the results: a single trip, or every taxi time of one rank route on one day. */
type ResultItem =
  | { kind: "trip"; trip: PublicTrip }
  | { kind: "route"; key: string; times: PublicTrip[] };

/** Taxis of the same rank route on the same day share one card. Null for a private ride. */
function routeDayKey(trip: PublicTrip) {
  return trip.rank
    ? trip.rank.routeId + "|" + new Date(trip.departureAt).toDateString()
    : null;
}

/**
 * Folds the taxi times of a route into one item, placed where its best-ranked time
 * would have been, so the chosen sort order still holds between cards.
 */
function groupResults(trips: PublicTrip[]): ResultItem[] {
  const groups = new Map<string, PublicTrip[]>();
  for (const trip of trips) {
    const key = routeDayKey(trip);
    if (key) groups.set(key, [...(groups.get(key) ?? []), trip]);
  }
  const placed = new Set<string>();
  const items: ResultItem[] = [];
  for (const trip of trips) {
    const key = routeDayKey(trip);
    const times = key ? groups.get(key) : undefined;
    if (!key || !times || times.length < 2) {
      items.push({ kind: "trip", trip });
    } else if (!placed.has(key)) {
      placed.add(key);
      items.push({ kind: "route", key, times: [...times].sort(byDeparture) });
    }
  }
  return items;
}

export default function SearchResultsScreen() {
  const styles = useStyles();
  const { dark, color: C } = useDesign();
  const [retryVersion, setRetryVersion] = useState(0);
  const router = useRouter();
  const params = useLocalSearchParams<{
    from?: string;
    to?: string;
    date?: string;
    passengers?: string;
    rank?: string;
  }>();
  // Set when the passenger came from a rank's page: only that rank's taxis are listed.
  const rankId = typeof params.rank === "string" ? params.rank : "";
  const from = typeof params.from === "string" ? params.from : "";
  const to = typeof params.to === "string" ? params.to : "";
  const date = typeof params.date === "string" ? params.date : "";
  const passengers = Math.min(
    8,
    Math.max(
      1,
      Number(typeof params.passengers === "string" ? params.passengers : "1") ||
        1,
    ),
  );
  const [trips, setTrips] = useState<PublicTrip[]>([]);
  const [route, setRoute] = useState<RoutePreview | null>(null);
  const [routeMessage, setRouteMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [sortBy, setSortBy] = useState<SortBy>("time");
  const [kindChoice, setKindChoice] = useState<Kind>("all");
  // Which route cards the person opened or closed by hand, by route and day.
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  // Where the person is, when another screen has already located them (no prompt here).
  const here = useCurrentCity();
  const coords = here.coords;
  const sort: SortBy = sortBy === "near" && !coords ? "time" : sortBy;

  const searchSummary = useMemo(
    () =>
      date
        ? new Intl.DateTimeFormat("en-ZA", {
            weekday: "short",
            day: "2-digit",
            month: "short",
          }).format(new Date(`${date}T12:00:00`))
        : "Any date",
    [date],
  );

  useFocusEffect(
    useCallback(
      () => {
        setLoading(true);
        setError(null);
        setRoute(null);
        setRouteMessage(null);
        let active = true;

        searchTrips({ from, to, date, passengers, rank: rankId || undefined })
          .then((tripResponse) => {
            if (!active) return;
            setTrips(tripResponse.trips);
          })
          .catch((reason: unknown) => {
            if (active)
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to search rides",
              );
          })
          .finally(() => {
            if (active) setLoading(false);
          });

        getRoutePreview(from, to)
          .then((response) => {
            if (!active) return;
            setRoute(response.route);
            setRouteMessage(response.error ?? null);
          })
          .catch((reason: unknown) => {
            if (active)
              setRouteMessage(
                reason instanceof Error
                  ? reason.message
                  : "Map route unavailable",
              );
          });

        return () => {
          active = false;
        };
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps -- Retry and refresh counters intentionally reload this request.
      [date, from, passengers, to, rankId, retryVersion],
    ),
  );

  const taxiCount = useMemo(() => trips.filter((trip) => trip.rank).length, [trips]);
  const mixed = taxiCount > 0 && taxiCount < trips.length;
  const kind: Kind = mixed ? kindChoice : "all";
  const sortedTrips = useMemo(() => {
    const copy = trips.filter((trip) =>
      kind === "all" ? true : kind === "taxi" ? Boolean(trip.rank) : !trip.rank,
    );
    if (sort === "price")
      return copy.sort((a, b) => seatFareCents(a) - seatFareCents(b));
    if (sort === "seats")
      return copy.sort((a, b) => b.availableSeats - a.availableSeats);
    if (sort === "near" && coords) {
      // Closest departure town first; towns we can't place go last, earliest first.
      const away = new Map(copy.map((trip) => [trip.id, distanceToTown(trip.from, coords)]));
      return copy.sort((a, b) => {
        const da = away.get(a.id) ?? null;
        const db = away.get(b.id) ?? null;
        if (da === null || db === null)
          return da === db ? byDeparture(a, b) : da === null ? 1 : -1;
        return da - db || byDeparture(a, b);
      });
    }
    return copy.sort(byDeparture);
  }, [coords, kind, sort, trips]);
  const items = useMemo(() => groupResults(sortedTrips), [sortedTrips]);

  const sortOptions: { value: SortBy; label: string }[] = [
    { value: "time", label: "Earliest" },
    ...(coords ? [{ value: "near" as const, label: "Nearest" }] : []),
    { value: "price", label: "Lowest price" },
    { value: "seats", label: "Most seats" },
  ];

  function editSearch() {
    router.push({
      pathname: "/search",
      params: { from, to, date, passengers: String(passengers) },
    });
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <ScreenHeader
          title={taxiCount && !mixed ? "Taxis leaving" : "Available trips"}
          fallback="/search"
          right={
            <IconButton
              icon="tune"
              accessibilityLabel="Edit search"
              onPress={editSearch}
            />
          }
        />
      </View>
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => {
              setLoading(true);
              setRetryVersion((value) => value + 1);
            }}
            tintColor={C.primary}
            colors={[C.primary]}
            progressBackgroundColor={C.surface}
          />
        }
      >
        <Animated.View entering={enter(0)}>
          <PressableScale
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityLabel="Edit route, date and seats"
            style={styles.summary}
            onPress={editSearch}
          >
            <View style={styles.summaryRoute}>
              <View style={styles.summaryRail}>
                <RouteDot kind="origin" onInk />
                <RouteLine height={10} onInk />
                <RouteDot kind="destination" onInk />
              </View>
              <View style={styles.flex}>
                <Text style={styles.summaryCity} numberOfLines={1}>
                  {from || "Departure city"}
                </Text>
                <Text
                  style={[styles.summaryCity, styles.summaryCityTo]}
                  numberOfLines={1}
                >
                  {to || "Destination city"}
                </Text>
              </View>
              <View style={styles.editPill}>
                <AppIcon name="edit" size={13} color={C.onLime} />
                <Text style={styles.editPillText}>Edit</Text>
              </View>
            </View>
            <View style={styles.summaryMeta}>
              <View style={styles.summaryMetaItem}>
                <AppIcon name="calendar" size={14} color={C.lime} />
                <Text style={styles.summaryMetaText}>{searchSummary}</Text>
              </View>
              <View style={styles.summaryMetaItem}>
                <AppIcon name="seat" size={14} color={C.lime} />
                <Text style={styles.summaryMetaText}>
                  {passengers + (passengers === 1 ? " seat" : " seats")}
                </Text>
              </View>
            </View>
          </PressableScale>
        </Animated.View>

        <Animated.View entering={enter(1)} style={styles.resultsHeading}>
          <View style={styles.flex}>
            <Text style={styles.heading} accessibilityRole="header">
              {loading
                ? "Finding your ride"
                : error
                  ? "Available trips"
                  : sortedTrips.length +
                    (kind === "ride" || taxiCount === 0
                      ? sortedTrips.length === 1
                        ? " ride available"
                        : " rides available"
                      : kind === "taxi" || !mixed
                        ? sortedTrips.length === 1
                          ? " taxi time"
                          : " taxi times"
                        : sortedTrips.length === 1
                          ? " departure"
                          : " departures")}
            </Text>
            <Text style={styles.subtitle}>
              {taxiCount && kind !== "ride"
                ? "Taxis leave when full, so times are a guide. Booking holds your seat."
                : "Choose the journey that suits you."}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showMap ? "Hide route map" : "Show route map"}
            accessibilityState={{ expanded: showMap }}
            style={({ pressed }) => [
              styles.mapToggle,
              showMap && styles.mapToggleActive,
              pressed && styles.pressed,
            ]}
            onPress={() => {
              haptic.select();
              setShowMap((value) => !value);
            }}
          >
            <AppIcon
              name="map"
              size={17}
              color={showMap ? (dark ? C.onLime : C.lime) : C.text}
            />
            <Text
              style={[
                styles.mapToggleText,
                showMap && styles.mapToggleTextActive,
              ]}
            >
              {showMap ? "Hide" : "Map"}
            </Text>
          </Pressable>
        </Animated.View>
        {showMap ? (
          <Animated.View entering={enter(0)} style={styles.mapWrap}>
            {route ? (
              <RouteMap route={route} from={from} to={to} height={320} />
            ) : (
              <RouteMapFallback
                from={from || "Start"}
                to={to || "Destination"}
                message={routeMessage ?? "Loading road route…"}
                height={320}
              />
            )}
          </Animated.View>
        ) : null}
        <Animated.View entering={enter(2)}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filtersScroll}
            contentContainerStyle={styles.filters}
          >
            {mixed
              ? (
                  [
                    { value: "all", label: "All" },
                    { value: "taxi", label: "Taxis" },
                    { value: "ride", label: "Private rides" },
                  ] as const
                ).map((option) => (
                  <Chip
                    key={option.value}
                    label={option.label}
                    icon={option.value === "taxi" ? "taxi" : option.value === "ride" ? "car" : undefined}
                    selected={kind === option.value}
                    onPress={() => {
                      if (kind !== option.value) haptic.select();
                      setKindChoice(option.value);
                    }}
                  />
                ))
              : null}
            {mixed ? <View style={styles.filterRule} /> : null}
            {sortOptions.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                icon={option.value === "near" ? "locate" : undefined}
                selected={sort === option.value}
                onPress={() => {
                  if (sort !== option.value) haptic.select();
                  setSortBy(option.value);
                }}
              />
            ))}
          </ScrollView>
        </Animated.View>

        {loading ? (
          <View
            accessible
            accessibilityLabel="Searching for taxis and rides. Checking departures for your route."
          >
            {[0, 1, 2].map((slot) => (
              <View key={slot} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.flex}>
                    <Skeleton style={styles.skeletonTime} />
                    <Skeleton style={styles.skeletonDay} />
                  </View>
                  <Skeleton style={styles.skeletonPrice} />
                </View>
                <Skeleton style={styles.skeletonCity} />
                <Skeleton style={[styles.skeletonCity, styles.skeletonCityShort]} />
                <View style={styles.driverRow}>
                  <Skeleton style={styles.skeletonAvatar} />
                  <View style={styles.flex}>
                    <Skeleton style={styles.skeletonName} />
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : error ? (
          <Animated.View entering={enter(3)} style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <AppIcon name="offline" size={21} color={C.primaryDark} />
            </View>
            <Text style={styles.emptyTitle}>We couldn’t load departures</Text>
            <Text style={styles.emptyText}>{error}</Text>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.emptyAction,
                pressed && styles.pressed,
              ]}
              onPress={() => setRetryVersion((value) => value + 1)}
            >
              <Text style={styles.linkText}>Try again</Text>
              <AppIcon name="arrow" size={17} color={C.primary} />
            </Pressable>
          </Animated.View>
        ) : sortedTrips.length === 0 ? (
          <Animated.View entering={enter(3)} style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <AppIcon name="car" size={21} color={C.primaryDark} />
            </View>
            <Text style={styles.emptyTitle}>Nothing on this route yet</Text>
            <Text style={styles.emptyText}>
              Try another date or a nearby departure town. Taxi routes are added
              as associations join Vaya, and rides as drivers publish them.
            </Text>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.emptyAction,
                pressed && styles.pressed,
              ]}
              onPress={editSearch}
            >
              <Text style={styles.linkText}>Edit search</Text>
              <AppIcon name="arrow" size={17} color={C.primary} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.emptyAction,
                pressed && styles.pressed,
              ]}
              onPress={() => router.push("/ranks")}
            >
              <Text style={styles.linkText}>See all taxi ranks and where they go</Text>
              <AppIcon name="arrow" size={17} color={C.primary} />
            </Pressable>
          </Animated.View>
        ) : (
          items.map((item, index) => {
            if (item.kind === "route") {
              // A lone card has the screen to itself, so it starts open.
              const open = opened[item.key] ?? items.length === 1;
              return (
                <TaxiRouteCard
                  key={item.key}
                  times={item.times}
                  index={index}
                  open={open}
                  coords={coords}
                  onToggle={() => {
                    haptic.select();
                    setOpened((value) => ({ ...value, [item.key]: !open }));
                  }}
                  onChoose={(trip) =>
                    router.push({
                      pathname: "/trip/[id]",
                      params: tripParams(trip, passengers),
                    })
                  }
                />
              );
            }
            const trip = item.trip;
            const departure = formatDeparture(trip.departureAt);
            const image = trip.driver.profileImageUrl;
            const imageUrl = image
              ? /^https?:\/\//i.test(image)
                ? image
                : API_URL + image
              : null;
            const km = distanceToTown(trip.from, coords);
            const near = km !== null && km <= NEAR_KM;
            // A taxi from a rank: it leaves when full, so its time is an estimate.
            const rank = trip.rank ?? null;
            const filled = trip.seatCapacity
              ? Math.min(1, trip.seatsBooked / trip.seatCapacity)
              : 0;
            return (
              <Animated.View key={trip.id} entering={enter(3 + Math.min(index, 5))}>
                <PressableScale
                  scaleTo={0.98}
                  accessibilityRole="button"
                  accessibilityLabel={
                    rank
                      ? "Taxi, leaves when full, about " +
                        departure.time +
                        ", " +
                        trip.from +
                        " to " +
                        endTown(trip) +
                        ", " +
                        seatFare(trip) +
                        " per seat, " +
                        trip.seatsBooked +
                        " of " +
                        trip.seatCapacity +
                        " seats taken, from " +
                        rank.name
                      : departure.time +
                        ", " +
                        trip.from +
                        " to " +
                        endTown(trip) +
                        ", " +
                        seatFare(trip) +
                        " per seat, with " +
                        trip.driver.name
                  }
                  onPress={() =>
                    router.push({
                      pathname: "/trip/[id]",
                      params: tripParams(trip, passengers),
                    })
                  }
                  style={styles.card}
                >
                  <View style={styles.cardTop}>
                    <View style={styles.flex}>
                      <Odometer
                        value={departure.time}
                        height={32}
                        style={styles.time}
                        delay={260 + Math.min(index, 5) * 90}
                        stagger={30}
                      />
                      <Text style={styles.departureDay}>
                        {rank
                          ? departure.day +
                            (rank.loading ? " · loading now" : " · about this time")
                          : departure.day}
                      </Text>
                    </View>
                    <View style={styles.priceWrap}>
                      <Text style={styles.price} numberOfLines={1}>
                        {seatFare(trip)}
                        <Text style={styles.perSeat}> / seat</Text>
                      </Text>
                      <View style={styles.badgeWrap}>
                        <Badge
                          tone={rank?.loading ? "ink" : "lime"}
                          label={
                            rank?.loading
                              ? "Loading now"
                              : trip.availableSeats +
                                (trip.availableSeats === 1 ? " seat" : " seats") +
                                " left"
                          }
                        />
                      </View>
                    </View>
                  </View>
                  <View style={styles.route}>
                    <View style={styles.stop}>
                      <View style={styles.stopMarker}>
                        <RouteDot kind="origin" />
                      </View>
                      <Text style={styles.city} numberOfLines={1}>
                        {trip.from}
                      </Text>
                      {km !== null ? (
                        <View style={[styles.distance, near && styles.distanceNear]}>
                          <AppIcon
                            name="locate"
                            size={11}
                            color={near ? C.primaryDark : C.muted}
                          />
                          <Text
                            style={[styles.distanceText, near && styles.distanceTextNear]}
                            numberOfLines={1}
                          >
                            {near ? "Near you" : Math.round(km) + " km from you"}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.stopMarker}>
                      <RouteLine height={14} />
                    </View>
                    <View style={styles.stop}>
                      <View style={styles.stopMarker}>
                        <RouteDot kind="destination" />
                      </View>
                      <View style={styles.flex}>
                        <Text style={styles.cityEnd} numberOfLines={1}>
                          {endTown(trip)}
                        </Text>
                        {viaText(trip) ? (
                          <Text style={styles.via} numberOfLines={1}>
                            {viaText(trip)}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  </View>
                  {rank ? (
                    <View style={styles.fill}>
                      <View style={styles.fillTrack}>
                        <View
                          style={[styles.fillBar, { width: `${Math.round(filled * 100)}%` }]}
                        />
                      </View>
                      <Text style={styles.fillText} numberOfLines={1}>
                        <Text style={styles.fillCount}>
                          {trip.seatsBooked + " of " + trip.seatCapacity}
                        </Text>
                        {" seats taken · leaves when full"}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.driverRow}>
                    <View style={styles.avatar}>
                      {rank ? (
                        <AppIcon name="taxi" size={20} color={C.primaryDark} />
                      ) : imageUrl ? (
                        <Image
                          source={{ uri: imageUrl }}
                          style={styles.avatarImage}
                          contentFit="cover"
                        />
                      ) : (
                        <Text style={styles.avatarText}>
                          {initials(trip.driver.name)}
                        </Text>
                      )}
                    </View>
                    <View style={styles.flex}>
                      <Text numberOfLines={1} style={styles.name}>
                        {rank ? rank.name : trip.driver.name}
                      </Text>
                      <View style={styles.verification}>
                        {!rank && trip.driver.verified ? (
                          <AppIcon name="verified" size={13} color={C.primary} />
                        ) : null}
                        <Text style={styles.driverMeta} numberOfLines={1}>
                          {rank
                            ? "Taxi · " + rank.association
                            : (trip.driver.verified
                            ? "Verified driver"
                            : "Verification pending") +
                            " · " +
                            (trip.driver.vehicle || "Vehicle details on ride")}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.cardArrow}>
                      <AppIcon name="arrow" size={18} color={C.text} />
                    </View>
                  </View>
                </PressableScale>
              </Animated.View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * Every taxi time of one rank route on one day, folded into a single card.
 * The header shows the next taxi; opening it lists the times with the seats left on each.
 */
function TaxiRouteCard({
  times,
  index,
  open,
  coords,
  onToggle,
  onChoose,
}: {
  times: PublicTrip[];
  index: number;
  open: boolean;
  coords: Parameters<typeof distanceToTown>[1];
  onToggle: () => void;
  onChoose: (trip: PublicTrip) => void;
}) {
  const styles = useStyles();
  const { color: C } = useDesign();
  const next = times.find((trip) => trip.rank?.loading) ?? times[0];
  const rank = next.rank;
  if (!rank) return null;
  const nextAt = formatDeparture(next.departureAt);
  const first = formatDeparture(times[0].departureAt).time;
  const last = formatDeparture(times[times.length - 1].departureAt).time;
  const km = distanceToTown(next.from, coords);
  const near = km !== null && km <= NEAR_KM;
  return (
    <Animated.View entering={enter(3 + Math.min(index, 5))} style={styles.card}>
      <PressableScale
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={
          "Taxis from " +
          rank.name +
          ", " +
          next.from +
          " to " +
          endTown(next) +
          ", " +
          seatFare(next) +
          " per seat, " +
          times.length +
          " times from " +
          first +
          " to " +
          last +
          ". " +
          (open ? "Hide the times" : "Show the times")
        }
        onPress={onToggle}
      >
        <View style={styles.cardTop}>
          <View style={styles.flex}>
            <Odometer
              value={nextAt.time}
              height={32}
              style={styles.time}
              delay={260 + Math.min(index, 5) * 90}
              stagger={30}
            />
            <Text style={styles.departureDay}>
              {nextAt.day + (rank.loading ? " · loading now" : " · next taxi")}
            </Text>
          </View>
          <View style={styles.priceWrap}>
            <Text style={styles.price} numberOfLines={1}>
              {seatFare(next)}
              <Text style={styles.perSeat}> / seat</Text>
            </Text>
            <View style={styles.badgeWrap}>
              <Badge
                tone={rank.loading ? "ink" : "lime"}
                label={times.length + " times"}
              />
            </View>
          </View>
        </View>
        <View style={styles.route}>
          <View style={styles.stop}>
            <View style={styles.stopMarker}>
              <RouteDot kind="origin" />
            </View>
            <Text style={styles.city} numberOfLines={1}>
              {next.from}
            </Text>
            {km !== null ? (
              <View style={[styles.distance, near && styles.distanceNear]}>
                <AppIcon name="locate" size={11} color={near ? C.primaryDark : C.muted} />
                <Text
                  style={[styles.distanceText, near && styles.distanceTextNear]}
                  numberOfLines={1}
                >
                  {near ? "Near you" : Math.round(km) + " km from you"}
                </Text>
              </View>
            ) : null}
          </View>
          <View style={styles.stopMarker}>
            <RouteLine height={14} />
          </View>
          <View style={styles.stop}>
            <View style={styles.stopMarker}>
              <RouteDot kind="destination" />
            </View>
            <View style={styles.flex}>
              <Text style={styles.cityEnd} numberOfLines={1}>
                {endTown(next)}
              </Text>
              {viaText(next) ? (
                <Text style={styles.via} numberOfLines={1}>
                  {viaText(next)}
                </Text>
              ) : null}
            </View>
          </View>
        </View>
        <View style={styles.driverRow}>
          <View style={styles.avatar}>
            <AppIcon name="taxi" size={20} color={C.primaryDark} />
          </View>
          <View style={styles.flex}>
            <Text numberOfLines={1} style={styles.name}>
              {rank.name}
            </Text>
            <Text style={styles.routeSpan} numberOfLines={1}>
              <Text style={styles.fillCount}>{first + " to " + last}</Text>
              {" · leaves when full"}
            </Text>
          </View>
          <View style={[styles.cardArrow, open && styles.cardArrowOpen]}>
            <View style={{ transform: [{ rotate: open ? "-90deg" : "90deg" }] }}>
              <AppIcon name="chevron" size={20} color={open ? C.onLime : C.text} />
            </View>
          </View>
        </View>
      </PressableScale>
      {open ? (
        <Animated.View entering={enter(0)} style={styles.times}>
          <Text style={styles.timesTitle}>Choose a time</Text>
          <View style={styles.timeGrid}>
            {times.map((trip) => {
              const at = formatDeparture(trip.departureAt).time;
              const loading = Boolean(trip.rank?.loading);
              const filled = trip.seatCapacity
                ? Math.min(1, trip.seatsBooked / trip.seatCapacity)
                : 0;
              return (
                <PressableScale
                  key={trip.id}
                  scaleTo={0.96}
                  accessibilityRole="button"
                  accessibilityLabel={
                    "Taxi, leaves when full, about " +
                    at +
                    (loading ? ", loading now" : "") +
                    ", " +
                    trip.availableSeats +
                    (trip.availableSeats === 1 ? " seat left" : " seats left")
                  }
                  style={[styles.timeTile, loading && styles.timeTileLoading]}
                  onPress={() => onChoose(trip)}
                >
                  <Text style={styles.tileTime}>{at}</Text>
                  <Text
                    style={[styles.tileSeats, loading && styles.tileSeatsLoading]}
                    numberOfLines={1}
                  >
                    {(loading ? "Loading · " : "") + trip.availableSeats + " left"}
                  </Text>
                  <View style={styles.tileTrack}>
                    <View
                      style={[styles.tileBar, { width: `${Math.round(filled * 100)}%` }]}
                    />
                  </View>
                </PressableScale>
              );
            })}
          </View>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.8 },
  header: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 4,
  },
  page: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 40,
  },

  // Route summary (ink)
  summary: {
    padding: 18,
    borderRadius: 26,
    backgroundColor: C.ink,
    borderWidth: t.dark ? 1 : 0,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  summaryRoute: { flexDirection: "row", alignItems: "center", gap: 14 },
  summaryRail: { width: 13, alignItems: "center" },
  summaryCity: {
    color: C.onInk,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  summaryCityTo: { marginTop: 8 },
  editPill: {
    minHeight: 34,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 13,
    borderRadius: Design.radius.pill,
    backgroundColor: C.lime,
    alignItems: "center",
    justifyContent: "center",
  },
  editPillText: { color: C.onLime, fontSize: 13, fontWeight: "700" },
  summaryMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 16,
    rowGap: 8,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: C.inkLine,
  },
  summaryMetaItem: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  summaryMetaText: { color: C.onInkMuted, fontSize: 13, fontWeight: "600", flexShrink: 1 },

  // Results heading, map and sort
  resultsHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 28,
  },
  heading: {
    color: C.text,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "800",
    letterSpacing: -0.7,
  },
  subtitle: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  mapToggle: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 15,
    borderRadius: Design.radius.pill,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  mapToggleActive: t.dark
    ? { backgroundColor: C.lime, borderColor: C.lime }
    : { backgroundColor: C.ink, borderColor: C.ink },
  mapToggleText: { color: C.text, fontSize: 13, fontWeight: "700" },
  mapToggleTextActive: { color: t.dark ? C.onLime : C.onInk },
  mapWrap: {
    borderRadius: Design.radius.card,
    overflow: "hidden",
    marginTop: 16,
    borderWidth: 1,
    borderColor: C.border,
  },
  filtersScroll: {
    flexGrow: 0,
    marginHorizontal: -20,
    marginTop: 16,
    marginBottom: 18,
  },
  filters: { gap: 8, paddingHorizontal: 20 },

  // Ride cards
  card: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    padding: 18,
    marginBottom: 12,
    boxShadow: t.shadow.card,
  },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  time: {
    color: C.text,
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -1,
  },
  departureDay: { color: C.muted, fontSize: 12, fontWeight: "600", marginTop: 3 },
  priceWrap: { alignItems: "flex-end", maxWidth: "55%", gap: 8 },
  price: {
    color: C.text,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
  },
  perSeat: {
    color: C.muted,
    fontSize: 12,
    fontWeight: "500",
    letterSpacing: 0,
  },
  badgeWrap: { alignItems: "flex-end" },
  filterRule: { width: 1, alignSelf: "stretch", marginVertical: 8, backgroundColor: C.border },
  // How full a rank taxi is: it leaves when the bar is full.
  fill: { marginTop: 14, gap: 7 },
  fillTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: C.field,
    overflow: "hidden",
  },
  fillBar: { height: 6, borderRadius: 3, backgroundColor: C.primary },
  fillText: { color: C.muted, fontSize: 12, fontWeight: "600" },
  fillCount: { color: C.text, fontWeight: "800" },
  route: { marginTop: 16 },
  stop: { flexDirection: "row", alignItems: "center", gap: 12 },
  stopMarker: { width: 13, alignItems: "center" },
  city: {
    flex: 1,
    color: C.text,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  distance: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexShrink: 0,
    maxWidth: "50%",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Design.radius.pill,
    backgroundColor: C.field,
  },
  distanceNear: { backgroundColor: C.limeSoft },
  distanceText: { color: C.muted, fontSize: 11.5, fontWeight: "700" },
  distanceTextNear: { color: C.primaryDark },
  driverRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: C.divider,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    overflow: "hidden",
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: { width: "100%" as const, height: "100%" as const },
  avatarText: { color: C.primaryDark, fontSize: 14, fontWeight: "800" },
  name: { color: C.text, fontSize: 14, fontWeight: "700" },
  verification: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 3,
  },
  driverMeta: { flexShrink: 1, color: C.muted, fontSize: 12 },
  cardArrow: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },

  // A route's taxi times, shown when its card is opened
  routeSpan: { color: C.muted, fontSize: 12, marginTop: 3 },
  cityEnd: { color: C.text, fontSize: 16, fontWeight: "800", letterSpacing: -0.3 },
  via: { color: C.muted, fontSize: 12, marginTop: 2 },
  cardArrowOpen: { backgroundColor: C.lime },
  times: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: C.divider,
  },
  timesTitle: {
    color: C.muted,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.2,
    marginBottom: 10,
  },
  timeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  timeTile: {
    flexBasis: "30%",
    flexGrow: 1,
    maxWidth: "32%",
    minHeight: 68,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.field,
    justifyContent: "center",
  },
  timeTileLoading: { backgroundColor: C.limeSoft, borderColor: C.primary },
  tileTime: {
    color: C.text,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.4,
    fontVariant: ["tabular-nums"],
  },
  tileSeats: { color: C.muted, fontSize: 11.5, fontWeight: "600", marginTop: 2 },
  tileSeatsLoading: { color: C.primaryDark, fontWeight: "700" },
  tileTrack: {
    height: 4,
    borderRadius: 2,
    marginTop: 8,
    backgroundColor: C.border,
    overflow: "hidden",
  },
  tileBar: { height: 4, borderRadius: 2, backgroundColor: C.primary },

  // Loading placeholders, shaped like a ride card
  skeletonTime: { width: 86, height: 28, borderRadius: 10 },
  skeletonDay: { width: 70, height: 12, marginTop: 8 },
  skeletonPrice: { width: 80, height: 24, borderRadius: 10 },
  skeletonCity: { width: "55%", height: 16, marginTop: 18 },
  skeletonCityShort: { width: "40%", marginTop: 12 },
  skeletonAvatar: { width: 42, height: 42, borderRadius: 21 },
  skeletonName: { width: "60%", height: 14 },

  // Error / empty
  emptyCard: {
    padding: 22,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  emptyIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: {
    color: C.text,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  emptyText: { color: C.muted, fontSize: 13, lineHeight: 20, marginTop: 6 },
  emptyAction: {
    minHeight: 44,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    alignSelf: "flex-start",
    marginTop: 8,
  },
  linkText: { color: C.primary, fontSize: 14, fontWeight: "700" },
}));
