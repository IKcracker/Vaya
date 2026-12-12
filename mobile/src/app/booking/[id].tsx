import { useTripOwnership } from "@/hooks/use-trip-ownership";
import { useTravelMode } from "@/providers/travel-mode-provider";
import { RetryButton } from "@/components/retry-button";
import { AppIcon, type AppIconName } from "@/components/app-icon";
import { DriverAvatar } from "@/components/journey-card";
import {
  Button,
  RouteDot,
  RouteLine,
  ScreenHeader,
} from "@/components/ui/kit";
import { Skeleton, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { createAuthenticatedBooking } from "@/lib/auth";
import { API_URL, getTrip, PublicTrip } from "@/lib/api";
import { parseSeatCount } from "@/lib/trip-state";
import { formatTime } from "@/lib/trip-format";
import { formatRand } from "@/lib/money";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

type CreatedBooking = {
  id: string;
  status: string;
  paymentStatus: string;
  paymentMethod?: string;
  seats: number;
  amount: string;
  /** Taxi seats: pay by (online) or be checked in by (cash) this time. */
  holdExpiresAt?: string;
  trip: { id: string; route: string; departureAt: string };
};

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((v) => v[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
function formatDeparture(value: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function BookingScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; seats?: string }>();
  const tripId = typeof params.id === "string" ? params.id : "";
  const seats = parseSeatCount(params.seats);
  const ownership = useTripOwnership(tripId);
  const { mode, setMode, loading: modeLoading } = useTravelMode();
  const { loading, session, passenger, refresh } = usePassengerAuth();
  const [submitting, setSubmitting] = useState(false);
  const [booking, setBooking] = useState<CreatedBooking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trip, setTrip] = useState<PublicTrip | null>(null);
  const [tripLoading, setTripLoading] = useState(true);
  const [tripError, setTripError] = useState<string | null>(null);
  const [retryVersion, setRetryVersion] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  // Rank taxis only: pay in the app now, or in cash to the marshal when boarding.
  const [payAt, setPayAt] = useState<"online" | "cash">("online");
  const submission = useRef(false);
  useFocusEffect(useCallback(() => {
    if (!tripId || booking) { setTripLoading(false); return; }
    let active = true;
    setTripLoading(true);
    setNow(Date.now());
    setTripError(null);
    getTrip(tripId).then((response) => {
      if (active) setTrip(response.trip);
    }).catch((reason: unknown) => {
      if (active) setTripError(reason instanceof Error ? reason.message : "Unable to load ride details");
    }).finally(() => { if (active) setTripLoading(false); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Explicit retry reloads the quote.
  }, [tripId, booking, retryVersion]));
  const available = Boolean(trip && seats !== null && trip.availableSeats >= seats &&
    ["Scheduled", "On schedule", "Boarding", "Full"].includes(trip.status) &&
    // A rank taxi waits until it is full, so it stays bookable past its estimated time.
    (trip.rank ? !trip.rank.departedAt : new Date(trip.departureAt).getTime() > now));
  const rank = trip?.rank ?? null;
  // Unpaid seats keep paying passengers out, so a cash reservation can only hold a few.
  const cashMaxSeats = rank?.cashMaxSeats ?? 4;
  const cashAllowed = seats === null || seats <= cashMaxSeats;
  const cash = Boolean(rank) && payAt === "cash" && cashAllowed;
  const feeCents = rank && !cash && seats !== null ? rank.bookingFeeCents * seats : 0;
  const total = trip && seats !== null ? formatRand(trip.fareCents * seats + feeCents) : "—";

  async function confirmBooking() {
    if (
      !session ||
      !passenger ||
      !tripId ||
      submission.current ||
      !trip || seats === null || !available || tripLoading || tripError ||
      modeLoading || booking ||
      !ownership.checked ||
      ownership.owned ||
      mode !== "passenger"
    )
      return;
    submission.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const r = await createAuthenticatedBooking(session, {
        tripId,
        seats,
        expectedFareCents: trip.fareCents,
        ...(rank ? { paymentMethod: payAt } : {}),
      });
      setBooking(r.booking);
      void refresh().catch(() => {});
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to create booking",
      );
    } finally {
      submission.current = false;
      setSubmitting(false);
    }
  }

  if (loading || modeLoading)
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
        </View>
      </SafeAreaView>
    );
  if (!session)
    return (
      <GateState
        icon="profile"
        title="Sign in to book"
        text="Use your Vaya account to reserve seats and keep your trips together."
        action="Sign In"
        onPress={() =>
          router.push({
            pathname: "/auth",
            params: {
              next: `/booking/${encodeURIComponent(tripId)}?seats=${seats}`,
            },
          })
        }
      />
    );
  if (ownership.owned || mode === "driver")
    return (
      <GateState
        icon="car"
        title={ownership.owned ? "This is your ride" : "You’re in driver mode"}
        text={
          ownership.owned
            ? "Drivers manage their own rides. You cannot reserve a passenger seat on this trip."
            : "Switch to passenger mode to book a ride with another driver."
        }
        action={ownership.owned ? "Manage your ride" : "Switch to passenger"}
        onPress={() => {
          if (ownership.owned) {
            setMode("driver");
            router.replace({
              pathname: "/driver-trip/[id]",
              params: { id: tripId },
            });
          } else {
            setMode("passenger");
          }
        }}
      />
    );
  if (!passenger)
    return (
      <GateState
        icon="profile"
        title="Complete your profile"
        text="A passenger profile is required before booking."
        action="Open Profile"
        onPress={() => router.replace("/profile")}
      />
    );

  const reservedForCash = booking?.paymentMethod === "Cash";
  if (booking)
    return (
      <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.successPage}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={enter(0)} style={styles.successHalo}>
            <View style={styles.successIcon}>
              <AppIcon name="check" size={32} color={C.onLime} />
            </View>
          </Animated.View>
          <Animated.View entering={enter(1)}>
            <Text style={styles.successTitle} accessibilityRole="header">
              Seats reserved
            </Text>
            <Text style={styles.successText}>
              {reservedForCash
                ? "Pay " +
                  booking.amount +
                  " in cash to the marshal" +
                  (rank ? " at " + rank.name : "") +
                  " when you board. " +
                  (booking.holdExpiresAt
                    ? "Be checked in by " + formatTime(booking.holdExpiresAt) + ". After that your seat is given to someone else."
                    : "Be there early: an unpaid seat can be given away when the taxi is ready to leave.")
                : booking.holdExpiresAt
                  ? "Your seat is held until " + formatTime(booking.holdExpiresAt) + ". Pay before then to keep it."
                  : "Your seat is reserved and waiting for payment."}
            </Text>
          </Animated.View>
          <Animated.View entering={enter(2)} style={styles.ticket}>
            <View style={styles.ticketTop}>
              <View style={styles.ticketEyebrow}>
                <AppIcon name="ticket" size={15} color={C.lime} />
                <Text style={styles.ticketLabel}>Route</Text>
              </View>
              <Text style={styles.ticketRoute}>{booking.trip.route}</Text>
            </View>
            <Perforation />
            <View style={styles.ticketBottom}>
              {rank ? <TicketRow label="Booking code" value={booking.id} /> : null}
              <TicketRow label="Seats" value={String(booking.seats)} />
              <TicketRow label="Payment" value={booking.paymentStatus} pill />
              <View style={styles.ticketDivider} />
              <View style={styles.ticketTotalRow}>
                <Text style={styles.ticketRowLabel}>Amount</Text>
                <Text style={styles.ticketTotal}>{booking.amount}</Text>
              </View>
            </View>
          </Animated.View>
        </ScrollView>
        <StickyFooter>
          {reservedForCash ? (
            <Button
              label="Show my ticket"
              arrow
              onPress={() =>
                router.replace({
                  pathname: "/ticket/[id]",
                  params: { id: booking.id },
                })
              }
            />
          ) : (
            <Button
              label={"Pay Now · " + booking.amount}
              arrow
              onPress={() =>
                router.replace({
                  pathname: "/payment/[id]",
                  params: { id: booking.id },
                })
              }
            />
          )}
          <Button
            label="View My Trips"
            variant="outline"
            onPress={() => router.replace("/trips")}
          />
        </StickyFooter>
      </SafeAreaView>
    );

  const blocked =
    !tripId ||
    !ownership.checked ||
    tripLoading ||
    Boolean(tripError) ||
    !available;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader onBack={() => router.back()} />
        <Animated.View entering={enter(0)}>
          <Text style={styles.title} accessibilityRole="header">
            Booking
          </Text>
        </Animated.View>

        {trip ? (
          <Animated.View entering={enter(1)} style={styles.ticket}>
            <View style={styles.ticketTop}>
              <View style={styles.ticketHead}>
                <View style={styles.ticketDate}>
                  <AppIcon name="clock" size={15} color={C.onInkMuted} />
                  <Text style={styles.ticketDateText} numberOfLines={1}>
                    {(rank ? "About " : "") + formatDeparture(trip.departureAt)}
                  </Text>
                </View>
                <View style={styles.ticketPill}>
                  <Text style={styles.ticketPillText}>
                    {cash ? "Pay at rank" : "Awaiting payment"}
                  </Text>
                </View>
              </View>
              <View style={styles.ticketRouteBox}>
                <View style={styles.ticketStop}>
                  <View style={styles.ticketMarker}>
                    <RouteDot kind="origin" onInk />
                  </View>
                  <Text style={styles.ticketCity} numberOfLines={1}>
                    {trip.from}
                  </Text>
                </View>
                <View style={styles.ticketLine}>
                  <RouteLine height={18} onInk />
                </View>
                <View style={styles.ticketStop}>
                  <View style={styles.ticketMarker}>
                    <RouteDot kind="destination" onInk />
                  </View>
                  <Text style={styles.ticketCity} numberOfLines={1}>
                    {trip.to}
                  </Text>
                </View>
              </View>
            </View>
            <Perforation />
            <View style={styles.ticketBottom}>
              <View style={styles.ticketPeople}>
                <DriverAvatar
                  name={rank ? rank.association : trip.driver.name}
                  photo={trip.driver.profileImageUrl ? { uri: API_URL + trip.driver.profileImageUrl } : null}
                  size={42}
                  dark
                />
                <View style={styles.flex}>
                  <Text style={styles.driverName} numberOfLines={1}>
                    {rank ? rank.name : trip.driver.name}
                  </Text>
                  <Text style={styles.ticketMeta} numberOfLines={1}>
                    {rank ? "Taxi · " + rank.association : "Driver"}
                  </Text>
                </View>
                {!rank && trip.driver.verified ? (
                  <AppIcon name="verified" size={20} color={C.lime} />
                ) : null}
              </View>
            </View>
          </Animated.View>
        ) : null}

        {tripLoading ? (
          trip ? (
            <View style={[styles.stateCard, styles.spaced]}>
              <ActivityIndicator color={C.primary} />
            </View>
          ) : (
            <View accessible accessibilityLabel="Loading ride details" style={styles.skeletonTicket}>
              <Skeleton style={styles.skeletonDate} />
              <Skeleton style={[styles.skeletonCity, styles.skeletonCityFirst]} />
              <Skeleton style={styles.skeletonCity} />
              <View style={styles.skeletonPeople}>
                <Skeleton style={styles.skeletonAvatar} />
                <Skeleton style={styles.skeletonName} />
              </View>
            </View>
          )
        ) : tripError ? (
          <View style={[styles.alert, trip && styles.spaced]}>
            <View style={styles.alertHead}>
              <AppIcon name="alert" size={18} color={C.danger} />
              <Text style={[styles.alertText, styles.flex]}>{tripError}</Text>
            </View>
            <RetryButton onPress={() => setRetryVersion((value) => value + 1)} />
          </View>
        ) : !available ? (
          <View style={[styles.alert, trip && styles.spaced]}>
            <View style={styles.alertHead}>
              <AppIcon name="alert" size={18} color={C.danger} />
              <Text style={[styles.alertText, styles.flex]}>
                {seats === null
                  ? "Choose between 1 and 8 seats."
                  : "This ride is no longer available for the requested seats."}
              </Text>
            </View>
            <Button
              label="Find another ride"
              variant="outline"
              onPress={() => router.replace("/search")}
              style={styles.alertButton}
            />
          </View>
        ) : null}

        <Animated.View entering={enter(2)}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            Passenger
          </Text>
          <View style={[styles.card, styles.passenger]}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials(passenger.name)}</Text>
            </View>
            <View style={styles.flex}>
              <Text style={styles.name} numberOfLines={1}>
                {passenger.name}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                {passenger.email}
              </Text>
              {passenger.city ? (
                <Text style={styles.meta} numberOfLines={1}>
                  {passenger.city}
                </Text>
              ) : null}
            </View>
            <View style={styles.shieldTile}>
              <AppIcon name="shield" size={18} color={C.primary} />
            </View>
          </View>
        </Animated.View>

        {rank ? (
          <Animated.View entering={enter(3)}>
            <Text style={styles.sectionTitle} accessibilityRole="header">
              How will you pay?
            </Text>
            <View accessibilityRole="radiogroup" style={styles.payOptions}>
              <PayOption
                icon="card"
                title="Pay online now"
                text={
                  "Your seat is guaranteed once you pay. You get " +
                  (rank.payWithinMinutes ?? 15) +
                  " minutes to pay." +
                  (rank.bookingFeeCents > 0 ? " " + rank.bookingFee + " booking fee per seat." : "")
                }
                selected={!cash}
                onPress={() => setPayAt("online")}
              />
              <PayOption
                icon="cash"
                title="Pay cash at the rank"
                text={
                  !cashAllowed
                    ? "For up to " + cashMaxSeats + " seats. Pay online to book a bigger group."
                    : "No booking fee. " +
                      (rank.cashCheckInBy
                        ? "Be checked in at the rank by " + formatTime(rank.cashCheckInBy) + ", or your seat is given to someone else."
                        : "Be there early: an unpaid seat can be given away when the taxi is ready to leave.")
                }
                selected={cash}
                disabled={!cashAllowed}
                onPress={() => setPayAt("cash")}
              />
            </View>
          </Animated.View>
        ) : null}

        <Animated.View entering={enter(3)}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            Booking summary
          </Text>
          <View style={styles.card}>
            {trip ? <ReceiptRow label="Fare per seat" value={trip.fare} /> : null}
            <ReceiptRow label="Seats" value={seats === null ? "—" : String(seats)} />
            {feeCents > 0 ? (
              <ReceiptRow label="Booking fee" value={formatRand(feeCents)} />
            ) : null}
            <View style={styles.receiptDivider} />
            <View style={styles.receiptTotal}>
              <Text style={styles.receiptTotalLabel}>
                {cash ? "Pay at the rank" : "Total due"}
              </Text>
              <Text style={styles.receiptTotalValue}>{total}</Text>
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={enter(4)} style={styles.notice}>
          <View style={styles.noticeIcon}>
            <AppIcon name="ticket" size={17} color={C.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.noticeTitle}>Seat availability is rechecked</Text>
            <Text style={styles.noticeText}>
              Vaya confirms the booking only if your requested seats are still
              available.
            </Text>
          </View>
        </Animated.View>
      </ScrollView>

      <StickyFooter>
        {ownership.error ? (
          <View style={styles.alert}>
            <Text style={styles.alertText}>{ownership.error}</Text>
            <RetryButton onPress={ownership.retry} />
          </View>
        ) : null}
        {error ? (
          <View style={styles.alert}>
            <Text style={styles.alertText}>{error}</Text>
            <Text style={[styles.alertText, styles.alertHint]}>
              If your connection was interrupted, check My Trips before reserving again.
            </Text>
            <View style={styles.alertActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.replace("/trips")}
                style={({ pressed }) => [styles.alertLink, pressed && styles.pressed]}
              >
                <Text style={styles.alertLinkText}>Check My Trips</Text>
              </Pressable>
              <RetryButton onPress={() => { setError(null); setRetryVersion((value) => value + 1); }} />
            </View>
          </View>
        ) : null}
        <View style={styles.footerRow}>
          <View style={styles.footerTotal}>
            <Text style={styles.footerTotalLabel}>{cash ? "Pay at rank" : "Total due"}</Text>
            <Text style={styles.footerTotalValue} numberOfLines={1}>
              {total}
            </Text>
          </View>
          <Button
            label={!ownership.checked ? "Checking ride…" : cash ? "Reserve Seat" : "Confirm Booking"}
            arrow
            loading={submitting}
            disabled={blocked}
            onPress={() => void confirmBooking()}
            style={styles.flex}
          />
        </View>
      </StickyFooter>
    </SafeAreaView>
  );
}

