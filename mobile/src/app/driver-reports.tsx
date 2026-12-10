import { useCallback, useEffect, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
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
import { AppIcon, type AppIconName } from "@/components/app-icon";
import { EarningsBars } from "@/components/earnings-bars";
import { Button, ScreenHeader } from "@/components/ui/kit";
import { PressableScale, Skeleton, enter } from "@/components/ui/motion";
import { Odometer } from "@/components/ui/odometer";
import { TickRing } from "@/components/ui/tick-ring";
import { Design, VOLT } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { fetchDriverEarnings, fetchMobileDriver, type DriverEarnings, type MobileDriver, type MobileDriverTrip } from "@/lib/auth";
import { REPORT_PERIODS, buildDriverReport, monthChange, type ReportPeriod } from "@/lib/driver-reports";
import { haptic } from "@/lib/haptics";
import { formatRand } from "@/lib/routes";
import { useNow } from "@/lib/trip-format";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

const SEGMENT_PAD = 4;
const SEGMENT_GAP = 4;
const SNAP = { damping: 22, stiffness: 260, mass: 0.9, reduceMotion: ReduceMotion.System };

type ReportData = { driver: MobileDriver | null; trips: MobileDriverTrip[]; earnings: DriverEarnings | null };

/** Driver reports: earnings, rides, passengers, seat fill, rating and busiest routes for a period. */
export default function DriverReportsScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const { loading: authLoading, session } = usePassengerAuth();
  const now = useNow(60_000);
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(session));
  const [retry, setRetry] = useState(0);
  const [period, setPeriod] = useState<ReportPeriod>("month");

  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      let active = true;
      setLoading(true);
      setError(null);
      // Earnings are optional here: ride reports still work if they fail.
      Promise.all([fetchMobileDriver(session), fetchDriverEarnings(session).catch(() => null)])
        .then(([driverResponse, earningsResponse]) => {
          if (!active) return;
          setData({ driver: driverResponse.driver, trips: driverResponse.trips, earnings: earningsResponse?.earnings ?? null });
        })
        .catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason.message : "Unable to load your reports");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- The retry counter intentionally reloads this request.
    }, [session, retry]),
  );

  const header = (
    <>
      <ScreenHeader fallback="/" />
      <Animated.View entering={enter(0)}>
        <Text style={styles.eyebrow}>DRIVER · REPORTS</Text>
        <Text style={styles.title} accessibilityRole="header">Reports</Text>
        <Text style={styles.subtitle}>What you’ve earned and how your rides went.</Text>
      </Animated.View>
    </>
  );

  if (!authLoading && !session)
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.page}>
          {header}
          <StateCard icon="lock" title="Sign in to see your reports" copy="Your earnings and ride history are private to your account." action="Sign in" onPress={() => router.push({ pathname: "/auth", params: { next: "/driver-reports" } })} />
        </ScrollView>
      </SafeAreaView>
    );

  if ((authLoading || loading) && !data)
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.page} accessibilityLabel="Loading your reports">
          {header}
          <Skeleton style={styles.skeletonSegments} />
          <Skeleton style={styles.skeletonHero} />
          <Skeleton style={styles.skeletonCard} />
          <Skeleton style={styles.skeletonCard} />
        </View>
      </SafeAreaView>
    );

  if (error && !data)
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.page}>
          {header}
          <StateCard icon="offline" tone="danger" title="Reports unavailable" copy={error} action="Try again" onPress={() => setRetry((count) => count + 1)} />
        </ScrollView>
      </SafeAreaView>
    );

  if (!data?.driver)
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.page}>
          {header}
          <StateCard icon="car" title="No driver profile yet" copy="Set up driver mode and publish rides to start building your reports." action="Become a driver" onPress={() => router.push("/driver-application")} />
        </ScrollView>
      </SafeAreaView>
    );

  const { driver, trips, earnings } = data;
  const report = buildDriverReport(trips, earnings, period, now);
  const periodInfo = REPORT_PERIODS.find((item) => item.key === period) ?? REPORT_PERIODS[0];
  const change = period === "month" ? monthChange(earnings) : null;
  const earned = report.earnedCents === null ? null : formatRand(report.earnedCents / 100);
  const maxRides = Math.max(1, ...report.topRoutes.map((route) => route.rides));

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        {header}

        <Animated.View entering={enter(1)}>
          <PeriodSwitch value={period} onChange={setPeriod} />
        </Animated.View>

        <Animated.View entering={enter(2)} style={styles.hero}>
          <Text style={styles.heroKicker}>{`EARNED · ${periodInfo.label}`.toUpperCase()}</Text>
          <View style={styles.heroAmountRow}>
            {earned ? (
              <Odometer key={period} value={earned} height={50} style={styles.heroAmount} delay={150} />
            ) : (
              <Text style={styles.heroAmount}>—</Text>
            )}
          </View>
          <View style={styles.heroRow}>
            {change ? (
              <View style={styles.heroPill}>
                <Text style={styles.heroPillText}>
                  {change.percent < 0 ? "▼ " : "▲ "}
                  {Math.abs(change.percent)}% vs {change.against}
                </Text>
              </View>
            ) : (
              <Text style={styles.heroNote}>{earned ? `Paid bookings ${periodInfo.short}` : "Earnings unavailable right now"}</Text>
            )}
            <View style={styles.flex} />
            <PressableScale scaleTo={0.96} accessibilityRole="button" accessibilityLabel="See payouts" onPress={() => router.push("/earnings")} style={styles.heroButton}>
              <Text style={styles.heroButtonText}>Payouts</Text>
              <View style={styles.heroButtonArrow}>
                <AppIcon name="arrow" size={13} color={C.onLime} />
              </View>
            </PressableScale>
          </View>
        </Animated.View>

        {earnings?.chart.length ? (
          <Animated.View entering={enter(3)} style={styles.card}>
            <View style={styles.cardHead}>
              <Text style={styles.cardTitle}>Monthly earnings</Text>
              <Text style={styles.cardNote}>Last {earnings.chart.length} months</Text>
            </View>
            <View style={styles.chart}>
              <EarningsBars
                chart={earnings.chart}
                height={110}
                values={period === "month" ? "latest" : "highlighted"}
                highlight={(index, count) => (period === "month" ? index === count - 1 : true)}
              />
            </View>
          </Animated.View>
        ) : null}

        <Animated.View entering={enter(4)}>
          <Text style={styles.label}>RIDES {periodInfo.short.toUpperCase()}</Text>
          <View style={styles.grid}>
            <Tile icon="check" value={String(report.completed)} label="Completed rides" />
            <Tile icon="people" value={String(report.passengers)} label="Passengers carried" />
            <Tile icon="ticket" value={report.averageFareCents === null ? "—" : formatRand(report.averageFareCents / 100)} label="Average fare a seat" />
            <Tile icon="close" value={String(report.cancelled)} label="Cancelled rides" muted />
          </View>
        </Animated.View>

        <Animated.View entering={enter(5)} style={[styles.card, styles.fillCard]}>
          <FillRing rate={report.fillRate} />
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>Seats filled</Text>
            <Text style={styles.fillCopy}>
              {report.fillRate === null
                ? `Complete a ride ${period === "all" ? "" : periodInfo.short + " "}to see how full your car runs.`
                : `${report.passengers} of ${report.seatsOffered} seats were booked on your completed rides.`}
            </Text>
            {report.fillRate !== null && report.fillRate < 0.75 ? <Text style={styles.fillTip}>Fuller cars earn more per trip. Try a popular departure time.</Text> : null}
          </View>
        </Animated.View>

        <Animated.View entering={enter(6)} style={[styles.card, styles.ratingCard]}>
          <View style={styles.ratingScore}>
            <Text style={styles.ratingValue}>{driver.stats?.ratingAverage ? driver.stats.ratingAverage.toFixed(1) : "—"}</Text>
            <Stars rating={driver.stats?.ratingAverage ?? 0} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>Passenger rating</Text>
            <Text style={styles.ratingCopy}>
              {driver.stats?.ratingCount
                ? `From ${driver.stats.ratingCount} ${driver.stats.ratingCount === 1 ? "review" : "reviews"}, all time.`
                : "No reviews yet. Passengers can rate you after a completed ride."}
            </Text>
          </View>
        </Animated.View>

        <Animated.View entering={enter(7)}>
          <Text style={styles.label}>BUSIEST ROUTES</Text>
          {report.topRoutes.length ? (
            <View style={styles.list}>
              {report.topRoutes.map((route, index) => (
                <View key={route.key} style={[styles.route, index > 0 && styles.routeDivider]} accessible accessibilityLabel={`${route.from} to ${route.to}: ${route.rides} ${route.rides === 1 ? "ride" : "rides"}, ${route.passengers} passengers, ${formatRand(route.bookedCents / 100)} booked`}>
                  <View style={[styles.rank, index === 0 && styles.rankFirst]}>
                    <Text style={[styles.rankText, index === 0 && styles.rankTextFirst]}>{index + 1}</Text>
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.routeName} numberOfLines={1}>{route.from} → {route.to}</Text>
                    <Text style={styles.routeMeta}>
                      {route.rides} {route.rides === 1 ? "ride" : "rides"} · {route.passengers} {route.passengers === 1 ? "passenger" : "passengers"}
                    </Text>
                    <View style={styles.routeTrack}>
                      <View style={[styles.routeFill, { width: `${(route.rides / maxRides) * 100}%` }]} />
                    </View>
                  </View>
                  <Text style={styles.routeValue}>{formatRand(route.bookedCents / 100)}</Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={[styles.card, styles.emptyRoutes]}>
              <AppIcon name="road" size={20} color={C.placeholder} />
              <Text style={styles.emptyText}>No completed rides {periodInfo.short}.</Text>
            </View>
          )}
        </Animated.View>

        <Text style={styles.footnote}>
          Earnings are paid bookings settled through PayFast. Ride numbers count trips by their departure date; route totals show the fares booked.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

/** This month / 6 months / All time, with the lime pill sliding under the chosen one. */
function PeriodSwitch({ value, onChange }: { value: ReportPeriod; onChange: (value: ReportPeriod) => void }) {
  const styles = useStyles();
  const index = REPORT_PERIODS.findIndex((item) => item.key === value);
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
      onLayout={(event) => cell.set((event.nativeEvent.layout.width - SEGMENT_PAD * 2 - SEGMENT_GAP * (REPORT_PERIODS.length - 1)) / REPORT_PERIODS.length)}
    >
      <Animated.View pointerEvents="none" style={[styles.segmentIndicator, indicator]} />
      {REPORT_PERIODS.map((item, slot) => {
        const selected = item.key === value;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) haptic.select();
              onChange(item.key);
            }}
            style={({ pressed }) => [styles.segment, pressed && !selected && styles.pressed]}
          >
            <SegmentLabel label={item.label} slot={slot} position={position} />
          </Pressable>
        );
      })}
    </View>
  );
}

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

