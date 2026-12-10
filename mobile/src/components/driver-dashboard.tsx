import { useCallback, type ReactNode } from "react";
import { Image, type ImageProps } from "expo-image";
import { useFocusEffect } from "expo-router";
import { setStatusBarStyle } from "expo-status-bar";
import { ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { Design, VOLT } from "@/constants/design";
import { themedStyles, useColors, useDesign } from "@/hooks/use-design";
import type { DriverEarnings, MobileDriver, MobileDriverTrip } from "@/lib/auth";
import { buildDriverReport, monthChange } from "@/lib/driver-reports";
import { formatRand } from "@/lib/routes";
import { formatDay, formatTime, initials, relativeDay, useNow } from "@/lib/trip-format";
import { AppIcon, type AppIconName } from "./app-icon";
import { EarningsBars } from "./earnings-bars";
import { PressableScale, Skeleton, enter } from "./ui/motion";
import { Odometer } from "./ui/odometer";
import { TickRing } from "./ui/tick-ring";

type Destination = "/notifications" | "/driver-profile" | "/driver-publish" | "/driver-rides" | "/driver-vehicle" | "/earnings" | "/driver-reports";

/** Unlit ticks on the lime hero card. */
const HERO_TRACK = "rgba(11, 11, 12, 0.2)";
/** The countdown ring fills over the last three days before departure. */
const COUNTDOWN_MINUTES = 3 * 24 * 60;

export function DriverDashboard({ driver, trips, earnings, modeSwitch, avatarSource, onNavigate, onManageRide }: {
  driver: MobileDriver;
  trips: MobileDriverTrip[];
  /** Paid earnings by month: undefined while loading, null when they could not be loaded. */
  earnings?: DriverEarnings | null;
  modeSwitch: ReactNode;
  /** The account photo, when there is one; initials otherwise. */
  avatarSource?: ImageProps["source"] | null;
  onNavigate: (destination: Destination) => void;
  onManageRide: (id: string) => void;
}) {
  const styles = useStyles();
  const C = useColors();
  const { dark } = useDesign();
  const now = useNow(60_000);
  const activeRides = trips
    .filter((trip) => trip.status !== "Completed" && trip.status !== "Cancelled")
    .sort((a, b) => new Date(a.departureAt).getTime() - new Date(b.departureAt).getTime());
  const nextRide = activeRides[0];
  const reservedSeats = activeRides.reduce((sum, trip) => sum + trip.seatsBooked, 0);
  const expectedCents = activeRides.reduce((sum, trip) => sum + trip.seatsBooked * trip.fareCents, 0);
  const approvedVehicles = driver.vehicles?.filter((vehicle) => vehicle.status === "Approved").length ?? 0;
  const firstName = driver.name.trim().split(/\s+/)[0] || "Driver";
  const monogram = driver.initials || initials(driver.name) || "V";

  // Keep the status bar readable on the page while the dashboard is shown.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(dark ? "light" : "dark", true);
      return () => setStatusBarStyle("auto", true);
    }, [dark]),
  );

  return (
    <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
      <View style={styles.head}>
        <PressableScale scaleTo={0.97} accessibilityRole="button" accessibilityLabel="Open driver profile" onPress={() => onNavigate("/driver-profile")} style={styles.who}>
          <View style={styles.ring}>
            <View style={styles.avatar}>
              {avatarSource ? <Image source={avatarSource} style={styles.avatarImage} contentFit="cover" /> : <Text style={styles.avatarText}>{monogram}</Text>}
            </View>
          </View>
          <View style={styles.flex}>
            <Text style={styles.hello} numberOfLines={1}>Hi, {firstName} 👋</Text>
            <View style={styles.helloRow}>
              <View style={styles.modeTag}>
                <AppIcon name="car" size={12} color={C.onLime} />
                <Text style={styles.modeTagText}>DRIVER</Text>
              </View>
              <Text style={styles.helloSub} numberOfLines={1}>{driver.location || "Your road ahead"}</Text>
            </View>
          </View>
        </PressableScale>
        <PressableScale accessibilityRole="button" accessibilityLabel="Open notifications" onPress={() => onNavigate("/notifications")} style={styles.round}>
          <AppIcon name="bell" size={19} color={C.text} />
        </PressableScale>
      </View>

      <View style={styles.modeRow}>{modeSwitch}</View>

      <Animated.View entering={enter(0)}>
        {nextRide ? (
          <NextRideHero trip={nextRide} now={now} onPress={() => onManageRide(nextRide.id)} />
        ) : (
          <EmptyHero onPublish={() => onNavigate("/driver-publish")} />
        )}
      </Animated.View>

      <Animated.View entering={enter(1)} style={styles.glance}>
        <Glance icon="road" value={String(activeRides.length)} label="Active rides" />
        <Glance icon="seat" value={String(reservedSeats)} label="Seats booked" divider />
        <Glance icon="wallet" value={formatRand(expectedCents / 100)} label="Expected" divider />
      </Animated.View>

      {approvedVehicles === 0 ? (
        <Animated.View entering={enter(2)}>
          <PressableScale scaleTo={0.98} accessibilityRole="button" accessibilityLabel="Get a vehicle approved before publishing your first ride" onPress={() => onNavigate("/driver-vehicle")} style={styles.notice}>
            <View style={styles.noticeIcon}><AppIcon name="shield" size={18} color={C.warning} /></View>
            <Text style={styles.noticeText}>Get a vehicle approved before publishing your first ride.</Text>
            <AppIcon name="onward" size={16} color={C.warning} />
          </PressableScale>
        </Animated.View>
      ) : null}

      <Animated.View entering={enter(2)} style={styles.section}>
        <SectionTitle title="Reports" action="See all" actionLabel="See all reports" onAction={() => onNavigate("/driver-reports")} />
        <ReportsCard driver={driver} trips={trips} earnings={earnings} now={now} onPress={() => onNavigate("/driver-reports")} />
      </Animated.View>

      {nextRide ? (
        <Animated.View entering={enter(3)}>
          <PressableScale scaleTo={0.98} accessibilityRole="button" accessibilityLabel="Publish a ride" onPress={() => onNavigate("/driver-publish")} style={styles.publish}>
            <View pointerEvents="none" style={styles.publishGlow} />
            <View style={styles.publishHead}>
              <View style={styles.flex}>
                <Text style={styles.publishKicker}>Going somewhere?</Text>
                <Text style={styles.publishTitle}>Publish a ride</Text>
                <Text style={styles.publishCopy}>Take someone along and share the cost of the road.</Text>
              </View>
              <View style={styles.publishIcon}><AppIcon name="plus" size={22} color={C.onLime} /></View>
            </View>
          </PressableScale>
        </Animated.View>
      ) : null}

      {activeRides.length > 1 ? (
        <Animated.View entering={enter(4)} style={styles.section}>
          <SectionTitle title="Coming up" action="View all" actionLabel="View all rides" onAction={() => onNavigate("/driver-rides")} />
          <View style={styles.list}>
            {activeRides.slice(1, 3).map((trip) => (
              <UpcomingRide key={trip.id} trip={trip} onPress={() => onManageRide(trip.id)} />
            ))}
          </View>
        </Animated.View>
      ) : null}

      <Animated.View entering={enter(5)} style={styles.section}>
        <SectionTitle title="At your fingertips" />
        <View style={styles.shortcuts}>
          <Shortcut icon="road" title="My rides" note={`${activeRides.length} active`} onPress={() => onNavigate("/driver-rides")} />
          <Shortcut icon="car" title="Vehicles" note={`${approvedVehicles} approved`} onPress={() => onNavigate("/driver-vehicle")} />
          <Shortcut icon="wallet" title="Earnings" note="Payouts" onPress={() => onNavigate("/earnings")} />
        </View>
      </Animated.View>
    </ScrollView>
  );
}

