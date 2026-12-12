import { PassengerHome } from "@/components/passenger-home";
import { useTravelMode } from "@/providers/travel-mode-provider";
import { describeBooking, isUpcomingBooking } from "@/lib/trip-state";
import DriverDashboard from "./explore";
import { useHomeStyles } from "@/constants/home-styles";
import { router, useFocusEffect } from "expo-router";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchMarshalProfile, fetchPassengerTrips, PassengerTrip, type MarshalProfile } from "@/lib/auth";
import {
  API_URL,
  getRoutePreview,
  PublicTrip,
  RoutePreview,
  searchTrips,
} from "@/lib/api";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";
import { routeIdeas, routeKey, summarizeRoutes } from "@/lib/routes";
import { distanceToTown, useCurrentCity } from "@/lib/location";

/** Rides leaving within this distance of the person count as local. */
const LOCAL_KM = 60;
function PassengerHomeScreen() {
  const { loading, session, passenger, user } = usePassengerAuth();
  const here = useCurrentCity();
  const [trips, setTrips] = useState<PassengerTrip[]>([]);
  const [available, setAvailable] = useState<PublicTrip[]>([]);
  const [routePreviews, setRoutePreviews] = useState<
    Record<string, RoutePreview>
  >({});
  const [tripsLoading, setTripsLoading] = useState(Boolean(session));
  const [routesLoading, setRoutesLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [routesError, setRoutesError] = useState(false);
  const [tripsError, setTripsError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [loadedSession, setLoadedSession] = useState<string | null>(null);
  // Whether this account loads taxis at a rank, and for which session that was checked.
  const [marshal, setMarshal] = useState<{ session: string; profile: MarshalProfile | null } | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      let active = true;
      fetchMarshalProfile(session)
        .then((response) => {
          if (active) setMarshal({ session, profile: response.marshal });
        })
        .catch(() => {
          // Older servers have no rank screens: simply show no shortcut.
          if (active) setMarshal({ session, profile: null });
        });
      return () => {
        active = false;
      };
    }, [session]),
  );
  useFocusEffect(
    useCallback(
      () => {
        let active = true;
        setRoutesLoading(true);
        setRoutesError(false);
        searchTrips({ from: "", to: "", passengers: 1 })
          .then((response) => {
            if (active) { setAvailable(response.trips); setRoutesError(false); }
          })
          .catch(() => {
            if (active) {
              setAvailable([]);
              setRoutesError(true);
            }
          })
          .finally(() => {
            if (active) setRoutesLoading(false);
          });
        return () => {
          active = false;
        };
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps -- Retry and refresh counters intentionally reload this request.
      [retry],
    ),
  );
  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      setNow(Date.now());
      let active = true;
      fetchPassengerTrips(session)
        .then((response) => {
          if (active) {
            setTrips(response.trips);
            setTripsError(false);
          }
        })
        .catch(() => {
          if (active) {
            setTrips([]);
            setTripsError(true);
          }
        })
        .finally(() => {
          if (active) {
            setTripsLoading(false);
            setLoadedSession(session);
          }
        });
      return () => {
        active = false;
      };
    }, [session]),
  );
  const displayName = passenger?.name || user?.name || "Traveller";
  // Where trips start by default: where the person is now, else the town on their profile.
  const defaultFrom = here.city ?? passenger?.city ?? "";
  const nextTrip = useMemo(
    () =>
      trips.filter((trip) => isUpcomingBooking(trip, now))
        .sort((a, b) => new Date(a.departureAt).getTime() - new Date(b.departureAt).getTime())[0] ?? null,
    [now, trips],
  );
  const suggestedRoutes = useMemo(() => {
    const seen = new Set<string>();
    const preferredCity = (here.city ?? passenger?.city ?? "").trim().toLowerCase();
    // Local first: within LOCAL_KM of the person when their position is known, else their town.
    const isLocal = (from: string) => {
      const km = distanceToTown(from, here.coords);
      return km !== null ? km <= LOCAL_KM : Boolean(preferredCity) && from.trim().toLowerCase() === preferredCity;
    };
    return [...available]
      .sort((a, b) => {
        const aLocal = isLocal(a.from) ? 0 : 1;
        const bLocal = isLocal(b.from) ? 0 : 1;
        if (aLocal !== bLocal) return Number(aLocal) - Number(bLocal);
        return (
          new Date(a.departureAt).getTime() - new Date(b.departureAt).getTime()
        );
      })
      .filter((trip) => {
        const key = `${trip.from.toLowerCase()}|${trip.to.toLowerCase()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 4);
  }, [available, here.city, here.coords, passenger?.city]);
  const routeSummaries = useMemo(() => summarizeRoutes(available), [available]);
  // Suggested routes: busy routes topped up with well-travelled ones, those leaving near the person first.
  const ideas = useMemo(() => {
    const ranked = routeIdeas(routeSummaries, [], 6);
    const km = (from: string) => distanceToTown(from, here.coords) ?? Infinity;
    return here.coords
      ? ranked.map((route, order) => ({ route, order })).sort((a, b) => Number(km(a.route.from) > LOCAL_KM) - Number(km(b.route.from) > LOCAL_KM) || a.order - b.order).map((item) => item.route)
      : ranked;
  }, [here.coords, routeSummaries]);
  // Routes whose shape and travel time the home screen shows: the next trip, the featured rides,
  // the suggested routes, then the other listed rides (picking a day in the week strip can bring those up).
  const previewRoutes = useMemo(() => {
    const nextRoute = nextTrip
      ? nextTrip.route.split(/\s*(?:→|->|—|–)\s*/).filter(Boolean)
      : [];
    const seen = new Set<string>();
    return [
      ...(nextRoute.length === 2 ? [{ from: nextRoute[0], to: nextRoute[1] }] : []),
      ...suggestedRoutes,
      ...ideas.slice(0, 5),
      ...available,
    ]
      .map((route) => ({ from: route.from, to: route.to }))
      .filter((route) => {
        const key = routeKey(route.from, route.to);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 12);
  }, [available, ideas, nextTrip, suggestedRoutes]);
  const requestedPreviews = useRef(new Set<string>());
  useEffect(() => {
    const missing = previewRoutes.filter(
      (route) => !requestedPreviews.current.has(routeKey(route.from, route.to)),
    );
    if (!missing.length) return;
    missing.forEach((route) => requestedPreviews.current.add(routeKey(route.from, route.to)));
    // Results are keyed by route, so they stay valid even if the list changes before they arrive.
    void Promise.all(
      missing.map(async (route) => {
        const response = await getRoutePreview(route.from, route.to).catch(
          () => ({
            route: null,
          }),
        );
        return [routeKey(route.from, route.to), response.route] as const;
      }),
    ).then((entries) => {
      setRoutePreviews((current) => ({
        ...current,
        ...Object.fromEntries(
          entries.filter((entry): entry is readonly [string, RoutePreview] =>
            Boolean(entry[1]),
          ),
        ),
      }));
    });
  }, [previewRoutes]);
  const imageSource =
    passenger?.profileImageUrl && session
      ? {
          uri: `${API_URL}${passenger.profileImageUrl}`,
          headers: { "x-vaya-session": session },
        }
      : null;
  function retryRoutes() {
    setRoutesLoading(true);
    setRoutesError(false);
    setRetry((value) => value + 1);
  }
  const styles = useHomeStyles();
  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <PassengerHome
        signedIn={Boolean(session)}
        marshal={session && marshal?.session === session ? marshal.profile : null}
        authLoading={loading}
        name={displayName}
        departureCity={defaultFrom}
        avatarSource={imageSource}
        nextTrip={nextTrip}
        tripState={tripsLoading || loadedSession !== session ? "loading" : tripsError ? "error" : nextTrip ? "ready" : "empty"}
        rides={suggestedRoutes}
        departures={available}
        rideState={routesLoading ? "loading" : routesError ? "error" : suggestedRoutes.length ? "ready" : "empty"}
        routePreviews={routePreviews}
        ideas={ideas}
        topRoute={routeSummaries.find((route) => route.fare) ?? null}
        onRetryRides={retryRoutes}
        onNavigate={(destination) => router.push(destination)}
        onOpenRide={(id) => router.push({ pathname: "/trip/[id]", params: { id, passengers: "1" } })}
        onOpenRoute={(from, to) => router.push({ pathname: "/search-results", params: { from, to, date: "", passengers: "1" } })}
        onOpenBooking={(booking) => booking.rank && describeBooking(booking).target === "ticket"
          ? router.push({ pathname: "/ticket/[id]", params: { id: booking.id } })
          : booking.paymentStatus === "Paid"
            ? router.push({ pathname: "/trip-progress/[id]", params: { id: booking.tripId } })
            : router.push({ pathname: "/payment/[id]", params: { id: booking.id } })}
      />
    </SafeAreaView>
  );
}



export default function HomeScreen() {
  const { mode } = useTravelMode();
  return mode === "driver" ? (
    <DriverDashboard />
  ) : (
    <PassengerHomeScreen />
  );
}
