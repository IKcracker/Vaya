import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { RetryButton } from "@/components/retry-button";
import { ScreenState } from "@/components/screen-state";
import { Badge, Button, Chip, ScreenHeader } from "@/components/ui/kit";
import { PressableScale, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import {
  fetchMarshalDashboard,
  openMarshalLoad,
  type MarshalDashboard,
  type MarshalLoad,
  type MarshalRoute,
} from "@/lib/auth";
import { haptic } from "@/lib/haptics";
import { loadStatus } from "@/lib/marshal";
import { formatRand } from "@/lib/money";
import { formatTime } from "@/lib/trip-format";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

const REFRESH_MS = 30_000;

/** South African calendar date (UTC+2, no daylight saving), `days` from today. */
function rankDate(days: number) {
  return new Date(Date.now() + 2 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);
}

/** A marshal's rank for the day: every route, the taxis on it and the money taken. */
export default function MarshalScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const { loading: authLoading, session } = usePassengerAuth();
  const [day, setDay] = useState(0);
  const [data, setData] = useState<MarshalDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const load = useCallback(
    async (quiet: boolean) => {
      if (!session) return;
      try {
        setData(await fetchMarshalDashboard(session, rankDate(day)));
        setError(null);
      } catch (reason) {
        if (!quiet) setError(reason instanceof Error ? reason.message : "Unable to load your rank");
      }
    },
    [day, session],
  );

  useFocusEffect(
    useCallback(() => {
      if (!session) {
        setLoading(false);
        return;
      }
      let active = true;
      setLoading(true);
      void load(false).finally(() => {
        if (active) setLoading(false);
      });
      const timer = setInterval(() => void load(true), REFRESH_MS);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [load, session]),
  );

  async function openTaxi(route: MarshalRoute) {
    if (!session || opening) return;
    setOpening(route.id);
    setError(null);
    try {
      const response = await openMarshalLoad(session, route.id);
      haptic.tap();
      router.push({ pathname: "/rank-load/[id]", params: { id: response.load.id } });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to open a taxi");
    } finally {
      setOpening(null);
    }
  }

  if (authLoading || (loading && !data && !error))
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
        </View>
      </SafeAreaView>
    );

  if (!session)
    return (
      <SafeAreaView style={styles.safe}>
        <ScreenState
          icon="taxi"
          eyebrow="RANK MARSHAL"
          title="Sign in to run your rank"
          description="Use the email address your association registered for you."
          action="Sign in"
          onPress={() => router.push({ pathname: "/auth", params: { next: "/rank-marshal" } })}
        />
      </SafeAreaView>
    );

  if (data && !data.marshal)
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <ScreenHeader title="Rank marshal" fallback="/profile" />
        </View>
        <ScreenState
          icon="taxi"
          eyebrow="RANK MARSHAL"
          title="This account doesn’t run a rank"
          description="Marshals are added by their taxi association. Ask yours to register the email address you sign in with."
        />
      </SafeAreaView>
    );

  const routes = data?.routes ?? [];
  const totals = routes.reduce(
    (sum, route) => ({
      taxis: sum.taxis + route.totals.taxisDeparted,
      passengers: sum.passengers + route.totals.passengers,
      cash: sum.cash + route.totals.cashCollectedCents,
      online: sum.online + route.totals.onlineFareCents,
    }),
    { taxis: 0, passengers: 0, cash: 0, online: 0 },
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <ScreenHeader title="Rank marshal" fallback="/profile" />
      </View>
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load(false).finally(() => setRefreshing(false));
            }}
            tintColor={C.primary}
            colors={[C.primary]}
            progressBackgroundColor={C.surface}
          />
        }
      >
        {data?.marshal ? (
          <Animated.View entering={enter(0)} style={styles.hero}>
            <Text style={styles.heroKicker}>{data.marshal.role}</Text>
            <Text style={styles.heroTitle} numberOfLines={2}>
              {data.marshal.association}
            </Text>
            <Text style={styles.heroMeta} numberOfLines={1}>
              {data.marshal.name}
            </Text>
            <View style={styles.stats}>
              <Stat value={String(totals.taxis)} label="Taxis left" />
              <Stat value={String(totals.passengers)} label="Passengers" />
              <Stat value={formatRand(totals.cash)} label="Cash taken" />
              <Stat value={formatRand(totals.online)} label="Paid online" />
            </View>
          </Animated.View>
        ) : null}

        <View style={styles.days}>
          {["Today", "Tomorrow"].map((label, index) => (
            <Chip
              key={label}
              label={label}
              selected={day === index}
              onPress={() => {
                if (day !== index) haptic.select();
                setDay(index);
              }}
            />
          ))}
        </View>

        {error ? (
          <View style={styles.alert}>
            <Text style={styles.alertText}>{error}</Text>
            <RetryButton onPress={() => void load(false)} />
          </View>
        ) : null}

        {data && routes.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No routes yet</Text>
            <Text style={styles.emptyText}>
              Your association has not set up a route for this rank. Routes are added in the Vaya admin.
            </Text>
          </View>
        ) : null}

        {routes.map((route, index) => (
          <Animated.View key={route.id} entering={enter(1 + Math.min(index, 4))} style={styles.route}>
            <View style={styles.routeHead}>
              <View style={styles.flex}>
                <Text style={styles.routeTitle} numberOfLines={1}>
                  {route.from + " → " + route.to}
                </Text>
                <Text style={styles.routeMeta} numberOfLines={1}>
                  {route.rank +
                    " · " +
                    route.fare +
                    " · " +
                    route.seatCapacity +
                    " seats" +
                    (route.supply
                      ? route.supply.closed
                        ? " · closed today"
                        : " · " + route.supply.used + " of " + route.supply.limit + " taxis"
                      : "") +
                    (route.open === false ? " · paused" : "")}
                </Text>
              </View>
            </View>

            {route.loads.length === 0 ? (
              <Text style={styles.noLoads}>
                {day === 0 ? "No taxis yet today." : "No bookings yet for tomorrow."}
              </Text>
            ) : (
              route.loads.map((taxi) => (
                <LoadRow
                  key={taxi.id}
                  load={taxi}
                  onPress={() =>
                    router.push({ pathname: "/rank-load/[id]", params: { id: taxi.id } })
                  }
                />
              ))
            )}

            {day === 0 && route.open !== false ? (
              <Button
                label="Load a taxi now"
                icon="plus"
                variant="outline"
                loading={opening === route.id}
                disabled={Boolean(opening)}
                onPress={() => void openTaxi(route)}
                style={styles.openButton}
              />
            ) : null}
          </Animated.View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function LoadRow({ load, onPress }: { load: MarshalLoad; onPress: () => void }) {
  const styles = useStyles();
  const C = useColors();
  const status = loadStatus(load);
  const filled = load.seatCapacity ? Math.min(1, load.seatsBooked / load.seatCapacity) : 0;
  const time = formatTime(load.departedAt ?? load.departureAt);
  return (
    <PressableScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={
        "Taxi " +
        load.loadNumber +
        ", " +
        time +
        ", " +
        status.label +
        ", " +
        load.seatsBooked +
        " of " +
        load.seatCapacity +
        " seats"
      }
      onPress={onPress}
      style={styles.load}
    >
      <View style={styles.loadTop}>
        <Text style={styles.loadTime}>{time}</Text>
        <View style={styles.flex}>
          <Text style={styles.loadName} numberOfLines={1}>
            {load.registration || "Taxi " + load.loadNumber}
          </Text>
          <Text style={styles.loadMeta} numberOfLines={1}>
            {load.departedAt
              ? "Left with " + load.seatsBooked
              : load.unpaidSeats > 0
                ? load.unpaidSeats + " unpaid · " + load.seatsOnBoard + " on board"
                : load.seatsOnBoard + " on board"}
          </Text>
        </View>
        <Badge label={status.label} tone={status.tone} />
        <AppIcon name="chevron" size={16} color={C.muted} />
      </View>
      <View style={styles.fillTrack}>
        <View style={[styles.fillBar, { width: `${Math.round(filled * 100)}%` }]} />
      </View>
      <Text style={styles.fillText}>
        {load.seatsBooked + " of " + load.seatCapacity + " seats taken"}
      </Text>
    </PressableScale>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1, minWidth: 0 },
  header: { ...Design.page, paddingBottom: 0 },
  page: { ...Design.page, paddingTop: 4 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  hero: { padding: 22, borderRadius: Design.radius.card, backgroundColor: C.ink },
  heroKicker: {
    color: C.lime,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  heroTitle: {
    color: C.onInk,
    fontSize: 22,
    lineHeight: 27,
    fontWeight: "800",
    letterSpacing: -0.5,
    marginTop: 6,
  },
  heroMeta: { color: C.onInkMuted, fontSize: 13, marginTop: 4 },
  stats: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: C.inkLine,
    rowGap: 14,
  },
  stat: { width: "50%" },
  statValue: { color: C.onInk, fontSize: 24, fontWeight: "800", letterSpacing: -0.6 },
  statLabel: { color: C.onInkMuted, fontSize: 12, marginTop: 2 },

  days: { flexDirection: "row", gap: 8, marginTop: 16 },
  alert: {
    marginTop: 12,
    padding: 16,
    borderRadius: Design.radius.control,
    backgroundColor: C.dangerSoft,
  },
  alertText: { color: C.danger, fontSize: 14, lineHeight: 20 },
  empty: {
    marginTop: 14,
    padding: 20,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  emptyTitle: { color: C.text, fontSize: 17, fontWeight: "800" },
  emptyText: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 6 },

  route: {
    marginTop: 14,
    padding: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  routeHead: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 4 },
  routeTitle: { color: C.text, fontSize: 18, fontWeight: "800", letterSpacing: -0.4 },
  routeMeta: { color: C.muted, fontSize: 13, marginTop: 2 },
  noLoads: { color: C.muted, fontSize: 14, marginTop: 12 },
  openButton: { marginTop: 14 },

  load: {
    marginTop: 10,
    padding: 14,
    borderRadius: Design.radius.control,
    backgroundColor: C.field,
  },
  loadTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  loadTime: {
    color: C.text,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.5,
    fontVariant: ["tabular-nums"],
  },
  loadName: { color: C.text, fontSize: 14, fontWeight: "700" },
  loadMeta: { color: C.muted, fontSize: 12, marginTop: 1 },
  fillTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: C.border,
    overflow: "hidden",
    marginTop: 12,
  },
  fillBar: { height: 6, borderRadius: 3, backgroundColor: C.primary },
  fillText: { color: C.muted, fontSize: 12, fontWeight: "600", marginTop: 6 },
}));