/** The lime card for the next ride: countdown, seats taken and the way into the ride. */
function NextRideHero({ trip, now, onPress }: { trip: MobileDriverTrip; now: number; onPress: () => void }) {
  const styles = useStyles();
  const C = useColors();
  const minutes = Math.max(0, Math.round((new Date(trip.departureAt).getTime() - now) / 60_000));
  const ring =
    minutes < 60
      ? { value: String(minutes), unit: "MIN" }
      : minutes < 2880
        ? { value: String(Math.floor(minutes / 60)), unit: "HRS" }
        : { value: String(Math.floor(minutes / 1440)), unit: "DAYS" };
  const seats = Array.from({ length: Math.max(0, Math.min(trip.seatCapacity, 12)) }, (_, index) => index < trip.seatsBooked);
  return (
    <PressableScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`Manage ride from ${trip.from} to ${trip.to}`}
      accessibilityHint={`${relativeDay(trip.departureAt, now)} at ${formatTime(trip.departureAt)}. ${trip.seatsBooked} of ${trip.seatCapacity} seats reserved. ${trip.status}.`}
      onPress={onPress}
      style={styles.hero}
    >
      <View style={styles.heroTop}>
        <View style={styles.flex}>
          <View style={styles.eyebrow}>
            <View style={styles.eyebrowDot} />
            <Text style={styles.eyebrowText}>{("Next ride · " + relativeDay(trip.departureAt, now)).toUpperCase()}</Text>
          </View>
          <Text style={styles.heroTitle} numberOfLines={2}>{trip.from} → {trip.to}</Text>
          <Text style={styles.heroMeta} numberOfLines={1}>{formatTime(trip.departureAt)} · {trip.status}</Text>
        </View>
        <TickRing size={78} value={1 - Math.min(1, minutes / COUNTDOWN_MINUTES)} color={C.onLime} track={HERO_TRACK} delay={300}>
          <Odometer value={ring.value} height={26} style={styles.ringValue} delay={300} accessibilityLabel={`${ring.value} ${ring.unit.toLowerCase()} to go`} />
          <Text style={styles.ringUnit}>{ring.unit}</Text>
        </TickRing>
      </View>

      <View style={styles.seatsRow}>
        <View style={styles.seats} accessible accessibilityLabel={`${trip.seatsBooked} of ${trip.seatCapacity} seats reserved`}>
          {seats.map((taken, index) => (
            <View key={index} style={[styles.seat, taken && styles.seatTaken]}>
              <AppIcon name="seat" size={14} color={taken ? C.lime : C.onLime} />
            </View>
          ))}
        </View>
        <Text style={styles.seatText}>{trip.seatsBooked}/{trip.seatCapacity} reserved</Text>
      </View>

      <View style={styles.heroFoot}>
        <View style={styles.heroButton}>
          <Text style={styles.heroButtonText}>Manage ride</Text>
          <View style={styles.heroButtonArrow}><AppIcon name="arrow" size={14} color={C.onLime} /></View>
        </View>
        <View style={styles.flex} />
        <View style={styles.heroFare}>
          <Text style={styles.heroFareValue}>{trip.fare}</Text>
          <Text style={styles.heroFareUnit}>per seat</Text>
        </View>
      </View>
    </PressableScale>
  );
}