function GateState({
  icon,
  title,
  text,
  action,
  onPress,
}: {
  icon: AppIconName;
  title: string;
  text: string;
  action: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.center}>
        <Animated.View entering={enter(0)} style={styles.gateCard}>
          <View style={styles.gateGlow} pointerEvents="none" />
          <View style={styles.gateIcon}>
            <AppIcon name={icon} size={26} color={C.primaryDark} />
          </View>
          <Text style={styles.gateTitle} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.gateText}>{text}</Text>
          <Button label={action} arrow onPress={onPress} style={styles.gateButton} />
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}

/** Action bar pinned under the scroll view, above the home indicator. */
function StickyFooter({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
      <View style={styles.footerInner}>{children}</View>
    </View>
  );
}

/** Ticket tear line: two notches cut into the card with a dashed rule between them. */
function Perforation() {
  const styles = useStyles();
  return (
    <View
      style={styles.perforation}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.notch, styles.notchLeft]} />
      <View style={styles.dashes} />
      <View style={[styles.notch, styles.notchRight]} />
    </View>
  );
}

function TicketRow({
  label,
  value,
  pill = false,
}: {
  label: string;
  value: string;
  pill?: boolean;
}) {
  const styles = useStyles();
  return (
    <View style={styles.ticketRow}>
      <Text style={styles.ticketRowLabel}>{label}</Text>
      {pill ? (
        <View style={styles.ticketPill}>
          <Text style={styles.ticketPillText}>{value}</Text>
        </View>
      ) : (
        <Text style={styles.ticketRowValue}>{value}</Text>
      )}
    </View>
  );
}

