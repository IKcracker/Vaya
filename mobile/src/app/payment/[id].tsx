import { AppIcon } from "@/components/app-icon";
import { Badge, Button, ScreenHeader, type BadgeTone } from "@/components/ui/kit";
import { enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import {
  cancelPassengerBooking,
  fetchPassengerBooking,
  initializePassengerPayment,
  PassengerBookingDetail,
  verifyPassengerPayment,
} from "@/lib/auth";
import { formatRand } from "@/lib/money";
import { canReleaseReservation, isPaymentClosed } from "@/lib/trip-state";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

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
  const styles = useStyles();
  const C = useColors();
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
          <Text style={styles.loadingText}>Loading your booking…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centerState}>
          <Animated.View entering={enter(0)} style={styles.stateCard}>
            <View style={styles.stateIcon}>
              <AppIcon name="wallet" size={24} color={C.primary} />
            </View>
            <Text style={styles.stateTitle}>Sign in to pay</Text>
            <Text style={styles.stateText}>
              Sign in to the account you booked with to pay for this trip.
            </Text>
            <Button
              label="Sign in"
              arrow
              onPress={() =>
                router.push({
                  pathname: "/auth",
                  params: { next: `/payment/${encodeURIComponent(bookingId)}` },
                })
              }
              style={styles.stateButton}
            />
          </Animated.View>
        </View>
      </SafeAreaView>
    );
  }

  if (!booking) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centerState}>
          <Animated.View entering={enter(0)} style={styles.stateCard}>
            <View style={styles.stateIcon}>
              <AppIcon name="ticket" size={24} color={C.primary} />
            </View>
            <Text style={styles.stateTitle}>We couldn&apos;t load this booking</Text>
            <Text style={styles.stateText}>{loadError || "Please try again."}</Text>
            <Button
              label="Try again"
              variant="outline"
              onPress={() => setRetryVersion((value) => value + 1)}
              style={styles.stateButton}
            />
            <TextLink label="Back to my trips" onPress={() => router.replace("/trips")} />
          </Animated.View>
        </View>
      </SafeAreaView>
    );
  }

  const departure = formatDeparture(booking.trip.departureAt);
  const perSeat = formatRand(Math.round(booking.amountCents / Math.max(1, booking.seats)));
  const seatsLabel = `${booking.seats} ${booking.seats === 1 ? "seat" : "seats"}`;

  // The trip has left, or the time to pay ran out: the server refuses the payment, so it is not offered.
  const lapsed = isPaymentClosed({
    bookingStatus: booking.status,
    paymentStatus: booking.paymentStatus,
    tripStatus: booking.trip.status,
    departureAt: booking.trip.departureAt,
    holdExpiresAt: booking.holdExpiresAt,
    rank: booking.rank,
  }, now);

  if (booking.status === "Cancelled" || (booking.status === "Completed" && !paid) || lapsed) {
    const cancelled = booking.status === "Cancelled";
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centerState}>
          <Animated.View entering={enter(0)} style={styles.stateCard}>
            <View style={[styles.stateIcon, styles.stateIconMuted]}>
              <AppIcon name="ticket" color={C.muted} size={24} />
            </View>
            <Text style={styles.stateTitle}>
              {cancelled ? "Booking cancelled" : booking.status === "Completed" ? "This trip has ended" : "This booking has closed"}
            </Text>
            <Text style={styles.stateText}>
              {paid
                ? "This trip was cancelled after you paid. Contact Vaya support and we'll help with your refund."
                : cancelled
                  ? `Your seats on ${booking.trip.route} were released. You weren't charged.`
                  : booking.status === "Completed"
                    ? "This reservation closed before it was paid, so it can no longer be paid."
                    : `Your seats on ${booking.trip.route} were not paid for in time, so there is nothing to pay. You weren't charged.`}
            </Text>
            {paid ? (
              <Button label="Contact support" arrow onPress={() => router.push("/help-support")} style={styles.stateButton} />
            ) : (
              <Button label="Find another ride" icon="search" arrow onPress={() => router.push("/search")} style={styles.stateButton} />
            )}
            <TextLink label="Back to my trips" onPress={() => router.replace("/trips")} />
          </Animated.View>
        </View>
      </SafeAreaView>
    );
  }

  if (paid) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.successPage} showsVerticalScrollIndicator={false}>
          <Animated.View entering={enter(0)} style={styles.successHalo}>
            <View style={styles.successIcon}>
              <AppIcon name="check" size={30} color={C.surface} />
            </View>
          </Animated.View>
          <Animated.View entering={enter(1)} style={styles.successCopy}>
            <Text style={styles.successTitle} accessibilityRole="header">You&apos;re booked</Text>
            <Text style={styles.successText}>
              Payment received. Your {seatsLabel} on this trip {booking.seats === 1 ? "is" : "are"} confirmed.
            </Text>
          </Animated.View>

          <Animated.View entering={enter(2)} style={styles.stretch}>
            <ReceiptCard
              status="Paid"
              tone="success"
              caption="Amount paid"
              amount={booking.amount}
              route={booking.trip.route}
              departure={departure}
            >
              <LineItem label={`${seatsLabel} × ${perSeat}`} value={booking.amount} />
              <View style={styles.divider} />
              <LineItem label="Total paid" value={booking.amount} strong />
            </ReceiptCard>
            <Text style={styles.reference}>Booking {booking.id}</Text>
          </Animated.View>

          <Animated.View entering={enter(3)} style={styles.stretch}>
            <Button
              label="View my trip"
              arrow
              onPress={() =>
                // A rank taxi seat has a boarding ticket; a ride with a driver is followed live.
                booking.rank
                  ? router.replace({ pathname: "/ticket/[id]", params: { id: booking.id } })
                  : router.replace({ pathname: "/trip-progress/[id]", params: { id: booking.trip.id } })
              }
              style={styles.successButton}
            />
            <TextLink label="All my trips" onPress={() => router.replace("/trips")} />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const disabled = initializing || releasing;
  // The pay button gets `loading={initializing}`, which also disables it, so
  // it stays inactive for exactly `disabled || watching` as before.
  const showWaiting = Boolean(pendingReference) && !watching && !notice;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <ScreenHeader title="Checkout" fallback="/trips" />
      </View>

      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <Animated.View entering={enter(0)}>
          <ReceiptCard
            status="Due"
            tone="warning"
            caption="Amount due"
            amount={booking.amount}
            route={booking.trip.route}
            departure={departure}
            note={
              <View style={styles.reserved}>
                <View style={styles.reservedIcon}>
                  <AppIcon name="clock" size={15} color={C.primary} />
                </View>
                <Text style={styles.reservedText}>
                  Your seats are reserved. Pay to confirm your booking.
                </Text>
              </View>
            }
          >
            <LineItem label={`${seatsLabel} × ${perSeat}`} value={booking.amount} />
            <View style={styles.divider} />
            <LineItem label="Total" value={booking.amount} strong />
          </ReceiptCard>
        </Animated.View>

        {watching ? (
          <StatusCard
            tone="info"
            live
            icon={<ActivityIndicator color={C.primary} />}
            title="Confirming your payment…"
            text="This usually takes a few seconds."
          />
        ) : notice ? (
          <StatusCard
            tone={notice.tone}
            live
            icon={notice.tone === "danger" ? <AlertIcon /> : <AppIcon name="clock" size={18} color={C.primaryDark} />}
            title={notice.title}
            text={notice.text}
          >
            {pendingReference && notice.tone === "info" ? (
              <InlineLink label="Check again" onPress={() => void watchPayment(pendingReference)} />
            ) : null}
          </StatusCard>
        ) : showWaiting && pendingReference ? (
          <StatusCard
            tone="info"
            icon={<AppIcon name="wallet" size={18} color={C.primaryDark} />}
            title="Already paid?"
            text="If you finished paying on PayFast, check for confirmation instead of paying again."
          >
            <InlineLink label="Check payment status" onPress={() => void watchPayment(pendingReference)} />
          </StatusCard>
        ) : null}

        {error ? (
          <StatusCard tone="danger" live icon={<AlertIcon />} title="Something went wrong" text={error} />
        ) : null}

        <Animated.View entering={enter(1)} style={styles.trust}>
          <View style={styles.trustIcon}>
            <AppIcon name="lock" size={18} color={C.success} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.trustTitle}>Pay securely with PayFast</Text>
            <Text style={styles.trustText}>
              Card, Instant EFT and other South African payment methods. You&apos;ll pay on PayFast&apos;s secure page; Vaya never sees your card details.
            </Text>
          </View>
          <AppIcon name="shield" size={18} color={C.primary} />
        </Animated.View>

        <Animated.View entering={enter(2)}>
          {canReleaseReservation(booking, now) ? (
            <View style={styles.release}>
              {confirmRelease ? (
                <View style={styles.releaseCard}>
                  <Text style={styles.releaseText}>
                    Release your {seatsLabel}? Other passengers will be able to book {booking.seats === 1 ? "it" : "them"}.
                  </Text>
                  <View style={styles.releaseActions}>
                    <Button
                      label="Keep seats"
                      variant="outline"
                      disabled={releasing}
                      onPress={() => setConfirmRelease(false)}
                      style={styles.releaseButton}
                    />
                    <Button
                      label="Release seats"
                      variant="danger"
                      loading={releasing}
                      onPress={() => void releaseReservation()}
                      style={styles.releaseButton}
                    />
                  </View>
                </View>
              ) : (
                <TextLink label="Plans changed? Release my seats" disabled={disabled} onPress={() => setConfirmRelease(true)} />
              )}
            </View>
          ) : (
            <TextLink label="Need help with this booking?" onPress={() => router.push("/help-support")} />
          )}

          <Text style={styles.reference}>Booking {booking.id}</Text>
        </Animated.View>
      </ScrollView>

      <View style={[styles.payBar, { paddingBottom: Math.max(insets.bottom, 12) + 4 }]}>
        <View style={styles.payBarInner}>
          <View>
            <Text style={styles.payBarLabel}>Total</Text>
            <Text style={styles.payBarTotal}>{booking.amount}</Text>
          </View>
          <Button
            label="Pay with PayFast"
            icon="lock"
            accessibilityLabel={`Pay ${booking.amount} with PayFast`}
            loading={initializing}
            disabled={releasing || watching}
            onPress={() => void startCheckout()}
            style={styles.payButton}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