function EmptyHero({ onPublish }: { onPublish: () => void }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <PressableScale scaleTo={0.98} accessibilityRole="button" accessibilityLabel="Publish a ride" onPress={onPublish} style={styles.hero}>
      <View style={styles.heroTop}>
        <View style={styles.flex}>
          <View style={styles.eyebrow}>
            <View style={styles.eyebrowDot} />
            <Text style={styles.eyebrowText}>READY FOR THE ROAD</Text>
          </View>
          <Text style={styles.heroTitle}>Where are we headed?</Text>
          <Text style={styles.heroCopy}>Publish your next journey. Your ride and seat reservations will appear here.</Text>
        </View>
        <View style={styles.heroBadge}><AppIcon name="car" size={30} color={C.lime} /></View>
      </View>
      <View style={styles.heroFoot}>
        <View style={styles.heroButton}>
          <Text style={styles.heroButtonText}>Publish a ride</Text>
          <View style={styles.heroButtonArrow}><AppIcon name="arrow" size={14} color={C.onLime} /></View>
        </View>
      </View>
    </PressableScale>
  );
}

/** This month at a glance: what was earned, how it compares, and how the rides went. */
function ReportsCard({ driver, trips, earnings, now, onPress }: { driver: MobileDriver; trips: MobileDriverTrip[]; earnings: DriverEarnings | null | undefined; now: number; onPress: () => void }) {
  const styles = useStyles();
  const report = buildDriverReport(trips, earnings, "month", now);
  const change = monthChange(earnings);
  const rating = driver.stats?.ratingAverage;
  const earned = report.earnedCents === null ? null : formatRand(report.earnedCents / 100);
  const fill = report.fillRate === null ? "—" : `${Math.round(report.fillRate * 100)}%`;
  return (
    <PressableScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel="Open your reports"
      accessibilityHint={`This month: ${earned ? earned + " earned, " : ""}${report.completed} rides completed, ${report.passengers} passengers carried.`}
      onPress={onPress}
      style={styles.report}
    >
      <View style={styles.reportTop}>
        <View style={styles.flex}>
          <Text style={styles.reportKicker}>EARNED THIS MONTH</Text>
          <View style={styles.reportAmountRow}>
            {earnings === undefined ? (
              <Skeleton style={styles.reportSkeleton} />
            ) : earned ? (
              <Odometer value={earned} height={38} style={styles.reportAmount} delay={250} />
            ) : (
              <Text style={styles.reportAmount}>—</Text>
            )}
          </View>
          {change ? (
            <View style={[styles.changePill, change.percent < 0 && styles.changePillDown]}>
              <Text style={[styles.changeText, change.percent < 0 && styles.changeTextDown]}>
                {change.percent < 0 ? "▼ " : "▲ "}{Math.abs(change.percent)}% vs {change.against}
              </Text>
            </View>
          ) : (
            <Text style={styles.reportNote}>{earnings === null ? "Earnings unavailable right now" : "Paid bookings this month"}</Text>
          )}
        </View>
        {earnings?.chart.length ? (
          <View style={styles.reportChart}>
            <EarningsBars chart={earnings.chart} height={52} values="none" compact />
          </View>
        ) : null}
      </View>
      <View style={styles.reportStats}>
        <ReportStat value={String(report.completed)} label="Rides done" />
        <ReportStat value={String(report.passengers)} label="Passengers" divider />
        <ReportStat value={fill} label="Seats filled" divider />
        <ReportStat value={rating ? rating.toFixed(1) : "—"} label="Rating" star={Boolean(rating)} divider />
      </View>
    </PressableScale>
  );
}

