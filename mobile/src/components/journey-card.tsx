import { Image, type ImageProps } from "expo-image";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import type { PassengerTrip } from "@/lib/auth";
import type { RoutePreview } from "@/lib/api";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { formatDuration } from "@/lib/routes";
import { describeBooking } from "@/lib/trip-state";
import { formatDay, formatTime, hash, initials, liveStatus, splitRoute, timeLeft, useNow } from "@/lib/trip-format";
import { AppIcon } from "./app-icon";
import { PressableScale, PulseRing } from "./ui/motion";
import { Odometer } from "./ui/odometer";
import { RouteShape } from "./ui/route-shape";

// The pass is a dark card in both appearances, so its map stays dark too.
const MAP_DARK = "#161716";
const GRID = "rgba(255, 255, 255, 0.045)";
const GLASS = "rgba(12, 13, 11, 0.8)";
// Pastel avatar tints read the same in light and dark, so their initials stay dark.
const AVATAR_TINTS = ["#EDFAC8", "#DCEBFA", "#FBE7D3", "#EAE3F7", "#D6F0EA"];
const AVATAR_INK = "#0C0D0B";

/** Faint map grid behind route drawings on dark cards. */
function MapCanvas({ width, height }: { width: number; height: number }) {
  const styles = useStyles();
  const columns = Math.floor(width / 34);
  const rows = Math.floor(height / 34);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {Array.from({ length: columns }, (_, index) => (
        <View key={"c" + index} style={[styles.mapLineV, { left: (index + 1) * 34 }]} />
      ))}
      {Array.from({ length: rows }, (_, index) => (
        <View key={"r" + index} style={[styles.mapLineH, { top: (index + 1) * 34 }]} />
      ))}
    </View>
  );
}

/**
 * A booked trip as a full pass: the real route draws itself across a dark map, the
 * times roll in like a departure board, and the countdown ticks by the minute.
 * When the trip is on the road, a car sits where the trip should be by now.
 */
export function PassengerJourneyCard({
  trip,
  preview,
  width,
  onPress,
}: {
  trip: PassengerTrip;
  preview?: RoutePreview;
  width?: number;
  onPress: () => void;
}) {
  const styles = useStyles();
  const C = useColors();
  const window = useWindowDimensions();
  const cardWidth = width ?? Math.min(window.width, 560) - 40;
  const state = describeBooking(trip);
  const due = state.tone === "warning";
  const now = useNow(30_000);
  const [from, to] = splitRoute(trip.route);
  const live = liveStatus(trip, now);
  const left = live ? null : timeLeft(trip, now);
  const departs = new Date(trip.departureAt).getTime();
  const arrives = preview ? departs + preview.durationMinutes * 60_000 : null;
  const travelled = live === "On the road" && preview ? Math.min(0.96, Math.max(0.04, (now - departs) / (preview.durationMinutes * 60_000))) : null;

  return (
    <PressableScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={
        state.action + ". " + trip.route + ", " + formatDay(trip.departureAt) + " at " + formatTime(departs) + (arrives ? ", arriving about " + formatTime(arrives) : "") + ", " + state.label
      }
      onPress={onPress}
      style={styles.pass}
    >
      <View style={styles.passMap}>
        <MapCanvas width={cardWidth} height={150} />
        <View style={styles.mapGlow} pointerEvents="none" />
        <RouteShape
          path={preview?.path}
          width={cardWidth}
          height={150}
          stroke={3}
          color={C.lime}
          glow="rgba(212, 255, 58, 0.16)"
          glowWidth={14}
          ends="onInk"
          marker={travelled}
          delay={250}
          duration={1300}
        />
        <View style={styles.mapChips}>
          <View style={[styles.glassChip, due && styles.glassChipDue]}>
            <View style={[styles.chipDot, due && styles.chipDotDue]} />
            <Text style={[styles.glassText, due && styles.glassTextDue]}>{state.label}</Text>
          </View>
          {preview ? (
            <View style={styles.glassChip}>
              <Text style={styles.glassText}>
                {Math.round(preview.distanceKm)} km · {formatDuration(preview.durationMinutes)}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.passBody}>
        <View style={styles.legs}>
          <View style={styles.leg}>
            <Text style={styles.legCaption}>{trip.rank ? "Leaves about" : "Departs"}</Text>
            <Odometer value={formatTime(departs)} height={38} style={styles.legTime} delay={150} />
            <Text style={styles.legCity} numberOfLines={1}>
              {from}
            </Text>
          </View>
          <View style={styles.legMiddle}>
            <View style={styles.legRule} />
            <View style={styles.legBadge}>
              <AppIcon name={trip.rank ? "taxi" : "car"} size={13} color={C.lime} />
            </View>
            <View style={styles.legRule} />
          </View>
          <View style={[styles.leg, styles.legEnd]}>
            <Text style={styles.legCaption}>{arrives ? "Arrives (est.)" : "Arrives"}</Text>
            {arrives ? (
              <Odometer value={formatTime(arrives)} height={38} style={styles.legTime} delay={320} />
            ) : (
              <Text style={[styles.legTime, styles.legUnknown]}>--:--</Text>
            )}
            <Text style={[styles.legCity, styles.legCityEnd]} numberOfLines={1}>
              {to ?? ""}
            </Text>
          </View>
        </View>

        <View style={styles.when}>
          <View style={styles.whenDate}>
            <AppIcon name="calendar" size={14} color={C.onInkMuted} />
            <Text style={styles.whenText}>{formatDay(trip.departureAt)}</Text>
          </View>
          {live ? (
            <View style={styles.whenLive}>
              <PulseRing size={8} color={C.lime}>
                <View style={styles.liveDot} />
              </PulseRing>
              <Text style={styles.whenLiveText}>{live}</Text>
            </View>
          ) : left ? (
            <View style={styles.whenCountdown}>
              <Text style={styles.whenText}>Leaves in</Text>
              <Odometer value={left.value} height={22} style={styles.whenValue} delay={450} accessibilityLabel={left.label} />
            </View>
          ) : null}
        </View>

        <View style={styles.passFoot}>
          <DriverAvatar name={trip.driver} size={40} dark />
          <View style={styles.flex}>
            <Text style={styles.passDriver} numberOfLines={1}>
              {trip.driver}
            </Text>
            <Text style={styles.passMeta} numberOfLines={1}>
              {trip.seats} {trip.seats === 1 ? "seat" : "seats"} · {trip.amount}{" "}
              {trip.paymentStatus === "Paid" ? "paid" : trip.paymentMethod === "Cash" ? "cash at the rank" : "due"}
            </Text>
          </View>
          <View style={[styles.passGo, due && styles.passGoWide]}>
            {due ? <Text style={styles.passGoText}>Pay now</Text> : null}
            <AppIcon name="arrow" size={16} color={C.onLime} />
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

/** A driver's photo, or their initials on a tint picked from their name. */
export function DriverAvatar({ name, photo, size, dark = false }: { name: string; photo?: ImageProps["source"] | null; size: number; dark?: boolean }) {
  const styles = useStyles();
  const C = useColors();
  const tint = AVATAR_TINTS[hash(name) % AVATAR_TINTS.length];
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: dark ? C.inkRaised : tint }]}>
      {photo ? (
        <Image source={photo} style={styles.avatarImage} contentFit="cover" />
      ) : (
        <Text style={[styles.initials, { fontSize: Math.round(size * 0.34) }, dark && styles.initialsDark]}>{initials(name)}</Text>
      )}
    </View>
  );
}