/**
 * The booking as a receipt: the amount is the hero number, then the trip, and
 * the line items below a perforated tear line.
 */
function ReceiptCard({ status, tone, caption, amount, route, departure, note, children }: {
  status: string;
  tone: BadgeTone;
  caption: string;
  amount: string;
  route: string;
  departure: string;
  note?: ReactNode;
  children: ReactNode;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={styles.receipt}>
      <View style={styles.receiptGlow} pointerEvents="none" />
      <View style={styles.receiptTop}>
        <View style={styles.receiptHead}>
          <View style={styles.receiptEyebrow}>
            <View style={styles.receiptIcon}>
              <AppIcon name="ticket" color={C.primary} size={15} />
            </View>
            <Text style={styles.receiptLabel}>YOUR TRIP</Text>
          </View>
          <Badge label={status} tone={tone} />
        </View>
        <Text style={styles.amountCaption}>{caption}</Text>
        <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit>
          {amount}
        </Text>
        <Text style={styles.receiptRoute}>{route}</Text>
        <View style={styles.receiptDateRow}>
          <AppIcon name="calendar" color={C.muted} size={14} />
          <Text style={styles.receiptDate}>{departure}</Text>
        </View>
        {note}
      </View>
      <View style={styles.perforation} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View style={[styles.notch, styles.notchLeft]} />
        <View style={styles.dashes} />
        <View style={[styles.notch, styles.notchRight]} />
      </View>
      <View style={styles.receiptBottom}>{children}</View>
    </View>
  );
}