function ReportStat({ value, label, star = false, divider = false }: { value: string; label: string; star?: boolean; divider?: boolean }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={[styles.reportStat, divider && styles.glanceDivider]}>
      <View style={styles.reportStatValueRow}>
        {star ? <AppIcon name="star" size={13} color={C.mark} /> : null}
        <Text style={styles.reportStatValue}>{value}</Text>
      </View>
      <Text style={styles.reportStatLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

function Glance({ icon, value, label, divider = false }: { icon: AppIconName; value: string; label: string; divider?: boolean }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={[styles.glanceTile, divider && styles.glanceDivider]} accessible accessibilityLabel={`${label}: ${value}`}>
      <AppIcon name={icon} size={19} color={C.primary} />
      <Odometer value={value} height={28} style={styles.glanceValue} delay={250} />
      <Text style={styles.glanceLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

function SectionTitle({ title, action, actionLabel, onAction }: { title: string; action?: string; actionLabel?: string; onAction?: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text>
      {action && onAction ? (
        <PressableScale scaleTo={0.95} accessibilityRole="button" accessibilityLabel={actionLabel ?? action} onPress={onAction} hitSlop={10} style={styles.link}>
          <Text style={styles.linkText}>{action}</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

function UpcomingRide({ trip, onPress }: { trip: MobileDriverTrip; onPress: () => void }) {
  const styles = useStyles();
  const C = useColors();
  const date = new Date(trip.departureAt);
  const fill = trip.seatCapacity > 0 ? Math.min(1, Math.max(0, trip.seatsBooked / trip.seatCapacity)) : 0;
  return (
    <PressableScale scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`Manage ride from ${trip.from} to ${trip.to}`} onPress={onPress} style={styles.ride}>
      <View style={styles.rideDate}>
        <Text style={styles.rideDay}>{date.getDate()}</Text>
        <Text style={styles.rideMonth}>{formatDay(trip.departureAt).split(" ")[0].toUpperCase()}</Text>
      </View>
      <View style={styles.flex}>
        <Text style={styles.rideRoute} numberOfLines={1}>{trip.from} → {trip.to}</Text>
        <Text style={styles.rideMeta} numberOfLines={1}>{formatTime(trip.departureAt)} · {trip.status}</Text>
        <View style={styles.rideSeats}>
          <View style={styles.track}><View style={[styles.trackFill, { width: `${fill * 100}%` }]} /></View>
          <Text style={styles.rideSeatText}>{trip.seatsBooked}/{trip.seatCapacity} seats</Text>
        </View>
      </View>
      <View style={styles.rideEnd}>
        <Text style={styles.rideFare}>{trip.fare}</Text>
        <AppIcon name="onward" size={16} color={C.placeholder} />
      </View>
    </PressableScale>
  );
}

function Shortcut({ icon, title, note, onPress }: { icon: AppIconName; title: string; note: string; onPress: () => void }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <PressableScale scaleTo={0.96} accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={styles.shortcut}>
      <View style={styles.shortcutIcon}><AppIcon name={icon} size={21} color={C.primary} /></View>
      <View>
        <Text style={styles.shortcutTitle}>{title}</Text>
        <Text style={styles.shortcutNote} numberOfLines={1}>{note}</Text>
      </View>
    </PressableScale>
  );
}

const useStyles = themedStyles((C, t) => {
  const onHero = C.onLime;
  return {
    page: { ...Design.page, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 130 },
    flex: { flex: 1 },

    // Greeting.
    head: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 },
    who: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
    ring: { width: 50, height: 50, borderRadius: 25, padding: 2, borderWidth: 2, borderColor: C.mark },
    avatar: { flex: 1, borderRadius: 22, alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: C.lime },
    avatarImage: { width: "100%", height: "100%" },
    avatarText: { color: C.onLime, fontSize: 14, fontWeight: "800" },
    hello: { color: C.text, fontSize: 21, fontWeight: "800", letterSpacing: -0.5 },
    helloRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 3 },
    modeTag: { flexDirection: "row", alignItems: "center", gap: 4, height: 20, paddingHorizontal: 7, borderRadius: 10, backgroundColor: C.lime },
    modeTagText: { color: C.onLime, fontSize: 10.5, fontWeight: "800", letterSpacing: 0.8 },
    helloSub: { flexShrink: 1, color: C.muted, fontSize: 13.5 },
    round: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, boxShadow: t.shadow.card },
    modeRow: { marginTop: 4, marginBottom: 6 },

    // Hero: the one bright card on the screen.
    hero: { padding: 16, borderRadius: 28, overflow: "hidden", backgroundColor: C.lime, backgroundImage: VOLT, boxShadow: "0px 18px 40px rgba(212, 255, 58, " + (t.dark ? 0.24 : 0.32) + ")" },
    heroTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
    eyebrow: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: "rgba(11, 11, 12, 0.12)" },
    eyebrowDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: onHero },
    eyebrowText: { color: onHero, fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
    heroTitle: { color: onHero, fontSize: 22, lineHeight: 27, fontWeight: "800", letterSpacing: -0.6, marginTop: 10 },
    heroMeta: { color: onHero, fontSize: 13, fontWeight: "600", marginTop: 4 },
    heroCopy: { color: onHero, fontSize: 13.5, lineHeight: 19, marginTop: 6, opacity: 0.85 },
    heroBadge: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: onHero },
    ringValue: { color: onHero, fontSize: 21, fontWeight: "800", letterSpacing: -0.6 },
    ringUnit: { color: onHero, fontSize: 10.5, fontWeight: "800", letterSpacing: 0.5, marginTop: -2 },
    seatsRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16 },
    seats: { flexDirection: "row", flexWrap: "wrap", gap: 6, flexShrink: 1 },
    seat: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "rgba(11, 11, 12, 0.28)" },
    seatTaken: { backgroundColor: onHero, borderColor: onHero },
    seatText: { color: onHero, fontSize: 13, fontWeight: "700" },
    heroFoot: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16 },
    heroButton: { height: 42, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 16, paddingRight: 6, borderRadius: 21, backgroundColor: onHero },
    heroButtonText: { color: C.onInk, fontSize: 14, fontWeight: "700" },
    heroButtonArrow: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: C.lime },
    heroFare: { alignItems: "flex-end" },
    heroFareValue: { color: onHero, fontSize: 22, fontWeight: "800", letterSpacing: -0.6, fontVariant: ["tabular-nums"] },
    heroFareUnit: { color: onHero, fontSize: 11.5, fontWeight: "600", opacity: 0.75 },

    // At a glance: one card split into three columns.
    glance: { flexDirection: "row", marginTop: 14, paddingVertical: 16, borderRadius: 24, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, boxShadow: t.shadow.card },
    glanceTile: { flex: 1, alignItems: "center", gap: 6, paddingHorizontal: 6 },
    glanceDivider: { borderLeftWidth: 1, borderLeftColor: C.divider },
    glanceValue: { color: C.text, fontSize: 21, lineHeight: 28, fontWeight: "800", letterSpacing: -0.5 },
    glanceLabel: { color: C.muted, fontSize: 12, fontWeight: "600" },

    // Reports: this month in one card.
    report: { padding: 18, borderRadius: 28, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, boxShadow: t.shadow.card },
    reportTop: { flexDirection: "row", alignItems: "flex-end", gap: 14 },
    reportKicker: { color: C.primary, fontSize: 11.5, fontWeight: "800", letterSpacing: 0.9 },
    reportAmountRow: { marginTop: 4, minHeight: 38, justifyContent: "center" },
    reportAmount: { color: C.text, fontSize: 32, lineHeight: 38, fontWeight: "800", letterSpacing: -1.2, fontVariant: ["tabular-nums"] },
    reportSkeleton: { width: 130, height: 30, borderRadius: 10 },
    reportNote: { color: C.muted, fontSize: 12.5, marginTop: 6 },
    changePill: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", marginTop: 8, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: C.successSoft },
    changePillDown: { backgroundColor: C.dangerSoft },
    changeText: { color: C.success, fontSize: 12, fontWeight: "700" },
    changeTextDown: { color: C.danger },
    reportChart: { width: 138 },
    reportStats: { flexDirection: "row", marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.divider },
    reportStat: { flex: 1, alignItems: "center", gap: 3, paddingHorizontal: 4 },
    reportStatValueRow: { flexDirection: "row", alignItems: "center", gap: 3 },
    reportStatValue: { color: C.text, fontSize: 18, fontWeight: "800", letterSpacing: -0.4, fontVariant: ["tabular-nums"] },
    reportStatLabel: { color: C.muted, fontSize: 11.5, fontWeight: "600" },

    notice: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14, padding: 14, borderRadius: 18, backgroundColor: C.warningSoft },
    noticeIcon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: C.surface },
    noticeText: { flex: 1, color: C.text, fontSize: 13.5, lineHeight: 19, fontWeight: "600" },

    // Publish: a card with a soft lime glow, like the passenger home's driver invitation.
    publish: { marginTop: 14, padding: 18, borderRadius: 28, overflow: "hidden", backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, boxShadow: t.shadow.card },
    publishGlow: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundImage: "radial-gradient(circle at 100% 0%, rgba(212, 255, 58, " + (t.dark ? 0.34 : 0.26) + ") 0%, rgba(212, 255, 58, 0) 60%)" },
    publishHead: { flexDirection: "row", alignItems: "center", gap: 14 },
    publishKicker: { color: C.primary, fontSize: 12.5, fontWeight: "700" },
    publishTitle: { color: C.text, fontSize: 20, fontWeight: "800", letterSpacing: -0.5, marginTop: 2 },
    publishCopy: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 4 },
    publishIcon: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: C.lime, boxShadow: t.shadow.button },

    section: { marginTop: 28 },
    sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12, minHeight: 32 },
    sectionTitle: { color: C.text, fontSize: 19, fontWeight: "800", letterSpacing: -0.5 },
    link: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
    linkText: { color: C.primary, fontSize: 14, fontWeight: "700" },

    // Upcoming rides.
    list: { gap: 10 },
    ride: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderRadius: 22, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
    rideDate: { width: 52, height: 58, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: C.field },
    rideDay: { color: C.text, fontSize: 20, fontWeight: "800", letterSpacing: -0.5, fontVariant: ["tabular-nums"] },
    rideMonth: { color: C.muted, fontSize: 10.5, fontWeight: "800", letterSpacing: 0.6 },
    rideRoute: { color: C.text, fontSize: 15, fontWeight: "700" },
    rideMeta: { color: C.muted, fontSize: 12.5, marginTop: 3 },
    rideSeats: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
    track: { flex: 1, maxWidth: 110, height: 5, borderRadius: 3, overflow: "hidden", backgroundColor: C.field },
    trackFill: { height: 5, borderRadius: 3, backgroundColor: C.mark },
    rideSeatText: { color: C.muted, fontSize: 12, fontWeight: "600" },
    rideEnd: { alignItems: "flex-end", gap: 6 },
    rideFare: { color: C.text, fontSize: 17, fontWeight: "800", letterSpacing: -0.4 },

    // Shortcuts.
    shortcuts: { flexDirection: "row", gap: 10 },
    shortcut: { flex: 1, minHeight: 112, padding: 14, gap: 12, justifyContent: "space-between", borderRadius: 22, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
    shortcutIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: C.limeSoft },
    shortcutTitle: { color: C.text, fontSize: 14, fontWeight: "700" },
    shortcutNote: { color: C.muted, fontSize: 12, marginTop: 2 },
  };
});