/** One of the two ways to pay for a rank taxi seat. */
function PayOption({
  icon,
  title,
  text,
  selected,
  disabled = false,
  onPress,
}: {
  icon: AppIconName;
  title: string;
  text: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={title + ". " + text}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.payOption,
        selected && styles.payOptionSelected,
        disabled && styles.payOptionDisabled,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.payIcon, selected && styles.payIconSelected]}>
        <AppIcon name={icon} size={18} color={selected ? C.onLime : C.text} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.payTitle}>{title}</Text>
        <Text style={styles.payText}>{text}</Text>
      </View>
      <View style={[styles.payRadio, selected && styles.payRadioSelected]}>
        {selected ? <View style={styles.payRadioDot} /> : null}
      </View>
    </Pressable>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.receiptRow}>
      <Text style={styles.receiptLabel}>{label}</Text>
      <Text style={styles.receiptValue}>{value}</Text>
    </View>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  pressed: { opacity: 0.75 },
  page: { ...Design.page, paddingBottom: 28 },
  center: {
    flex: 1,
    justifyContent: "center",
    padding: 20,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  title: {
    color: C.text,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "800",
    letterSpacing: -1.1,
    marginTop: 14,
    marginBottom: 18,
  },
  sectionTitle: {
    color: C.text,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.5,
    marginTop: 28,
    marginBottom: 12,
  },
  spaced: { marginTop: 12 },
  card: {
    padding: 18,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },

  // Sign-in, driver mode and profile gates
  gateCard: {
    alignItems: "center",
    padding: 24,
    paddingTop: 30,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  gateGlow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundImage: `radial-gradient(circle at 50% 0%, rgba(212, 255, 58, ${t.dark ? 0.24 : 0.14}) 0%, rgba(212, 255, 58, 0) 60%)`,
  },
  gateIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  gateTitle: {
    color: C.text,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "800",
    letterSpacing: -0.7,
    textAlign: "center",
  },
  gateText: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 8,
    maxWidth: 290,
  },
  gateButton: { alignSelf: "stretch", marginTop: 24 },

  // Ink ticket (a dark pass in both appearances)
  ticket: {
    borderRadius: 28,
    backgroundColor: C.ink,
    overflow: "hidden",
    borderWidth: t.dark ? 1 : 0,
    borderColor: C.border,
    boxShadow: t.shadow.float,
  },
  ticketTop: { padding: 22, paddingBottom: 18 },
  ticketHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  ticketDate: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flexShrink: 1,
  },
  ticketDateText: { color: C.onInkMuted, fontSize: 13, flexShrink: 1 },
  ticketPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Design.radius.pill,
    backgroundColor: C.inkRaised,
  },
  ticketPillText: { color: C.lime, fontSize: 12, fontWeight: "700" },
  ticketRouteBox: { marginTop: 20 },
  ticketStop: { flexDirection: "row", alignItems: "center", gap: 14 },
  ticketMarker: { width: 14, alignItems: "center" },
  ticketLine: { width: 14 },
  ticketCity: {
    flex: 1,
    color: C.onInk,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  ticketEyebrow: { flexDirection: "row", alignItems: "center", gap: 7 },
  ticketLabel: {
    color: C.onInkMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  ticketRoute: {
    color: C.onInk,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "800",
    letterSpacing: -0.7,
    marginTop: 8,
  },
  perforation: { flexDirection: "row", alignItems: "center" },
  notch: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: C.background,
  },
  notchLeft: { marginLeft: -11 },
  notchRight: { marginRight: -11 },
  dashes: {
    flex: 1,
    height: 0,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: C.inkLine,
    marginHorizontal: 6,
  },
  ticketBottom: { padding: 22, paddingTop: 16 },
  ticketPeople: { flexDirection: "row", alignItems: "center", gap: 12 },
  driverName: { color: C.onInk, fontSize: 15, fontWeight: "700" },
  ticketMeta: { color: C.onInkMuted, fontSize: 12, marginTop: 3 },
  ticketRow: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  ticketRowLabel: { color: C.onInkMuted, fontSize: 13 },
  ticketRowValue: { color: C.onInk, fontSize: 15, fontWeight: "700" },
  ticketDivider: { height: 1, backgroundColor: C.inkLine, marginVertical: 10 },
  ticketTotalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  ticketTotal: {
    color: C.onInk,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.8,
  },

  // Loading skeleton, shaped like the ticket
  skeletonTicket: {
    padding: 22,
    borderRadius: 28,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  skeletonDate: { width: 150, height: 14, borderRadius: 7 },
  skeletonCity: { width: "55%", height: 22, borderRadius: 11, marginTop: 14 },
  skeletonCityFirst: { marginTop: 24 },
  skeletonPeople: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 28 },
  skeletonAvatar: { width: 42, height: 42, borderRadius: 21 },
  skeletonName: { width: 120, height: 14, borderRadius: 7 },

  // Inline alerts and loading
  stateCard: {
    minHeight: 120,
    padding: 20,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  alert: {
    padding: 16,
    borderRadius: 20,
    backgroundColor: C.dangerSoft,
  },
  alertHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  alertText: { color: C.danger, fontSize: 14, lineHeight: 20 },
  alertHint: { marginTop: 4, fontSize: 13, lineHeight: 19 },
  alertButton: { marginTop: 12, minHeight: 48 },
  alertActions: { flexDirection: "row", alignItems: "flex-start", gap: 16 },
  alertLink: { minHeight: 44, justifyContent: "center", marginTop: 12 },
  alertLinkText: { color: C.primary, fontSize: 14, fontWeight: "700" },

  // Passenger
  passenger: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: C.lime,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: C.onLime, fontSize: 16, fontWeight: "800" },
  name: {
    color: C.text,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  meta: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  shieldTile: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },

  // Receipt
  receiptRow: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  receiptLabel: { color: C.muted, fontSize: 14 },
  receiptValue: {
    color: C.text,
    fontSize: 15,
    fontWeight: "700",
    textAlign: "right",
    flexShrink: 1,
  },
  receiptDivider: { height: 1, backgroundColor: C.divider, marginVertical: 10 },
  receiptTotal: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  receiptTotalLabel: { color: C.text, fontSize: 15, fontWeight: "700" },
  receiptTotalValue: {
    color: C.text,
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -1,
    fontVariant: ["tabular-nums"],
  },

  // Notice
  // Pay online or at the rank
  payOptions: { gap: 10 },
  payOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1.5,
    borderColor: C.border,
  },
  payOptionSelected: { borderColor: C.primary, backgroundColor: C.limeSoft },
  payOptionDisabled: { opacity: 0.55 },
  payIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  payIconSelected: { backgroundColor: C.lime },
  payTitle: { color: C.text, fontSize: 15, fontWeight: "800", letterSpacing: -0.2 },
  payText: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  payRadio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  payRadioSelected: { borderColor: C.primary },
  payRadioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.primary },

  notice: {
    marginTop: 14,
    padding: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.limeSoft,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  noticeIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  noticeTitle: {
    color: C.text,
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  noticeText: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 2 },

  // Sticky footer
  footer: {
    paddingTop: 12,
    backgroundColor: C.surface,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  footerInner: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 20,
    gap: 10,
  },
  footerRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  footerTotal: { flexShrink: 0 },
  footerTotalLabel: { color: C.muted, fontSize: 12, fontWeight: "500" },
  footerTotalValue: {
    color: C.text,
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.6,
    fontVariant: ["tabular-nums"],
  },

  // Reserved
  successPage: {
    ...Design.page,
    flexGrow: 1,
    justifyContent: "center",
    paddingTop: 32,
    paddingBottom: 28,
  },
  successHalo: {
    alignSelf: "center",
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  successIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: C.lime,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: t.shadow.button,
  },
  successTitle: {
    color: C.text,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "800",
    letterSpacing: -1,
    textAlign: "center",
    marginTop: 20,
  },
  successText: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 24,
  },
}));
