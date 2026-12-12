import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { RetryButton } from "@/components/retry-button";
import { Badge, ScreenHeader } from "@/components/ui/kit";
import { PressableScale, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { getRanks, type TaxiRank, type TaxiRankRoute } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { distanceKm, distanceToTown, locateCity, useCurrentCity } from "@/lib/location";
import { startNavigation } from "@/lib/navigation";

/** Within this distance a rank counts as "near you". */
const NEAR_KM = 25;

type Coords = { latitude: number; longitude: number } | null;

function distanceToRank(rank: TaxiRank, from: Coords) {
  if (!from) return null;
  return rank.coordinate ? distanceKm(from, rank.coordinate) : distanceToTown(rank.city, from);
}

function distanceText(km: number) {
  return km < 1 ? "Less than 1 km away" : Math.round(km) + " km away";
}

/** A route that reaches the wanted town: as its last town, or as a town it passes on the way. */
type RouteMatch = {
  route: TaxiRankRoute;
  /** The town the passenger gets off at, and the fare to it. */
  town: string;
  fare: string;
  /** True when the town is on the way, not the route's last town. */
  onTheWay: boolean;
};

function matchRoute(route: TaxiRankRoute, wanted: string): RouteMatch | null {
  if (!wanted) return { route, town: route.to, fare: route.fare, onTheWay: false };
  if (route.to.toLowerCase().includes(wanted))
    return { route, town: route.to, fare: route.fare, onTheWay: false };
  const stop = route.stops.find((item) => item.name.toLowerCase().includes(wanted));
  return stop ? { route, town: stop.name, fare: stop.fare, onTheWay: true } : null;
}

/**
 * Every taxi rank, nearest first, with where its taxis go and the towns they pass. Typing a town
 * keeps the ranks whose taxis end there or pass it, so people along a route can find their taxi.
 */
export default function RanksScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const here = useCurrentCity();
  const [ranks, setRanks] = useState<TaxiRank[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    try {
      setRanks((await getRanks()).ranks);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load the taxi ranks");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void load().finally(() => {
        if (active) setLoading(false);
      });
      return () => {
        active = false;
      };
    }, [load]),
  );

  // Uses the position when the person already allowed it; never prompts on its own.
  useEffect(() => {
    void locateCity();
  }, []);

  const wanted = query.trim().toLowerCase();
  const listed = useMemo(() => {
    const rows = (ranks ?? [])
      .map((rank) => {
        // Typing the rank's own name or town lists everything it runs.
        const own = [rank.name, rank.city, rank.association].some((text) =>
          text.toLowerCase().includes(wanted),
        );
        const routes = rank.routes
          .map((route) => matchRoute(route, wanted) ?? (own ? matchRoute(route, "") : null))
          .filter((match): match is RouteMatch => match !== null);
        return { rank, routes, km: distanceToRank(rank, here.coords) };
      })
      .filter((row) => row.routes.length > 0);
    // Nearest first; ranks we cannot place go last, by town.
    return rows.sort((a, b) =>
      a.km !== null && b.km !== null
        ? a.km - b.km
        : a.km !== null
          ? -1
          : b.km !== null
            ? 1
            : a.rank.city.localeCompare(b.rank.city) || a.rank.name.localeCompare(b.rank.name),
    );
  }, [ranks, wanted, here.coords]);

  function openRoute(rank: TaxiRank, match: RouteMatch) {
    haptic.tap();
    router.push({
      pathname: "/search-results",
      params: { from: match.route.from, to: match.town, passengers: "1", rank: rank.id },
    });
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <ScreenHeader title="Taxi ranks" fallback="/" />
      </View>
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load().finally(() => setRefreshing(false));
            }}
            tintColor={C.primary}
            colors={[C.primary]}
            progressBackgroundColor={C.surface}
          />
        }
      >
        <Animated.View entering={enter(0)}>
          <Text style={styles.lead}>
            Choose a rank near you and see where its taxis go, and the towns they pass on the way.
          </Text>
          <View style={styles.search}>
            <AppIcon name="search" size={18} color={C.muted} />
            <TextInput
              accessibilityLabel="Where are you going? Type a town"
              value={query}
              onChangeText={setQuery}
              placeholder="Where are you going?"
              placeholderTextColor={C.placeholder}
              selectionColor={C.primary}
              cursorColor={C.primary}
              autoCapitalize="words"
              autoCorrect={false}
              returnKeyType="search"
              style={styles.input}
            />
            {query ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear the town"
                hitSlop={10}
                onPress={() => setQuery("")}
              >
                <AppIcon name="close" size={18} color={C.muted} />
              </Pressable>
            ) : null}
          </View>
          {here.status !== "ready" && here.canAsk ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void locateCity({ ask: true })}
              style={({ pressed }) => [styles.locate, pressed && styles.pressed]}
            >
              <AppIcon name="locate" size={14} color={C.primary} />
              <Text style={styles.locateText}>
                {here.status === "locating" ? "Finding where you are…" : "Use my location to show the nearest rank first"}
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>

        {loading && !ranks ? (
          <View style={styles.center}>
            <ActivityIndicator color={C.primary} />
          </View>
        ) : error && !ranks ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Couldn’t load the taxi ranks</Text>
            <Text style={styles.emptyText}>{error}</Text>
            <RetryButton
              center
              onPress={() => {
                setLoading(true);
                void load().finally(() => setLoading(false));
              }}
            />
          </View>
        ) : listed.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <AppIcon name="taxi" size={24} color={C.primaryDark} />
            </View>
            <Text style={styles.emptyTitle}>
              {wanted ? "No taxi goes to “" + query.trim() + "” yet" : "No taxi ranks yet"}
            </Text>
            <Text style={styles.emptyText}>
              {wanted
                ? "Check the spelling, or try the nearest big town the taxi would pass."
                : "Ranks appear here as taxi associations join Vaya."}
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.count} accessibilityRole="header">
              {listed.length +
                (listed.length === 1 ? " rank" : " ranks") +
                (wanted ? " with taxis to or through “" + query.trim() + "”" : here.coords ? ", nearest first" : "")}
            </Text>
            {listed.map(({ rank, routes, km }, index) => {
              // The nearest rank, or a short filtered list, starts open.
              const open = opened[rank.id] ?? (index === 0 || (Boolean(wanted) && listed.length <= 3));
              const near = km !== null && km <= NEAR_KM;
              return (
                <Animated.View
                  key={rank.id}
                  entering={enter(1 + Math.min(index, 5))}
                  style={styles.card}
                >
                  <PressableScale
                    scaleTo={0.98}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open }}
                    accessibilityLabel={
                      rank.name +
                      ", " +
                      rank.city +
                      (km !== null ? ", " + distanceText(km) : "") +
                      ", " +
                      routes.length +
                      (routes.length === 1 ? " route" : " routes") +
                      ". " +
                      (open ? "Hide the routes" : "Show the routes")
                    }
                    onPress={() => {
                      haptic.select();
                      setOpened((value) => ({ ...value, [rank.id]: !open }));
                    }}
                    style={styles.rankTop}
                  >
                    <View style={styles.rankIcon}>
                      <AppIcon name="taxi" size={22} color={C.primaryDark} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.rankName} numberOfLines={2}>
                        {rank.name}
                      </Text>
                      <Text style={styles.rankMeta} numberOfLines={1}>
                        {rank.city + " · " + rank.association}
                      </Text>
                      <View style={styles.badges}>
                        {km !== null ? (
                          <Badge tone={near ? "lime" : "neutral"} label={near ? "Near you · " + distanceText(km) : distanceText(km)} />
                        ) : null}
                        <Badge
                          tone="neutral"
                          label={routes.length + (routes.length === 1 ? " route" : " routes")}
                        />
                      </View>
                    </View>
                    <View style={[styles.arrow, open && styles.arrowOpen]}>
                      <View style={{ transform: [{ rotate: open ? "-90deg" : "90deg" }] }}>
                        <AppIcon name="chevron" size={20} color={open ? C.onLime : C.text} />
                      </View>
                    </View>
                  </PressableScale>

                  {open ? (
                    <View style={styles.routes}>
                      {routes.map((match) => {
                        const route = match.route;
                        const via = route.stops.map((stop) => stop.name).join(" · ");
                        return (
                          <Pressable
                            key={route.id + match.town}
                            accessibilityRole="button"
                            disabled={!route.bookable}
                            accessibilityState={{ disabled: !route.bookable }}
                            accessibilityLabel={
                              "Taxi to " +
                              match.town +
                              (match.onTheWay ? ", on the way to " + route.to : via ? ", via " + via : "") +
                              ", " +
                              match.fare +
                              " per seat, " +
                              route.firstDeparture +
                              " to " +
                              route.lastDeparture +
                              (route.bookable ? ". See the taxis" : ". Booking is not open yet")
                            }
                            onPress={() => openRoute(rank, match)}
                            style={({ pressed }) => [styles.route, pressed && styles.pressed]}
                          >
                            <View style={styles.flex}>
                              <Text style={styles.routeTo} numberOfLines={1}>
                                {"To " + match.town}
                              </Text>
                              <Text style={styles.routeVia} numberOfLines={2}>
                                {match.onTheWay
                                  ? "On the way to " + route.to + ": tell the driver where you get off"
                                  : via
                                    ? "Passes " + via
                                    : "Direct"}
                              </Text>
                              <Text style={styles.routeHours} numberOfLines={1}>
                                {route.firstDeparture + " to " + route.lastDeparture + " · leaves when full"}
                              </Text>
                            </View>
                            <View style={styles.routeEnd}>
                              <Text style={styles.routeFare}>{match.fare}</Text>
                              {route.bookable ? (
                                <View style={styles.go}>
                                  <AppIcon name="arrow" size={16} color={C.onLime} />
                                </View>
                              ) : (
                                <Text style={styles.closed}>Not open yet</Text>
                              )}
                            </View>
                          </Pressable>
                        );
                      })}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={"Directions to " + rank.name}
                        onPress={() =>
                          startNavigation({
                            place: [rank.name, rank.address, rank.city].filter(Boolean).join(", "),
                            coordinate: rank.coordinate,
                          })
                        }
                        style={({ pressed }) => [styles.directions, pressed && styles.pressed]}
                      >
                        <AppIcon name="pin" size={16} color={C.primary} />
                        <Text style={styles.directionsText} numberOfLines={1}>
                          {rank.address ? "Directions · " + rank.address : "Directions to the rank"}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </Animated.View>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1, minWidth: 0 },
  header: { ...Design.page, paddingBottom: 0 },
  page: { ...Design.page, paddingTop: 4 },
  center: { paddingVertical: 60, alignItems: "center" },
  pressed: { opacity: 0.7 },

  lead: { color: C.muted, fontSize: 14, lineHeight: 21 },
  search: {
    marginTop: 14,
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: C.field,
  },
  input: {
    flex: 1,
    color: C.text,
    fontSize: 16,
    fontWeight: "600",
    paddingVertical: 12,
    ...Platform.select({ web: { outlineStyle: "none" } as object }),
  },
  locate: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
  },
  locateText: { flex: 1, color: C.primary, fontSize: 13, fontWeight: "700" },
  count: { color: C.muted, fontSize: 13, fontWeight: "700", marginTop: 18, marginBottom: 2 },

  empty: { alignItems: "center", paddingVertical: 48, paddingHorizontal: 12 },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: { color: C.text, fontSize: 17, fontWeight: "800", letterSpacing: -0.3, textAlign: "center" },
  emptyText: { color: C.muted, fontSize: 13, lineHeight: 20, textAlign: "center", marginTop: 6, maxWidth: 320 },

  card: {
    marginTop: 12,
    padding: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  rankTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  rankIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  rankName: { color: C.text, fontSize: 16, fontWeight: "800", letterSpacing: -0.3 },
  rankMeta: { color: C.muted, fontSize: 13, marginTop: 2 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  arrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  arrowOpen: { backgroundColor: C.lime },

  routes: { marginTop: 14, borderTopWidth: 1, borderTopColor: C.divider },
  route: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.divider,
  },
  routeTo: { color: C.text, fontSize: 15, fontWeight: "800", letterSpacing: -0.2 },
  routeVia: { color: C.text, fontSize: 13, lineHeight: 18, marginTop: 2 },
  routeHours: { color: C.muted, fontSize: 12, marginTop: 3 },
  routeEnd: { alignItems: "flex-end", gap: 6 },
  routeFare: { color: C.text, fontSize: 15, fontWeight: "800", fontVariant: ["tabular-nums"] },
  go: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: C.lime,
    alignItems: "center",
    justifyContent: "center",
  },
  closed: { color: C.muted, fontSize: 12, fontWeight: "700" },
  directions: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 10 },
  directionsText: { flex: 1, color: C.primary, fontSize: 13, fontWeight: "700" },
}));