const useStyles = themedStyles((C, t) => ({
  flex: { flex: 1 },
  mapLineV: { position: "absolute", top: 0, bottom: 0, width: 1, backgroundColor: GRID },
  mapLineH: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: GRID },
  pass: {
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: C.ink,
    borderWidth: t.dark ? 1 : 0,
    borderColor: C.border,
    boxShadow: t.dark ? t.shadow.float : "0px 18px 40px rgba(12, 13, 11, 0.22)",
  },
  passMap: { height: 150, backgroundColor: MAP_DARK },
  mapGlow: {
    ...StyleSheet.absoluteFill,
    backgroundImage: "radial-gradient(circle at 100% 0%, rgba(212, 255, 58, 0.2) 0%, rgba(212, 255, 58, 0) 55%)",
  },
  mapChips: { position: "absolute", top: 12, left: 12, right: 12, flexDirection: "row", justifyContent: "space-between" },
  glassChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Design.radius.pill,
    backgroundColor: GLASS,
    borderWidth: 1,
    borderColor: C.inkLine,
  },
  glassChipDue: { backgroundColor: C.lime, borderColor: C.lime },
  chipDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.lime },
  chipDotDue: { backgroundColor: C.onLime },
  glassText: { color: C.onInk, fontSize: 12, fontWeight: "700" },
  glassTextDue: { color: C.onLime },
  passBody: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 18 },
  legs: { flexDirection: "row", alignItems: "flex-end" },
  leg: { minWidth: 96 },
  legEnd: { alignItems: "flex-end" },
  legCaption: { color: C.onInkMuted, fontSize: 11.5, fontWeight: "600", marginBottom: 2 },
  legTime: { color: C.onInk, fontSize: 32, fontWeight: "700", letterSpacing: -1.2 },
  legUnknown: { color: C.onInkMuted, height: 38, lineHeight: 38 },
  legCity: { color: C.onInk, fontSize: 14, fontWeight: "600", marginTop: 2 },
  legCityEnd: { textAlign: "right" },
  legMiddle: { flex: 1, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, marginBottom: 30 },
  legRule: { flex: 1, height: 0, borderWidth: 1, borderStyle: "dashed", borderColor: C.inkLine },
  legBadge: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: C.inkRaised, marginHorizontal: 6 },
  when: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: C.inkRaised,
  },
  whenDate: { flexDirection: "row", alignItems: "center", gap: 6 },
  whenText: { color: C.onInkMuted, fontSize: 13, fontWeight: "600" },
  whenLive: { flexDirection: "row", alignItems: "center", gap: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.lime },
  whenLiveText: { color: C.lime, fontSize: 13, fontWeight: "700" },
  whenCountdown: { flexDirection: "row", alignItems: "center", gap: 8 },
  whenValue: { color: C.lime, fontSize: 17, fontWeight: "700" },
  passFoot: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 16 },
  passDriver: { color: C.onInk, fontSize: 15, fontWeight: "700" },
  passMeta: { color: C.onInkMuted, fontSize: 12.5, marginTop: 2 },
  passGo: {
    minWidth: 44,
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 22,
    backgroundColor: C.lime,
    boxShadow: t.shadow.button,
  },
  passGoWide: { paddingHorizontal: 16 },
  passGoText: { color: C.onLime, fontSize: 14, fontWeight: "700" },
  avatar: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  avatarImage: { width: "100%", height: "100%" },
  initials: { color: AVATAR_INK, fontWeight: "700" },
  initialsDark: { color: C.lime },
}));