function Tile({ icon, value, label, muted = false }: { icon: AppIconName; value: string; label: string; muted?: boolean }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${label}: ${value}`}>
      <View style={[styles.tileIcon, muted && styles.tileIconMuted]}>
        <AppIcon name={icon} size={18} color={muted ? C.muted : C.primary} />
      </View>
      <Text style={styles.tileValue} numberOfLines={1}>{value}</Text>
      <Text style={styles.tileLabel} numberOfLines={2}>{label}</Text>
    </View>
  );
}

function FillRing({ rate }: { rate: number | null }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <TickRing size={112} value={rate ?? 0} ticks={40} tick={{ width: 3, height: 10 }} color={C.mark} track={C.field} delay={300}>
      <Text style={styles.fillValue}>{rate === null ? "—" : `${Math.round(rate * 100)}%`}</Text>
      <Text style={styles.fillUnit}>FULL</Text>
    </TickRing>
  );
}

function Stars({ rating }: { rating: number }) {
  const styles = useStyles();
  const C = useColors();
  const filled = Math.round(rating);
  return (
    <View style={styles.stars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[0, 1, 2, 3, 4].map((index) => (
        <AppIcon key={index} name="star" size={13} color={index < filled ? C.mark : C.border} />
      ))}
    </View>
  );
}

function StateCard({ icon, title, copy, action, onPress, tone = "lime" }: { icon: AppIconName; title: string; copy: string; action: string; onPress: () => void; tone?: "lime" | "danger" }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <Animated.View entering={enter(1)} style={styles.stateCard}>
      <View style={[styles.stateIcon, tone === "danger" && styles.stateIconDanger]}>
        <AppIcon name={icon} size={24} color={tone === "danger" ? C.danger : C.primary} />
      </View>
      <Text style={styles.stateTitle}>{title}</Text>
      <Text style={styles.stateCopy}>{copy}</Text>
      <Button label={action} variant={tone === "danger" ? "outline" : "lime"} arrow={tone !== "danger"} onPress={onPress} style={styles.stateButton} />
    </Animated.View>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  page: { ...Design.page, paddingBottom: 60 },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },

  eyebrow: { color: C.primary, fontSize: 12, fontWeight: "800", letterSpacing: 1.2, marginTop: 18 },
  title: { color: C.text, fontSize: 32, lineHeight: 38, fontWeight: "800", letterSpacing: -1, marginTop: 6 },
  subtitle: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },

  skeletonSegments: { height: 52, borderRadius: 26, marginTop: 22 },
  skeletonHero: { height: 170, borderRadius: 28, marginTop: 16 },
  skeletonCard: { height: 150, borderRadius: Design.radius.card, marginTop: 14 },

  // Period switch.
  segments: { flexDirection: "row", gap: SEGMENT_GAP, marginTop: 22, padding: SEGMENT_PAD, borderRadius: Design.radius.pill, backgroundColor: C.field, borderWidth: t.dark ? 1 : 0, borderColor: C.border },
  segmentIndicator: { position: "absolute", top: SEGMENT_PAD, bottom: SEGMENT_PAD, left: SEGMENT_PAD, borderRadius: Design.radius.pill, backgroundColor: C.lime, boxShadow: t.shadow.button },
  segment: { flex: 1, minHeight: 44, paddingHorizontal: 8, borderRadius: Design.radius.pill, alignItems: "center", justifyContent: "center" },
  segmentText: { color: C.muted, fontSize: 14, fontWeight: "700" },

  // Earned: the lime card.
  hero: { marginTop: 16, padding: 20, borderRadius: 28, overflow: "hidden", backgroundColor: C.lime, backgroundImage: VOLT, boxShadow: "0px 18px 40px rgba(212, 255, 58, " + (t.dark ? 0.24 : 0.32) + ")" },
  heroKicker: { color: C.onLime, fontSize: 11.5, fontWeight: "800", letterSpacing: 0.9 },
  heroAmountRow: { marginTop: 6 },
  heroAmount: { color: C.onLime, fontSize: 42, lineHeight: 50, fontWeight: "800", letterSpacing: -1.6, fontVariant: ["tabular-nums"] },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 },
  heroPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: "rgba(11, 11, 12, 0.12)" },
  heroPillText: { color: C.onLime, fontSize: 12.5, fontWeight: "800" },
  heroNote: { flexShrink: 1, color: C.onLime, fontSize: 13, fontWeight: "600", opacity: 0.8 },
  heroButton: { height: 40, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 14, paddingRight: 5, borderRadius: 20, backgroundColor: C.onLime },
  heroButtonText: { color: C.onInk, fontSize: 13.5, fontWeight: "700" },
  heroButtonArrow: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: C.lime },

  card: { marginTop: 14, padding: 18, borderRadius: Design.radius.card, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, boxShadow: t.shadow.card },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  cardTitle: { color: C.text, fontSize: 16, fontWeight: "800", letterSpacing: -0.3 },
  cardNote: { color: C.muted, fontSize: 12, fontWeight: "600" },
  chart: { marginTop: 14 },

  label: { color: C.muted, fontSize: 12, fontWeight: "800", letterSpacing: 1, marginTop: 28, marginBottom: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { flexGrow: 1, flexBasis: "46%", padding: 16, gap: 4, borderRadius: 22, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  tileIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: C.limeSoft, marginBottom: 8 },
  tileIconMuted: { backgroundColor: C.field },
  tileValue: { color: C.text, fontSize: 24, fontWeight: "800", letterSpacing: -0.6, fontVariant: ["tabular-nums"] },
  tileLabel: { color: C.muted, fontSize: 12.5, fontWeight: "600" },

  fillCard: { flexDirection: "row", alignItems: "center", gap: 16 },
  fillValue: { color: C.text, fontSize: 24, fontWeight: "800", letterSpacing: -0.6 },
  fillUnit: { color: C.muted, fontSize: 10, fontWeight: "800", letterSpacing: 0.8 },
  fillCopy: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  fillTip: { color: C.primary, fontSize: 12.5, lineHeight: 18, fontWeight: "600", marginTop: 8 },

  ratingCard: { flexDirection: "row", alignItems: "center", gap: 16 },
  ratingScore: { width: 112, alignItems: "center", gap: 4 },
  ratingValue: { color: C.text, fontSize: 38, lineHeight: 44, fontWeight: "800", letterSpacing: -1.2 },
  stars: { flexDirection: "row", gap: 2 },
  ratingCopy: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },

  list: { borderRadius: Design.radius.card, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, boxShadow: t.shadow.card, overflow: "hidden" },
  route: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  routeDivider: { borderTopWidth: 1, borderTopColor: C.divider },
  rank: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: C.field },
  rankFirst: { backgroundColor: C.lime },
  rankText: { color: C.muted, fontSize: 13, fontWeight: "800" },
  rankTextFirst: { color: C.onLime },
  routeName: { color: C.text, fontSize: 15, fontWeight: "700" },
  routeMeta: { color: C.muted, fontSize: 12.5, marginTop: 2 },
  routeTrack: { height: 5, marginTop: 8, borderRadius: 3, overflow: "hidden", backgroundColor: C.field },
  routeFill: { height: 5, borderRadius: 3, backgroundColor: C.mark },
  routeValue: { color: C.text, fontSize: 15, fontWeight: "800", fontVariant: ["tabular-nums"] },
  emptyRoutes: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 0 },
  emptyText: { flex: 1, color: C.muted, fontSize: 13.5 },

  footnote: { color: C.placeholder, fontSize: 12, lineHeight: 18, marginTop: 22, textAlign: "center", paddingHorizontal: 8 },

  stateCard: { alignItems: "center", marginTop: 24, padding: 24, borderRadius: Design.radius.card, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, boxShadow: t.shadow.card },
  stateIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: C.limeSoft },
  stateIconDanger: { backgroundColor: C.dangerSoft },
  stateTitle: { color: C.text, fontSize: 17, fontWeight: "800", marginTop: 14, textAlign: "center" },
  stateCopy: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 6, textAlign: "center" },
  stateButton: { alignSelf: "stretch", marginTop: 18 },
}));