function LineItem({ label, value, strong = false }: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  const styles = useStyles();
  return (
    <View style={styles.lineItem}>
      <Text style={[styles.lineLabel, strong && styles.lineLabelStrong]}>{label}</Text>
      <Text style={[styles.lineValue, strong && styles.lineValueStrong]}>{value}</Text>
    </View>
  );
}

/** Tinted notice for payment progress, PayFast results and errors. */
function StatusCard({ tone, icon, title, text, live = false, children }: {
  tone: "info" | "danger";
  icon: ReactNode;
  title: string;
  text: string;
  live?: boolean;
  children?: ReactNode;
}) {
  const styles = useStyles();
  const danger = tone === "danger";
  return (
    <Animated.View
      entering={enter(1)}
      style={[styles.status, danger ? styles.statusDanger : styles.statusInfo]}
      accessibilityLiveRegion={live ? "polite" : undefined}
    >
      <View style={styles.statusIcon}>{icon}</View>
      <View style={styles.flex}>
        <Text style={[styles.statusTitle, danger && styles.statusTitleDanger]}>{title}</Text>
        <Text style={styles.statusText}>{text}</Text>
        {children}
      </View>
    </Animated.View>
  );
}

function AlertIcon() {
  const C = useColors();
  return <AppIcon name="alert" color={C.danger} size={20} />;
}

