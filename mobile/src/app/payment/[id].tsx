import { AppIcon } from "@/components/app-icon";
import { RetryButton } from "@/components/retry-button";
import { Design } from "@/constants/design";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import {
  cancelPassengerBooking,
  fetchPassengerBooking,
  initializePassengerPayment,
  PassengerBookingDetail,
  verifyPassengerPayment,
} from "@/lib/auth";
import { formatRand } from "@/lib/money";
import { canReleaseReservation } from "@/lib/trip-state";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

const C = Design.color;

type Notice = { tone: "info" | "danger"; title: string; text: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function formatDeparture(value: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

function errorText(reason: unknown, fallback: string) {
  return reason instanceof Error ? reason.message : fallback;
}

export default function PaymentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string }>();
  const bookingId = typeof params.id === "string" ? params.id : "";

  const { loading: authLoading, session, refresh } = usePassengerAuth();
  const [retryVersion, setRetryVersion] = useState(0);
  const [booking, setBooking] = useState<PassengerBookingDetail | null>(null);
  const [loading, setLoading] = useState(Boolean(session && bookingId));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [initializing, setInitializing] = useState(false);
  const [watching, setWatching] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const busy = useRef(false);
  // Each confirmation watch gets a generation; bumping it cancels older loops.
  const watchGeneration = useRef(0);

  const pendingReference = useMemo(
    () =>
      reference ??
      booking?.payments.find((payment) => payment.status === "Pending")?.reference ??
      null,
    [booking, reference],
  );

  async function reloadBooking() {
    if (!session || !bookingId) return;
    const response = await fetchPassengerBooking(session, bookingId);
    setBooking(response.booking);
  }

  /** Asks Vaya whether PayFast has confirmed the payment yet. */
  async function confirmPayment(ref: string) {
    if (!session) return "pending" as const;
    const { payment } = await verifyPassengerPayment(session, ref);
    if (payment.status === "Settled" || payment.bookingPaid) {
      await reloadBooking();
      void refresh().catch(() => {});
      return "settled" as const;
    }
    if (payment.status === "Failed") {
      setReference(null);
      await reloadBooking();
      return "failed" as const;
    }
    return "pending" as const;
  }

  /**
   * PayFast confirms payments to the backend, usually within seconds of the
   * passenger finishing checkout. Poll briefly while the app is in front.
   * A single attempt is a background check: it shows nothing unless the
   * payment has settled or failed.
   */
  async function watchPayment(ref: string, attempts = 8) {
    const quiet = attempts === 1;
    const generation = ++watchGeneration.current;
    if (!quiet) {
      setWatching(true);
      setError(null);
      setNotice(null);
    }
    try {
      for (let attempt = 0; attempt < attempts; attempt++) {
        if (generation !== watchGeneration.current) return;
        if (AppState.currentState === "active") {
          const result = await confirmPayment(ref);
          if (generation !== watchGeneration.current) return;
          if (result === "settled") return;
          if (result === "failed") {
            setNotice({
              tone: "danger",
              title: "Payment didn't go through",
              text: "PayFast couldn't complete this payment, so you haven't been charged. You can try again.",
            });
            return;
          }
        }
        if (attempt < attempts - 1) await sleep(attempt === 0 ? 1500 : 3000);
      }
      if (generation === watchGeneration.current && !quiet) {
        setNotice({
          tone: "info",
          title: "Still waiting for PayFast",
          text: "If you completed payment, it can take a minute to confirm. Please don't pay twice. If you cancelled, tap Pay with PayFast to try again.",
        });
      }
    } catch (reason) {
      if (generation === watchGeneration.current && !quiet) {
        setError(errorText(reason, "Unable to check your payment"));
      }
    } finally {
      if (generation === watchGeneration.current && !quiet) setWatching(false);
    }
  }

  // Listeners below always call the latest render's function.
  const watchRef = useRef(watchPayment);
  useEffect(() => {
    watchRef.current = watchPayment;
  });

  useFocusEffect(
    useCallback(
      () => {
        if (!session || !bookingId) return;
        let active = true;
        setLoading(true);
        setNow(Date.now());
        setLoadError(null);

        fetchPassengerBooking(session, bookingId)
          .then((response) => {
            if (!active) return;
            setBooking(response.booking);
            const pending = response.booking.paymentStatus !== "Paid"
              ? response.booking.payments.find((payment) => payment.status === "Pending")?.reference
              : undefined;
            if (pending) void watchRef.current(pending, 1);
          })
          .catch((reason: unknown) => {
            if (active) setLoadError(errorText(reason, "Unable to load payment details"));
          })
          .finally(() => {
            if (active) setLoading(false);
          });

        return () => {
          active = false;
          watchGeneration.current++;
        };
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps -- The retry counter intentionally reloads this request.
      [bookingId, session, retryVersion],
    ),
  );

  const paid = booking?.paymentStatus === "Paid";

  // Android resolves openBrowserAsync as soon as checkout opens, so check
  // again whenever the passenger comes back to the app.
  useEffect(() => {
    if (!pendingReference || paid) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void watchRef.current(pendingReference);
    });
    return () => subscription.remove();
  }, [pendingReference, paid]);

  async function startCheckout() {
    if (!session || !booking || busy.current || watching || releasing) return;
    busy.current = true;
    setInitializing(true);
    setConfirmRelease(false);
    setError(null);
    setNotice(null);

    try {
      const { payment } = await initializePassengerPayment(session, booking.id);
      setReference(payment.reference);
      setBooking((current) => current ? {
        ...current,
        payments: [{
          reference: payment.reference,
          amountCents: payment.amountCents,
          amount: payment.amount,
          method: "PayFast",
          status: "Pending",
          createdAt: new Date().toISOString(),
        }, ...current.payments],
      } : current);

      const result = await WebBrowser.openBrowserAsync(payment.checkoutUrl, {
        dismissButtonStyle: "close",
        enableBarCollapsing: true,
      });
      // iOS resolves when the browser closes. Android is handled by the
      // AppState listener when the passenger returns.
      if (result.type !== "opened") void watchPayment(payment.reference);
    } catch (reason) {
      setError(errorText(reason, "Unable to start checkout"));
    } finally {
      busy.current = false;
      setInitializing(false);
    }
  }

  async function releaseReservation() {
    if (!session || !booking || !canReleaseReservation(booking, Date.now()) || busy.current) return;
    busy.current = true;
    setReleasing(true);
    setError(null);
    try {
      await cancelPassengerBooking(session, booking.id);
      setBooking((current) => current ? { ...current, status: "Cancelled" } : current);
      void refresh().catch(() => {});
    } catch (reason) {
      setError(errorText(reason, "Unable to release your seats"));
    } finally {
      setConfirmRelease(false);
      busy.current = false;
      setReleasing(false);
    }
  }

  if (authLoading || (loading && !booking)) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centerState}>
          <ActivityIndicator color={C.primary} />
          <Text style={styles.stateText}>Loading your booking…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centerState}>
          <Text style={styles.stateTitle}>Sign in to pay</Text>
          <Text style={styles.stateText}>
            Sign in to the account you booked with to pay for this trip.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.push({
                pathname: "/auth",
                params: { next: `/payment/${encodeURIComponent(bookingId)}` },
              })
            }
            style={({ pressed }) => [styles.primary, styles.stateButton, pressed && styles.pressed]}
          >
            <Text style={styles.primaryText}>Sign in</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!booking) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centerState}>
          <Text style={styles.stateTitle}>We couldn&apos;t load this booking</Text>
          <Text style={styles.stateText}>{loadError || "Please try again."}</Text>
          <RetryButton center onPress={() => setRetryVersion((value) => value + 1)} />
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace("/trips")}
            style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
          >
            <Text style={styles.textButtonText}>Back to my trips</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const departure = formatDeparture(booking.trip.departureAt);
  const perSeat = formatRand(Math.round(booking.amountCents / Math.max(1, booking.seats)));
  const seatsLabel = `${booking.seats} ${booking.seats === 1 ? "seat" : "seats"}`;

  if (booking.status === "Cancelled" || (booking.status === "Completed" && !paid)) {
    const cancelled = booking.status === "Cancelled";
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centerState}>
          <View style={[styles.stateIcon, { backgroundColor: "#EEF1F6" }]}>
            <AppIcon name="ticket" color={C.muted} size={26} />
          </View>
          <Text style={styles.stateTitle}>{cancelled ? "Booking cancelled" : "This trip has ended"}</Text>
          <Text style={styles.stateText}>
            {paid
              ? "This trip was cancelled after you paid. Contact Vaya support and we'll help with your refund."
              : cancelled
                ? `Your seats on ${booking.trip.route} were released. You weren't charged.`
                : "This reservation closed before it was paid, so it can no longer be paid."}
          </Text>
          {paid ? (
            <Pressable accessibilityRole="button" onPress={() => router.push("/help-support")} style={({ pressed }) => [styles.primary, styles.stateButton, pressed && styles.pressed]}>
              <Text style={styles.primaryText}>Contact support</Text>
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => router.push("/search")} style={({ pressed }) => [styles.primary, styles.stateButton, pressed && styles.pressed]}>
              <Text style={styles.primaryText}>Find another ride</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" onPress={() => router.replace("/trips")} style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}>
            <Text style={styles.textButtonText}>Back to my trips</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (paid) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.successPage}>
          <View style={[styles.stateIcon, { backgroundColor: C.successSoft }]}>
            <Text style={styles.successMark}>✓</Text>
          </View>
          <Text style={styles.successTitle}>You&apos;re booked</Text>
          <Text style={styles.stateText}>
            Payment received. Your {seatsLabel} on this trip {booking.seats === 1 ? "is" : "are"} confirmed.
          </Text>

          <View style={[styles.card, styles.fullWidth]}>
            <Text style={styles.route}>{booking.trip.route}</Text>
            <View style={styles.metaRow}>
              <AppIcon name="clock" size={17} color={C.muted} />
              <Text style={styles.metaText}>{departure}</Text>
            </View>
            <View style={styles.divider} />
            <LineItem label={`${seatsLabel} × ${perSeat}`} value={booking.amount} />
            <LineItem label="Total paid" value={booking.amount} strong />
          </View>
          <Text style={styles.reference}>Booking {booking.id}</Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace({ pathname: "/trip-progress/[id]", params: { id: booking.trip.id } })}
            style={({ pressed }) => [styles.primary, styles.fullWidth, pressed && styles.pressed]}
          >
            <Text style={styles.primaryText}>View my trip</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.replace("/trips")} style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}>
            <Text style={styles.textButtonText}>All my trips</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const disabled = initializing || releasing;
  const showWaiting = Boolean(pendingReference) && !watching && !notice;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={8}
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/trips"))}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
        >
          <AppIcon name="back" size={22} color={C.text} />
        </Pressable>
        <Text style={styles.headerTitle} accessibilityRole="header">Checkout</Text>
        <View style={styles.back} />
      </View>

      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <View style={styles.reservedBanner}>
          <AppIcon name="clock" size={18} color={C.warning} />
          <Text style={styles.reservedText}>
            Your seats are reserved. Pay to confirm your booking.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.eyebrow}>YOUR TRIP</Text>
          <Text style={styles.route}>{booking.trip.route}</Text>
          <View style={styles.metaRow}>
            <AppIcon name="clock" size={17} color={C.muted} />
            <Text style={styles.metaText}>{departure}</Text>
          </View>
          <View style={styles.divider} />
          <LineItem label={`${seatsLabel} × ${perSeat}`} value={booking.amount} />
          <View style={styles.divider} />
          <LineItem label="Total" value={booking.amount} strong />
        </View>

        {watching ? (
          <View style={[styles.status, styles.statusInfo]} accessibilityLiveRegion="polite">
            <ActivityIndicator color={C.primary} />
            <View style={styles.statusCopy}>
              <Text style={styles.statusTitle}>Confirming your payment…</Text>
              <Text style={styles.statusText}>This usually takes a few seconds.</Text>
            </View>
          </View>
        ) : notice ? (
          <View style={[styles.status, notice.tone === "danger" ? styles.statusDanger : styles.statusInfo]} accessibilityLiveRegion="polite">
            <View style={styles.statusCopy}>
              <Text style={[styles.statusTitle, notice.tone === "danger" && { color: C.danger }]}>{notice.title}</Text>
              <Text style={styles.statusText}>{notice.text}</Text>
              {pendingReference && notice.tone === "info" ? (
                <Pressable accessibilityRole="button" onPress={() => void watchPayment(pendingReference)} style={({ pressed }) => [styles.inlineButton, pressed && styles.pressed]}>
                  <Text style={styles.inlineButtonText}>Check again</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : showWaiting && pendingReference ? (
          <View style={[styles.status, styles.statusInfo]}>
            <View style={styles.statusCopy}>
              <Text style={styles.statusTitle}>Already paid?</Text>
              <Text style={styles.statusText}>
                If you finished paying on PayFast, check for confirmation instead of paying again.
              </Text>
              <Pressable accessibilityRole="button" onPress={() => void watchPayment(pendingReference)} style={({ pressed }) => [styles.inlineButton, pressed && styles.pressed]}>
                <Text style={styles.inlineButtonText}>Check payment status</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {error ? (
          <View style={[styles.status, styles.statusDanger]} accessibilityLiveRegion="polite">
            <View style={styles.statusCopy}>
              <Text style={[styles.statusTitle, { color: C.danger }]}>Something went wrong</Text>
              <Text style={styles.statusText}>{error}</Text>
            </View>
          </View>
        ) : null}

        <View style={styles.method}>
          <View style={styles.methodIcon}>
            <AppIcon name="shield" size={22} color={C.primary} />
          </View>
          <View style={styles.statusCopy}>
            <Text style={styles.methodTitle}>Pay securely with PayFast</Text>
            <Text style={styles.methodText}>
              Card, Instant EFT and other South African payment methods. You&apos;ll pay on PayFast&apos;s secure page; Vaya never sees your card details.
            </Text>
          </View>
        </View>

        {canReleaseReservation(booking, now) ? (
          <View style={styles.release}>
            {confirmRelease ? (
              <>
                <Text style={styles.releaseText}>
                  Release your {seatsLabel}? Other passengers will be able to book {booking.seats === 1 ? "it" : "them"}.
                </Text>
                <View style={styles.releaseActions}>
                  <Pressable accessibilityRole="button" disabled={releasing} onPress={() => setConfirmRelease(false)} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
                    <Text style={styles.secondaryText}>Keep seats</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={releasing} onPress={() => void releaseReservation()} style={({ pressed }) => [styles.secondary, styles.secondaryDanger, pressed && styles.pressed]}>
                    {releasing ? <ActivityIndicator color={C.danger} /> : <Text style={[styles.secondaryText, { color: C.danger }]}>Release seats</Text>}
                  </Pressable>
                </View>
              </>
            ) : (
              <Pressable accessibilityRole="button" disabled={disabled} onPress={() => setConfirmRelease(true)} style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}>
                <Text style={styles.textButtonText}>Plans changed? Release my seats</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => router.push("/help-support")} style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}>
            <Text style={styles.textButtonText}>Need help with this booking?</Text>
          </Pressable>
        )}

        <Text style={styles.reference}>Booking {booking.id}</Text>
      </ScrollView>

      <View style={[styles.payBar, { paddingBottom: Math.max(insets.bottom, 12) + 4 }]}>
        <View>
          <Text style={styles.payBarLabel}>Total</Text>
          <Text style={styles.payBarTotal}>{booking.amount}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pay ${booking.amount} with PayFast`}
          accessibilityState={{ disabled: disabled || watching, busy: initializing }}
          disabled={disabled || watching}
          onPress={() => void startCheckout()}
          style={({ pressed }) => [
            styles.primary,
            styles.payButton,
            (disabled || watching) && styles.primaryDisabled,
            pressed && styles.pressed,
          ]}
        >
          {initializing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryText}>Pay with PayFast</Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function LineItem({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.lineItem}>
      <Text style={[styles.lineLabel, strong && styles.lineStrong]}>{label}</Text>
      <Text style={[styles.lineValue, strong && styles.lineStrong]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.background },
  page: { ...Design.page, paddingTop: 4, paddingBottom: 32 },
  pressed: { opacity: 0.75 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  headerTitle: { color: C.text, fontSize: 17, fontWeight: "700" },
  centerState: { flex: 1, paddingHorizontal: 28, alignItems: "center", justifyContent: "center" },
  stateIcon: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  stateTitle: { color: C.text, fontSize: 22, fontWeight: "700", marginTop: 12, textAlign: "center" },
  stateText: { color: C.muted, fontSize: 15, lineHeight: 22, textAlign: "center", marginTop: 8, maxWidth: 320 },
  stateButton: { alignSelf: "stretch", marginTop: 24 },
  reservedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: C.warningSoft,
    borderRadius: Design.radius.control,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  reservedText: { flex: 1, color: "#7A2E0E", fontSize: 14, lineHeight: 20, fontWeight: "600" },
  card: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: Design.radius.card,
    padding: 20,
    boxShadow: Design.shadow.card,
  },
  fullWidth: { alignSelf: "stretch", marginTop: 24 },
  eyebrow: { color: C.muted, fontSize: 12, fontWeight: "700", letterSpacing: 1 },
  route: { color: C.navy, fontSize: 22, lineHeight: 28, fontWeight: "800", letterSpacing: -0.4, marginTop: 6 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  metaText: { color: C.muted, fontSize: 15, flexShrink: 1 },
  divider: { height: 1, backgroundColor: C.border, marginVertical: 14 },
  lineItem: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, paddingVertical: 4 },
  lineLabel: { color: C.muted, fontSize: 15, flexShrink: 1 },
  lineValue: { color: C.text, fontSize: 15, fontWeight: "600" },
  lineStrong: { color: C.text, fontSize: 17, fontWeight: "800" },
  status: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderRadius: Design.radius.control,
    borderWidth: 1,
    padding: 16,
    marginTop: 14,
  },
  statusInfo: { backgroundColor: C.primarySoft, borderColor: "#CFE0FF" },
  statusDanger: { backgroundColor: C.dangerSoft, borderColor: "#FECDCA" },
  statusCopy: { flex: 1 },
  statusTitle: { color: C.text, fontSize: 15, fontWeight: "700" },
  statusText: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  inlineButton: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", marginTop: 4 },
  inlineButtonText: { color: C.primaryDark, fontSize: 15, fontWeight: "700" },
  method: {
    flexDirection: "row",
    gap: 14,
    alignItems: "flex-start",
    marginTop: 14,
    padding: 16,
    borderRadius: Design.radius.control,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  methodIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.primarySoft, alignItems: "center", justifyContent: "center" },
  methodTitle: { color: C.text, fontSize: 15, fontWeight: "700" },
  methodText: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  release: { marginTop: 18 },
  releaseText: { color: C.text, fontSize: 15, lineHeight: 22, textAlign: "center" },
  releaseActions: { flexDirection: "row", gap: 10, marginTop: 12 },
  textButton: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 10, paddingHorizontal: 12 },
  textButtonText: { color: C.primaryDark, fontSize: 15, fontWeight: "600" },
  reference: { color: C.muted, fontSize: 13, textAlign: "center", marginTop: 16 },
  payBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: C.surface,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  payBarLabel: { color: C.muted, fontSize: 13, fontWeight: "600" },
  payBarTotal: { color: C.navy, fontSize: 24, fontWeight: "800", letterSpacing: -0.4 },
  primary: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  payButton: { flex: 1 },
  primaryDisabled: { backgroundColor: "#9DBDF8" },
  primaryText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  secondary: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryDanger: { borderColor: "#FECDCA" },
  secondaryText: { color: C.text, fontSize: 15, fontWeight: "600" },
  successPage: { flexGrow: 1, paddingHorizontal: 24, paddingVertical: 32, alignItems: "center", justifyContent: "center", width: "100%", maxWidth: 600, alignSelf: "center" },
  successMark: { color: C.success, fontSize: 30, fontWeight: "700" },
  successTitle: { color: C.text, fontSize: 26, fontWeight: "800", letterSpacing: -0.4, marginTop: 12 },
});
