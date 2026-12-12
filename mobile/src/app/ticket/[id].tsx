import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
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
import { Badge, Button, RouteDot, RouteLine, ScreenHeader } from "@/components/ui/kit";
import { enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import {
  cancelPassengerBooking,
  fetchPassengerBooking,
  type PassengerBookingDetail,
} from "@/lib/auth";
import { startNavigation } from "@/lib/navigation";
import { formatDay, formatTime, splitRoute, useNow } from "@/lib/trip-format";
import { canReleaseReservation, describeBooking, isPaymentClosed, type BookingTone } from "@/lib/trip-state";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

/** How often the ticket checks for a taxi being assigned or the leaving time moving. */
const REFRESH_MS = 30_000;

const BADGE_TONE: Record<BookingTone, "warning" | "success" | "ink" | "neutral"> = {
  warning: "warning",
  success: "success",
  info: "ink",
  neutral: "neutral",
};

/**
 * The boarding ticket for a seat on a rank taxi: the code the marshal checks,
 * where to board, which taxi, and what is still to pay.
 */
export default function TicketScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const { loading: authLoading, session, refresh } = usePassengerAuth();
  const [booking, setBooking] = useState<PassengerBookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [releaseError, setReleaseError] = useState<string | null>(null);
  const busy = useRef(false);
  const now = useNow(30_000);

  const load = useCallback(
    async (quiet: boolean) => {
      if (!session || !id) return;
      try {
        const response = await fetchPassengerBooking(session, id);
        setBooking(response.booking);
        setError(null);
      } catch (reason) {
        // A background refresh that fails keeps the ticket that is already on screen.
        if (!quiet)
          setError(reason instanceof Error ? reason.message : "Unable to load your ticket");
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
      const timer = setInterval(() => void load(true), REFRESH_MS);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [id, load, session]),
  );

  async function release() {
    if (!session || !booking || busy.current) return;
    busy.current = true;
    setReleasing(true);
    setReleaseError(null);
    try {
      await cancelPassengerBooking(session, booking.id);
      setBooking((current) => (current ? { ...current, status: "Cancelled" } : current));
      void refresh().catch(() => {});
    } catch (reason) {
      setReleaseError(reason instanceof Error ? reason.message : "Unable to give up your seat");
    } finally {
      setConfirmRelease(false);
      busy.current = false;
      setReleasing(false);
    }
  }

  if (authLoading || (loading && !booking))
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
          <Text style={styles.loadingText}>Loading your ticket…</Text>
        </View>
      </SafeAreaView>
    );

  if (!session)
    return (
      <SafeAreaView style={styles.safe}>
        <ScreenState
          icon="ticket"
          eyebrow="YOUR TICKET"
          title="Sign in to see your ticket"
          description="Your booking code and boarding details are kept with your Vaya account."
          action="Sign in"
          onPress={() =>
            router.push({
              pathname: "/auth",
              params: { next: `/ticket/${encodeURIComponent(id)}` },
            })
          }
        />
      </SafeAreaView>
    );

  if (!booking || !booking.rank)
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <ScreenHeader title="Your ticket" fallback="/trips" />
        </View>
        <View style={styles.center}>
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>
              {booking ? "This booking has no rank ticket" : "We couldn’t load this ticket"}
            </Text>
            <Text style={styles.stateText}>
              {booking
                ? "It is a ride with a driver. Open it from My Trips to follow it."
                : (error ?? "Booking not found.")}
            </Text>
            {booking ? (
              <Button
                label="Open My Trips"
                variant="outline"
                onPress={() => router.replace("/trips")}
                style={styles.stateButton}
              />
            ) : (
              <RetryButton
                onPress={() => {
                  setLoading(true);
                  void load(false).finally(() => setLoading(false));
                }}
              />
            )}
          </View>
        </View>
      </SafeAreaView>
    );

  const rank = booking.rank;
  const [from, to] = splitRoute(booking.trip.route);
  const state = describeBooking({
    bookingStatus: booking.status,
    paymentStatus: booking.paymentStatus,
    tripStatus: booking.trip.status,
    amount: booking.amount,
    rank,
    paymentMethod: booking.paymentMethod,
    checkedInAt: booking.checkedInAt,
    closedReason: booking.closedReason,
    departureAt: booking.trip.departureAt,
    holdExpiresAt: booking.holdExpiresAt,
  }, now);
  const paid = booking.paymentStatus === "Paid";
  // The taxi left, or the time to pay ran out, before this seat was paid: there is nothing to pay.
  const lapsed = !booking.checkedInAt && isPaymentClosed({
    bookingStatus: booking.status,
    paymentStatus: booking.paymentStatus,
    tripStatus: booking.trip.status,
    departureAt: booking.trip.departureAt,
    holdExpiresAt: booking.holdExpiresAt,
    rank,
  }, now);
  const cash = booking.paymentMethod === "Cash";
  const closed = ["Cancelled", "Missed", "Completed"].includes(booking.status) ||
    ["Cancelled", "Completed"].includes(booking.trip.status);
  const departed = Boolean(rank.departedAt);
  const seatsLabel = booking.seats + (booking.seats === 1 ? " seat" : " seats");
  const releasable = canReleaseReservation(booking, now);
  const payment = paid
    ? cash
      ? "Paid in cash"
      : "Paid online"
    : lapsed
      ? "Not paid"
      : cash
        ? (booking.fare ?? booking.amount) + " cash at the rank"
        : booking.amount + " due online";
  // The time an unpaid seat is held until: pay by (online) or be checked in by (cash).
  const deadline = !closed && !departed && !paid && !booking.checkedInAt ? (booking.holdExpiresAt ?? null) : null;
  const moved = booking.movedAt
    ? "Your first taxi left early, so your seat moved to the next taxi for the same time. "
    : "";
  const guidance = closed
    ? booking.status === "Missed"
      ? "The taxi left without you. Speak to the marshal at the rank or contact support about your payment."
      : booking.closedReason === "Expired"
        ? cash
          ? "Your seat was given up because you were not checked in" +
            (booking.holdExpiresAt ? " by " + formatTime(booking.holdExpiresAt) : " in time") +
            ". You paid nothing. You can book another taxi."
          : "Your seat was given up because it was not paid for in time. If money left your account, contact support and it will be sorted out."
        : booking.closedReason === "No-show"
          ? "The taxi left and your unpaid seat was given up. You can book another taxi."
          : booking.status === "Cancelled" || booking.trip.status === "Cancelled"
            ? "This seat is no longer held for you."
            : "This trip is finished. Thank you for travelling with Vaya."
    : lapsed
      ? "This seat was not paid for in time, so it is no longer held for you. You paid nothing. You can book another taxi."
      : departed
      ? "Your taxi has left the rank. Travel safely."
      : booking.checkedInAt
        ? "You are checked in. Stay with your taxi: it leaves as soon as it is full."
        : paid
          ? moved + "Your seat is paid and held. Show this code to the marshal when you board."
          : cash
            ? moved +
              (deadline
                ? "Be checked in at the rank by " + formatTime(deadline) + ". After that your seat is given to someone else."
                : "Be at the rank early. An unpaid seat can be given away when the taxi is ready to leave.")
            : deadline
              ? "Pay by " + formatTime(deadline) + " to keep your seat. After that it goes back on sale."
              : "Pay now to guarantee your seat. An unpaid seat can be given away when the taxi is ready to leave.";

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <ScreenHeader title="Your ticket" fallback="/trips" />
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
        <Animated.View entering={enter(0)} style={styles.ticket}>
          <View style={styles.ticketTop}>
            <View style={styles.ticketHead}>
              <View style={styles.ticketWhen}>
                <AppIcon name="clock" size={15} color={C.onInkMuted} />
                <Text style={styles.ticketWhenText} numberOfLines={1}>
                  {(departed ? "Left " : "Leaves about ") +
                    formatTime(rank.departedAt ?? booking.trip.departureAt) +
                    " · " +
                    formatDay(booking.trip.departureAt)}
                </Text>
              </View>
              <Badge label={state.label} tone={BADGE_TONE[state.tone]} />
            </View>
            <View style={styles.routeBox}>
              <View style={styles.stop}>
                <View style={styles.marker}>
                  <RouteDot kind="origin" onInk />
                </View>
                <Text style={styles.city} numberOfLines={1}>
                  {from}
                </Text>
              </View>
              <View style={styles.line}>
                <RouteLine height={16} onInk />
              </View>
              <View style={styles.stop}>
                <View style={styles.marker}>
                  <RouteDot kind="destination" onInk />
                </View>
                <Text style={styles.city} numberOfLines={1}>
                  {to ?? ""}
                </Text>
              </View>
            </View>
          </View>
          <View
            style={styles.perforation}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View style={[styles.notch, styles.notchLeft]} />
            <View style={styles.dashes} />
            <View style={[styles.notch, styles.notchRight]} />
          </View>
          <View style={styles.ticketBottom}>
            <Text style={styles.codeLabel}>Booking code</Text>
            <Text
              style={styles.code}
              selectable
              accessibilityLabel={"Booking code " + booking.id.split("").join(" ")}
            >
              {booking.id}
            </Text>
            <Text style={styles.codeHint}>Show this to the marshal at the rank.</Text>
            <View style={styles.rule} />
            <Row label="Passenger" value={booking.passenger.name} />
            <Row label="Seats" value={seatsLabel} />
            <Row label="Payment" value={payment} />
            {deadline ? (
              <Row
                label={cash ? "Check in by" : "Pay by"}
                value={formatTime(deadline) + " · " + formatDay(deadline)}
              />
            ) : null}
            <Row
              label="Taxi"
              value={rank.registration || "Assigned at the rank"}
            />
            {rank.driver ? <Row label="Driver" value={rank.driver} /> : null}
          </View>
        </Animated.View>

        <Animated.View entering={enter(1)} style={styles.note}>
          <View style={styles.noteIcon}>
            <AppIcon name={closed ? "info" : "clock"} size={17} color={C.primary} />
          </View>
          <Text style={styles.noteText}>{guidance}</Text>
        </Animated.View>

        <Animated.View entering={enter(2)} style={styles.card}>
          <Text style={styles.kicker}>Board at</Text>
          <Text style={styles.rankName}>{rank.name}</Text>
          {rank.address ? <Text style={styles.rankMeta}>{rank.address}</Text> : null}
          <Text style={styles.rankMeta}>{rank.association}</Text>
          {rank.dropOffStop ? (
            <View style={styles.dropOff}>
              <AppIcon name="pin" size={16} color={C.muted} />
              <Text style={styles.dropOffText}>
                {"Get off at " + rank.dropOffStop + "." + (rank.to ? " The taxi goes on to " + rank.to + ", so tell the driver." : "")}
              </Text>
            </View>
          ) : rank.dropOff ? (
            <View style={styles.dropOff}>
              <AppIcon name="road" size={16} color={C.muted} />
              <Text style={styles.dropOffText}>{"Drop-off: " + rank.dropOff}</Text>
            </View>
          ) : null}
          {!closed && !departed ? (
            <Button
              label="Directions to the rank"
              icon="locate"
              variant="outline"
              onPress={() =>
                startNavigation({
                  place: [rank.name, rank.address].filter(Boolean).join(", "),
                  coordinate: rank.coordinate,
                })
              }
              style={styles.cardButton}
            />
          ) : null}
        </Animated.View>

        {!closed && !paid && !cash && !lapsed ? (
          <Animated.View entering={enter(3)}>
            <Button
              label={"Pay now · " + booking.amount}
              arrow
              onPress={() =>
                router.push({ pathname: "/payment/[id]", params: { id: booking.id } })
              }
              style={styles.action}
            />
          </Animated.View>
        ) : null}

        {releaseError ? <Text style={styles.errorText}>{releaseError}</Text> : null}
        {releasable ? (
          confirmRelease ? (
            <View style={styles.releaseCard}>
              <Text style={styles.releaseText}>
                {"Give up your " +
                  seatsLabel +
                  "? Other passengers will be able to book " +
                  (booking.seats === 1 ? "it." : "them.")}
              </Text>
              <View style={styles.releaseActions}>
                <Button
                  label="Keep my seat"
                  variant="outline"
                  disabled={releasing}
                  onPress={() => setConfirmRelease(false)}
                  style={styles.flex}
                />
                <Button
                  label="Give it up"
                  variant="danger"
                  loading={releasing}
                  onPress={() => void release()}
                  style={styles.flex}
                />
              </View>
            </View>
          ) : (
            <Button
              label="I can’t travel: give up my seat"
              variant="outline"
              onPress={() => setConfirmRelease(true)}
              style={styles.action}
            />
          )
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  header: { ...Design.page, paddingBottom: 0 },
  page: { ...Design.page, paddingTop: 4 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20, gap: 12 },
  loadingText: { color: C.muted, fontSize: 14 },
  stateCard: {
    width: "100%",
    maxWidth: 560,
    padding: 22,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  stateTitle: { color: C.text, fontSize: 18, fontWeight: "800", letterSpacing: -0.3 },
  stateText: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 6 },
  stateButton: { marginTop: 18 },

  // The ticket itself, on ink like a printed stub
  ticket: { borderRadius: Design.radius.card, backgroundColor: C.ink, overflow: "hidden" },
  ticketTop: { padding: 22, paddingBottom: 18 },
  ticketHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  ticketWhen: { flexDirection: "row", alignItems: "center", gap: 7, flexShrink: 1 },
  ticketWhenText: { color: C.onInkMuted, fontSize: 13, flexShrink: 1 },
  routeBox: { marginTop: 20 },
  stop: { flexDirection: "row", alignItems: "center", gap: 14 },
  marker: { width: 14, alignItems: "center" },
  line: { width: 14 },
  city: { flex: 1, color: C.onInk, fontSize: 22, fontWeight: "800", letterSpacing: -0.6 },
  perforation: { flexDirection: "row", alignItems: "center" },
  notch: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.background },
  notchLeft: { marginLeft: -11 },
  notchRight: { marginRight: -11 },
  dashes: {
    flex: 1,
    height: 1,
    borderTopWidth: 1.5,
    borderTopColor: C.inkLine,
    borderStyle: "dashed",
  },
  ticketBottom: { padding: 22, paddingTop: 14 },
  codeLabel: {
    color: C.onInkMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  code: {
    color: C.lime,
    fontSize: 32,
    lineHeight: 40,
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: 4,
    fontVariant: ["tabular-nums"],
  },
  codeHint: { color: C.onInkMuted, fontSize: 13, marginTop: 2 },
  rule: { height: 1, backgroundColor: C.inkLine, marginVertical: 14 },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 16,
    paddingVertical: 5,
  },
  rowLabel: { color: C.onInkMuted, fontSize: 13 },
  rowValue: { flex: 1, color: C.onInk, fontSize: 14, fontWeight: "700", textAlign: "right" },

  note: {
    marginTop: 12,
    padding: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.limeSoft,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  noteIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  noteText: { flex: 1, color: C.text, fontSize: 13.5, lineHeight: 19, fontWeight: "500" },

  card: {
    marginTop: 12,
    padding: 18,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  kicker: {
    color: C.muted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  rankName: { color: C.text, fontSize: 19, fontWeight: "800", letterSpacing: -0.4, marginTop: 4 },
  rankMeta: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 2 },
  dropOff: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: C.divider,
  },
  dropOffText: { flex: 1, color: C.text, fontSize: 14 },
  cardButton: { marginTop: 16 },
  action: { marginTop: 12 },

  errorText: { color: C.danger, fontSize: 14, lineHeight: 20, marginTop: 12 },
  releaseCard: {
    marginTop: 12,
    padding: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  releaseText: { color: C.text, fontSize: 14, lineHeight: 20 },
  releaseActions: { flexDirection: "row", gap: 10, marginTop: 14 },
}));