/** Accent text action with an arrow, used inside status notices. */
function InlineLink({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.inlineLink, pressed && styles.pressed]}
    >
      <Text style={styles.linkText}>{label}</Text>
      <AppIcon name="arrow" size={16} color={C.primary} />
    </Pressable>
  );
}

/** Centred accent text button for secondary actions. */
function TextLink({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.textLink, disabled && styles.textLinkDisabled, pressed && styles.pressed]}
    >
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  stretch: { alignSelf: "stretch" },
  pressed: { opacity: 0.75 },
  header: { ...Design.page, paddingTop: 4, paddingBottom: 4 },
  page: { ...Design.page, paddingTop: 10, paddingBottom: 32 },

  // Full-screen states
  centerState: { flex: 1, paddingHorizontal: 20, alignItems: "center", justifyContent: "center" },
  loadingText: { color: C.muted, fontSize: 14, marginTop: 12 },
  stateCard: {
    width: "100%",
    maxWidth: 440,
    alignItems: "center",
    padding: 24,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  stateIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.limeSoft, alignItems: "center", justifyContent: "center" },
  stateIconMuted: { backgroundColor: C.field },
  stateTitle: { color: C.text, fontSize: 20, fontWeight: "800", letterSpacing: -0.5, marginTop: 16, textAlign: "center" },
  stateText: { color: C.muted, fontSize: 14, lineHeight: 21, textAlign: "center", marginTop: 8, maxWidth: 320 },
  stateButton: { alignSelf: "stretch", marginTop: 22 },

  // Receipt card
  receipt: {
    alignSelf: "stretch",
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  receiptGlow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 220,
    backgroundImage: `radial-gradient(circle at 100% 0%, rgba(212, 255, 58, ${t.dark ? 0.22 : 0.14}) 0%, rgba(212, 255, 58, 0) 62%)`,
  },
  receiptTop: { padding: 20, paddingBottom: 18 },
  receiptHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  receiptEyebrow: { flexDirection: "row", alignItems: "center", gap: 9 },
  receiptIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: C.limeSoft, alignItems: "center", justifyContent: "center" },
  receiptLabel: { color: C.muted, fontSize: 12, fontWeight: "800", letterSpacing: 1.2 },
  amountCaption: { color: C.muted, fontSize: 13, fontWeight: "600", marginTop: 22 },
  amount: {
    color: C.text,
    fontSize: 48,
    lineHeight: 56,
    fontWeight: "800",
    letterSpacing: -1.8,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  receiptRoute: { color: C.text, fontSize: 16, lineHeight: 22, fontWeight: "700", letterSpacing: -0.2, marginTop: 10 },
  receiptDateRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 6 },
  receiptDate: { color: C.muted, fontSize: 13, flexShrink: 1 },
  perforation: { flexDirection: "row", alignItems: "center", height: 22 },
  notch: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.background, borderWidth: 1, borderColor: C.border },
  notchLeft: { marginLeft: -12 },
  notchRight: { marginRight: -12 },
  dashes: { flex: 1, height: 0, borderTopWidth: 1.5, borderStyle: "dashed", borderColor: C.border, marginHorizontal: 6 },
  receiptBottom: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18 },
  reserved: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 16,
    padding: 10,
    paddingRight: 14,
    borderRadius: 16,
    backgroundColor: C.limeSoft,
  },
  reservedIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: C.surface, alignItems: "center", justifyContent: "center" },
  reservedText: { flex: 1, color: C.text, fontSize: 13.5, lineHeight: 19, fontWeight: "600" },

  // Line items
  lineItem: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, paddingVertical: 6 },
  lineLabel: { color: C.muted, fontSize: 14, flexShrink: 1 },
  lineLabelStrong: { color: C.text, fontSize: 16, fontWeight: "800" },
  lineValue: { color: C.text, fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  lineValueStrong: { fontSize: 22, fontWeight: "800", letterSpacing: -0.6 },
  divider: { height: 1, backgroundColor: C.divider, marginVertical: 8 },

  // Status notices
  status: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderRadius: 22, padding: 16, marginTop: 16 },
  statusInfo: { backgroundColor: C.limeSoft },
  statusDanger: { backgroundColor: C.dangerSoft },
  statusIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: C.surface, alignItems: "center", justifyContent: "center" },
  statusTitle: { color: C.text, fontSize: 15, fontWeight: "800", marginTop: 1 },
  statusTitleDanger: { color: C.danger },
  statusText: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  inlineLink: { alignSelf: "flex-start", minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  linkText: { color: C.primary, fontSize: 14, fontWeight: "700", textAlign: "center" },

  // Security note
  trust: {
    flexDirection: "row",
    gap: 14,
    alignItems: "flex-start",
    marginTop: 16,
    padding: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  trustIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: C.successSoft, alignItems: "center", justifyContent: "center" },
  trustTitle: { color: C.text, fontSize: 15, fontWeight: "700", marginTop: 1 },
  trustText: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },

  // Release / help
  release: { marginTop: 12 },
  releaseCard: {
    marginTop: 6,
    padding: 18,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  releaseText: { color: C.text, fontSize: 15, lineHeight: 22, textAlign: "center" },
  releaseActions: { flexDirection: "row", gap: 10, marginTop: 14 },
  releaseButton: { flex: 1, paddingHorizontal: 14 },
  textLink: { minHeight: 44, alignItems: "center", justifyContent: "center", alignSelf: "center", marginTop: 10, paddingHorizontal: 12 },
  textLinkDisabled: { opacity: 0.45 },
  reference: { color: C.muted, fontSize: 12, textAlign: "center", marginTop: 14, fontVariant: ["tabular-nums"] },

  // Sticky pay bar
  payBar: {
    paddingTop: 12,
    backgroundColor: C.surface,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  payBarInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 20,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  payBarLabel: { color: C.muted, fontSize: 12, fontWeight: "600" },
  payBarTotal: { color: C.text, fontSize: 22, fontWeight: "800", letterSpacing: -0.6, fontVariant: ["tabular-nums"] },
  payButton: { flex: 1 },

  // Paid
  successPage: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingVertical: 32,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  successHalo: { width: 96, height: 96, borderRadius: 48, backgroundColor: C.successSoft, alignItems: "center", justifyContent: "center" },
  successIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.success, alignItems: "center", justifyContent: "center" },
  successCopy: { alignItems: "center" },
  successTitle: { color: C.text, fontSize: 30, lineHeight: 36, fontWeight: "800", letterSpacing: -1, marginTop: 18, textAlign: "center" },
  successText: { color: C.muted, fontSize: 15, lineHeight: 22, textAlign: "center", marginTop: 8, maxWidth: 320, marginBottom: 24 },
  successButton: { alignSelf: "stretch", marginTop: 24 },
}));
