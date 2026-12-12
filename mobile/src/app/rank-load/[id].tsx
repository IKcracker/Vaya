import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { RetryButton } from "@/components/retry-button";
import { Badge, Button, Chip, ScreenHeader } from "@/components/ui/kit";
import { enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import {
  fetchMarshalLoad,
  sendMarshalAction,
  type MarshalAction,
  type MarshalLoadDetail,
  type MarshalPassenger,
} from "@/lib/auth";
import { haptic } from "@/lib/haptics";
import { isWaiting, loadStatus } from "@/lib/marshal";
import { formatRand } from "@/lib/money";
import { formatTime } from "@/lib/trip-format";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

const REFRESH_MS = 20_000;
const LEAVING_IN = [10, 20, 30, 45];

/** One taxi at the rank: who is booked, who has paid, who is on board, and sending it off. */
export default function MarshalLoadScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const { loading: authLoading, session } = usePassengerAuth();
  const [detail, setDetail] = useState<MarshalLoadDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Which action is in flight, so only its button shows a spinner. */
  const [pending, setPending] = useState<string | null>(null);
  const [registration, setRegistration] = useState("");
  const [driverName, setDriverName] = useState("");
  const [editingTaxi, setEditingTaxi] = useState(false);
  const [confirm, setConfirm] = useState<"depart" | "remove" | null>(null);
  const busy = useRef(false);

  const load = useCallback(
    async (quiet: boolean) => {
      if (!session || !id) return;
      try {
        setDetail(await fetchMarshalLoad(session, id));
        if (!quiet) setError(null);
      } catch (reason) {
        if (!quiet) setError(reason instanceof Error ? reason.message : "Unable to load this taxi");
      }
    },
    [id, session],
  );

  useFocusEffect(
    useCallback(() => {
      if (!session || !id) {
        setLoading(false);
        return;
      }
      let active = true;
      setLoading(true);
      void load(false).finally(() => {
        if (active) setLoading(false);
      });
      // Bookings keep coming in while the taxi loads.
      const timer = setInterval(() => {
        if (!busy.current) void load(true);
      }, REFRESH_MS);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [id, load, session]),
  );

  async function act(key: string, action: MarshalAction) {
    if (!session || busy.current) return false;
    busy.current = true;
    setPending(key);
    setError(null);
    try {
      const updated = await sendMarshalAction(session, id, action);
      if (updated?.load) setDetail(updated);
      haptic.tap();
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update this taxi");
      // Someone else may have changed the taxi: show what is true now.
      void load(true);
      return false;
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  if (authLoading || (loading && !detail))
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
        </View>
      </SafeAreaView>
    );

  if (!detail)
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <ScreenHeader title="Taxi" fallback="/rank-marshal" />
        </View>
        <View style={styles.center}>
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>We couldn’t open this taxi</Text>
            <Text style={styles.stateText}>
              {session ? (error ?? "Taxi not found.") : "Sign in with your marshal account."}
            </Text>
            <RetryButton
              onPress={() => {
                setLoading(true);
                void load(false).finally(() => setLoading(false));
              }}
            />
          </View>
        </View>
      </SafeAreaView>
    );

  const taxi = detail.load;
  const waiting = isWaiting(taxi);
  const status = loadStatus(taxi);
  const free = Math.max(0, taxi.seatCapacity - taxi.seatsBooked);
  const filled = taxi.seatCapacity ? Math.min(1, taxi.seatsBooked / taxi.seatCapacity) : 0;
  const notBoarded = detail.passengers.filter((p) => !p.checkedInAt);
  const notBoardedSeats = notBoarded.reduce((sum, p) => sum + p.seats, 0);
  const missedPaid = notBoarded.filter((p) => p.paid).reduce((sum, p) => sum + p.seats, 0);
  // What leaving now does to seats that are not checked in: passengers who are not late yet move
  // to the next taxi, late unpaid seats are released, late paid seats are marked as missed.
  const leaving = detail.leaving ?? {
    movingSeats: 0,
    releasedSeats: notBoardedSeats - missedPaid,
    missedSeats: missedPaid,
  };
  const seatsText = (count: number, rest: string) => count + (count === 1 ? " seat " : " seats ") + rest;
  const empty = detail.passengers.length === 0 && taxi.walkUpSeats === 0;
  const showTaxiForm = waiting && (editingTaxi || !taxi.registration);

  async function saveTaxi() {
    const plate = registration.trim();
    if (!plate) return;
    if (await act("assign", { type: "assign", registration: plate, driverName: driverName.trim() }))
      setEditingTaxi(false);
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <ScreenHeader title={detail.route.from + " → " + detail.route.to} fallback="/rank-marshal" />
      </View>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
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
        {/* The taxi at a glance */}
        <Animated.View entering={enter(0)} style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.flex}>
              <Text style={styles.heroKicker}>
                {"Taxi " + taxi.loadNumber + " · " + formatTime(taxi.slotAt) + " slot"}
              </Text>
              <Text style={styles.heroPlate} numberOfLines={1}>
                {taxi.registration || "No taxi assigned"}
              </Text>
              {taxi.driverName ? (
                <Text style={styles.heroMeta} numberOfLines={1}>
                  {"Driver: " + taxi.driverName}
                </Text>
              ) : null}
            </View>
            {/* On the ink card every state reads best as the lime chip. */}
            <Badge label={status.label} tone="lime" />
          </View>
          <View style={styles.seatsRow}>
            <Text style={styles.seatsValue}>
              {taxi.seatsBooked}
              <Text style={styles.seatsOf}>{" / " + taxi.seatCapacity}</Text>
            </Text>
            <Text style={styles.seatsLabel}>
              {waiting
                ? free === 0
                  ? "Full. Ready to go."
                  : free + (free === 1 ? " seat" : " seats") + " to fill"
                : taxi.departedAt
                  ? "Left at " + formatTime(taxi.departedAt)
                  : status.label}
            </Text>
          </View>
          <View style={styles.heroTrack}>
            <View style={[styles.heroBar, { width: `${Math.round(filled * 100)}%` }]} />
          </View>
          <View style={styles.heroStats}>
            <HeroStat value={String(taxi.seatsOnBoard)} label="On board" />
            <HeroStat value={formatRand(taxi.cashCollectedCents)} label="Cash taken" />
            <HeroStat value={formatRand(taxi.onlineFareCents)} label="Paid online" />
          </View>
        </Animated.View>

        {error ? (
          <View style={styles.alert}>
            <AppIcon name="alert" size={18} color={C.danger} />
            <Text style={styles.alertText}>{error}</Text>
          </View>
        ) : null}

        {/* Which taxi is loading */}
        {waiting ? (
          <Animated.View entering={enter(1)} style={styles.card}>
            <View style={styles.cardHead}>
              <Text style={styles.cardTitle}>Taxi</Text>
              {taxi.registration && !editingTaxi ? (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={10}
                  onPress={() => {
                    setRegistration(taxi.registration);
                    setDriverName(taxi.driverName);
                    setEditingTaxi(true);
                  }}
                >
                  <Text style={styles.link}>Change</Text>
                </Pressable>
              ) : null}
            </View>
            {showTaxiForm ? (
              <View>
                <Text style={styles.hint}>
                  Passengers see the number plate on their ticket, so they board the right taxi.
                </Text>
                <TextInput
                  value={registration}
                  onChangeText={setRegistration}
                  placeholder="Number plate, e.g. BX 12 CD GP"
                  placeholderTextColor={C.placeholder}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={30}
                  accessibilityLabel="Taxi number plate"
                  style={styles.input}
                />
                <TextInput
                  value={driverName}
                  onChangeText={setDriverName}
                  placeholder="Driver’s name (optional)"
                  placeholderTextColor={C.placeholder}
                  autoCapitalize="words"
                  maxLength={160}
                  accessibilityLabel="Driver’s name"
                  style={styles.input}
                />
                <View style={styles.formActions}>
                  {editingTaxi ? (
                    <Button
                      label="Cancel"
                      variant="outline"
                      onPress={() => setEditingTaxi(false)}
                      style={styles.flex}
                    />
                  ) : null}
                  <Button
                    label="Save taxi"
                    loading={pending === "assign"}
                    disabled={!registration.trim() || Boolean(pending)}
                    onPress={() => void saveTaxi()}
                    style={styles.flex}
                  />
                </View>
              </View>
            ) : (
              <Text style={styles.taxiLine}>
                {taxi.registration + (taxi.driverName ? " · " + taxi.driverName : "")}
              </Text>
            )}
          </Animated.View>
        ) : null}

        {/* When it will go */}
        {waiting ? (
          <Animated.View entering={enter(2)} style={styles.card}>
            <View style={styles.cardHead}>
              <Text style={styles.cardTitle}>Leaving time</Text>
              <Text style={styles.cardValue}>{"About " + formatTime(taxi.departureAt)}</Text>
            </View>
            <Text style={styles.hint}>
              Tell booked passengers when to expect it to leave. Tap again whenever it changes.
            </Text>
            <View style={styles.chips}>
              {LEAVING_IN.map((minutes) => (
                <Chip
                  key={minutes}
                  label={"In " + minutes + " min"}
                  onPress={() => void act("estimate", { type: "estimate", minutes })}
                />
              ))}
            </View>
            {taxi.status !== "Boarding" && taxi.status !== "Full" ? (
              <Button
                label="Start loading passengers"
                variant="outline"
                loading={pending === "boarding"}
                disabled={Boolean(pending)}
                onPress={() => void act("boarding", { type: "boarding" })}
                style={styles.cardButton}
              />
            ) : null}
          </Animated.View>
        ) : null}

        {/* People who arrive without a booking */}
        {waiting ? (
          <Animated.View entering={enter(3)} style={styles.card}>
            <Text style={styles.cardTitle}>Walk-up passengers</Text>
            <Text style={styles.hint}>
              {"No booking, paying " + detail.route.fare + " cash. Add each seat you fill."}
            </Text>
            <View style={styles.stepper}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove one walk-up passenger"
                disabled={taxi.walkUpSeats === 0 || Boolean(pending)}
                onPress={() => void act("walk-up", { type: "walk-up", seats: -1 })}
                style={({ pressed }) => [
                  styles.step,
                  (taxi.walkUpSeats === 0 || Boolean(pending)) && styles.stepDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <AppIcon name="minus" size={20} color={C.text} />
              </Pressable>
              <View style={styles.stepValueWrap}>
                <Text style={styles.stepValue}>{taxi.walkUpSeats}</Text>
                <Text style={styles.stepLabel}>
                  {formatRand(taxi.walkUpSeats * taxi.fareCents) + " cash"}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add one walk-up passenger"
                disabled={free === 0 || Boolean(pending)}
                onPress={() => void act("walk-up", { type: "walk-up", seats: 1 })}
                style={({ pressed }) => [
                  styles.step,
                  styles.stepAdd,
                  (free === 0 || Boolean(pending)) && styles.stepDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <AppIcon name="plus" size={20} color={C.onLime} />
              </Pressable>
            </View>
          </Animated.View>
        ) : null}

        {/* Booked passengers */}
        <Animated.View entering={enter(4)}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            {"Booked passengers (" + detail.passengers.length + ")"}
          </Text>
          {detail.passengers.length === 0 ? (
            <View style={styles.plainCard}>
              <Text style={styles.hint}>
                Nobody has booked this taxi in the app yet. New bookings appear here.
              </Text>
            </View>
          ) : (
            detail.passengers.map((passenger) => (
              <PassengerRow
                key={passenger.id}
                passenger={passenger}
                waiting={waiting}
                pending={pending}
                onCheckIn={() =>
                  void act("in-" + passenger.id, { type: "check-in", bookingId: passenger.id })
                }
                onUndo={() =>
                  void act("undo-" + passenger.id, {
                    type: "undo-check-in",
                    bookingId: passenger.id,
                  })
                }
                onRelease={() =>
                  void act("release-" + passenger.id, { type: "release", bookingId: passenger.id })
                }
              />
            ))
          )}
        </Animated.View>

        {waiting && empty ? (
          <View style={styles.removeWrap}>
            {confirm === "remove" ? (
              <View style={styles.confirmCard}>
                <Text style={styles.confirmText}>Remove this empty taxi from the list?</Text>
                <View style={styles.formActions}>
                  <Button
                    label="Keep it"
                    variant="outline"
                    onPress={() => setConfirm(null)}
                    style={styles.flex}
                  />
                  <Button
                    label="Remove"
                    variant="danger"
                    loading={pending === "cancel"}
                    onPress={() =>
                      void act("cancel", { type: "cancel" }).then((done) => {
                        if (done) router.back();
                      })
                    }
                    style={styles.flex}
                  />
                </View>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => setConfirm("remove")}
              >
                <Text style={styles.removeLink}>Remove this empty taxi</Text>
              </Pressable>
            )}
          </View>
        ) : null}
      </ScrollView>

      {/* Sending the taxi off */}
      {waiting || taxi.status === "In progress" ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          <View style={styles.footerInner}>
            {taxi.status === "In progress" ? (
              <Button
                label="Taxi has arrived"
                variant="outline"
                loading={pending === "arrive"}
                onPress={() => void act("arrive", { type: "arrive" })}
              />
            ) : confirm === "depart" ? (
              <View>
                <Text style={styles.confirmText}>
                  {notBoardedSeats === 0
                    ? "Send this taxi off with " + taxi.seatsBooked + " on board?"
                    : notBoardedSeats +
                      (notBoardedSeats === 1 ? " booked seat is" : " booked seats are") +
                      " not checked in. " +
                      (leaving.movingSeats > 0
                        ? seatsText(leaving.movingSeats, "not late yet: moved to the next taxi. ")
                        : "") +
                      (leaving.missedSeats > 0
                        ? seatsText(leaving.missedSeats, "paid and late: marked as missed. ")
                        : "") +
                      (leaving.releasedSeats > 0
                        ? seatsText(leaving.releasedSeats, "unpaid and late: released. ")
                        : "") +
                      "Send the taxi off?"}
                </Text>
                <View style={styles.formActions}>
                  <Button
                    label="Not yet"
                    variant="outline"
                    onPress={() => setConfirm(null)}
                    style={styles.flex}
                  />
                  <Button
                    label="Yes, it has left"
                    loading={pending === "depart"}
                    onPress={() =>
                      void act("depart", { type: "depart" }).then(() => setConfirm(null))
                    }
                    style={styles.flex}
                  />
                </View>
              </View>
            ) : (
              <Button
                label="Taxi is leaving"
                arrow
                disabled={Boolean(pending) || taxi.seatsBooked === 0}
                onPress={() => setConfirm("depart")}
              />
            )}
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function HeroStat({ value, label }: { value: string; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.heroStat}>
      <Text style={styles.heroStatValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.heroStatLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function PassengerRow({
  passenger,
  waiting,
  pending,
  onCheckIn,
  onUndo,
  onRelease,
}: {
  passenger: MarshalPassenger;
  waiting: boolean;
  pending: string | null;
  onCheckIn: () => void;
  onUndo: () => void;
  onRelease: () => void;
}) {
  const styles = useStyles();
  const C = useColors();
  const boarded = Boolean(passenger.checkedInAt);
  const missed = passenger.status === "Missed";
  const payment = passenger.paid
    ? passenger.paymentMethod === "Cash"
      ? "Cash paid"
      : "Paid online"
    : "Owes " + passenger.due + " cash";
  return (
    <View style={[styles.passenger, boarded && styles.passengerBoarded]}>
      <View style={styles.passengerTop}>
        <View style={[styles.tick, boarded && styles.tickOn]}>
          {boarded ? <AppIcon name="check" size={15} color={C.onLime} /> : null}
        </View>
        <View style={styles.flex}>
          <Text style={styles.passengerName} numberOfLines={1}>
            {passenger.name}
          </Text>
          <Text style={styles.passengerMeta} numberOfLines={1}>
            {passenger.id +
              " · " +
              passenger.seats +
              (passenger.seats === 1 ? " seat" : " seats") +
              (waiting && !boarded && passenger.dueAt
                ? passenger.late
                  ? " · late"
                  : " · due " + formatTime(passenger.dueAt)
                : "") +
              (passenger.moved ? " · moved" : "") +
              (passenger.dropOff ? " · off at " + passenger.dropOff : "")}
          </Text>
        </View>
        {passenger.phone ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={"Call " + passenger.name}
            hitSlop={8}
            onPress={() => void Linking.openURL("tel:" + passenger.phone).catch(() => {})}
            style={({ pressed }) => [styles.call, pressed && styles.pressed]}
          >
            <AppIcon name="phone" size={17} color={C.text} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.passengerBottom}>
        <Badge
          label={missed ? "Missed" : payment}
          tone={missed ? "neutral" : passenger.paid ? "success" : "warning"}
        />
        {waiting ? (
          <View style={styles.passengerActions}>
            {!boarded && !passenger.paid ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={"Release " + passenger.name + "’s unpaid seat"}
                hitSlop={8}
                disabled={Boolean(pending)}
                onPress={onRelease}
              >
                <Text style={styles.releaseLink}>
                  {pending === "release-" + passenger.id ? "Releasing…" : "Release"}
                </Text>
              </Pressable>
            ) : null}
            {boarded ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={"Undo check-in for " + passenger.name}
                hitSlop={8}
                disabled={Boolean(pending)}
                onPress={onUndo}
              >
                <Text style={styles.link}>
                  {pending === "undo-" + passenger.id ? "Undoing…" : "Undo"}
                </Text>
              </Pressable>
            ) : (
              <Button
                label={passenger.paid ? "Check in" : "Take " + passenger.due}
                loading={pending === "in-" + passenger.id}
                disabled={Boolean(pending)}
                onPress={onCheckIn}
                style={styles.checkIn}
              />
            )}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  header: { ...Design.page, paddingBottom: 0 },
  page: { ...Design.page, paddingTop: 4, paddingBottom: 28 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  stateCard: {
    width: "100%",
    maxWidth: 560,
    padding: 22,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  stateTitle: { color: C.text, fontSize: 18, fontWeight: "800", letterSpacing: -0.3 },
  stateText: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 6 },

  hero: { padding: 22, borderRadius: Design.radius.card, backgroundColor: C.ink },
  heroTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  heroKicker: {
    color: C.onInkMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  heroPlate: { color: C.onInk, fontSize: 22, fontWeight: "800", letterSpacing: -0.4, marginTop: 5 },
  heroMeta: { color: C.onInkMuted, fontSize: 13, marginTop: 2 },
  seatsRow: { flexDirection: "row", alignItems: "flex-end", gap: 12, marginTop: 18 },
  seatsValue: {
    color: C.lime,
    fontSize: 44,
    lineHeight: 48,
    fontWeight: "800",
    letterSpacing: -1.5,
    fontVariant: ["tabular-nums"],
  },
  seatsOf: { color: C.onInkMuted, fontSize: 22, fontWeight: "700", letterSpacing: -0.4 },
  seatsLabel: { flex: 1, color: C.onInk, fontSize: 14, fontWeight: "600", paddingBottom: 8 },
  heroTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: C.inkLine,
    overflow: "hidden",
    marginTop: 10,
  },
  heroBar: { height: 8, borderRadius: 4, backgroundColor: C.lime },
  heroStats: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: C.inkLine,
  },
  heroStat: { flex: 1 },
  heroStatValue: { color: C.onInk, fontSize: 18, fontWeight: "800", letterSpacing: -0.4 },
  heroStatLabel: { color: C.onInkMuted, fontSize: 12, marginTop: 2 },

  alert: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 12,
    padding: 14,
    borderRadius: Design.radius.control,
    backgroundColor: C.dangerSoft,
  },
  alertText: { flex: 1, color: C.danger, fontSize: 14, lineHeight: 20 },

  card: {
    marginTop: 12,
    padding: 18,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  plainCard: {
    padding: 18,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  cardTitle: { color: C.text, fontSize: 16, fontWeight: "800", letterSpacing: -0.3 },
  cardValue: { color: C.text, fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  cardButton: { marginTop: 14 },
  hint: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  link: { color: C.primary, fontSize: 14, fontWeight: "700" },
  taxiLine: { color: C.text, fontSize: 15, fontWeight: "600", marginTop: 8 },
  input: {
    minHeight: 52,
    marginTop: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: Design.radius.control,
    backgroundColor: C.field,
    color: C.text,
    fontSize: 16,
    fontWeight: "600",
  },
  formActions: { flexDirection: "row", gap: 10, marginTop: 14 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },

  stepper: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 14 },
  step: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  stepAdd: { backgroundColor: C.lime },
  stepDisabled: { opacity: 0.4 },
  stepValueWrap: { flex: 1, alignItems: "center" },
  stepValue: {
    color: C.text,
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -0.8,
    fontVariant: ["tabular-nums"],
  },
  stepLabel: { color: C.muted, fontSize: 12, marginTop: 1 },

  sectionTitle: {
    color: C.text,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.4,
    marginTop: 22,
    marginBottom: 10,
  },
  passenger: {
    marginBottom: 10,
    padding: 14,
    borderRadius: Design.radius.control,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  passengerBoarded: { backgroundColor: C.limeSoft, borderColor: C.limeSoft },
  passengerTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  tick: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  tickOn: { backgroundColor: C.lime, borderColor: C.lime },
  passengerName: { color: C.text, fontSize: 16, fontWeight: "700" },
  passengerMeta: { color: C.muted, fontSize: 12.5, marginTop: 1, fontVariant: ["tabular-nums"] },
  call: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  passengerBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginTop: 12,
  },
  passengerActions: { flexDirection: "row", alignItems: "center", gap: 16 },
  releaseLink: { color: C.danger, fontSize: 14, fontWeight: "700" },
  checkIn: { minHeight: 44, paddingHorizontal: 18 },

  removeWrap: { marginTop: 18, alignItems: "center" },
  removeLink: { color: C.danger, fontSize: 14, fontWeight: "700", paddingVertical: 8 },
  confirmCard: {
    alignSelf: "stretch",
    padding: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  confirmText: { color: C.text, fontSize: 14.5, lineHeight: 21, fontWeight: "500" },

  footer: {
    paddingTop: 12,
    backgroundColor: C.surface,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  footerInner: { width: "100%", maxWidth: 600, alignSelf: "center", paddingHorizontal: 20 },
}));
