import { AppIcon, type AppIconName } from "@/components/app-icon";
import { RetryButton } from "@/components/retry-button";
import { Button, RouteDot, RouteLine, ScreenHeader } from "@/components/ui/kit";
import { PressableScale, enter } from "@/components/ui/motion";
import { Odometer } from "@/components/ui/odometer";
import { Design } from "@/constants/design";
import { themedStyles, useDesign } from "@/hooks/use-design";
import { haptic } from "@/lib/haptics";
import { DateTimePicker } from "@expo/ui/community/datetime-picker";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useState, useCallback, type ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import {
  fetchMobileDriver,
  MobileDriverTrip,
  updateDriverTripDetails,
} from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

type PickerMode = "date" | "time" | null;
type FocusKey = "from" | "to" | "fare";

/** Height of each From / To row in the route box. */
const ROW = 70;

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("en-ZA", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).format(value);
}

function formatTime(value: Date) {
  return new Intl.DateTimeFormat("en-ZA", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(value);
}

export default function EditDriverTripScreen() {
  const styles = useStyles();
  const { dark, color: C } = useDesign();
  const [retryVersion, setRetryVersion] = useState(0);
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const { loading: authLoading, session } = usePassengerAuth();

  const [trip, setTrip] = useState<MobileDriverTrip | null>(null);
  const [loading, setLoading] = useState(Boolean(session && id));
  const [saving, setSaving] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [departureAt, setDepartureAt] = useState(new Date());
  const [draftDeparture, setDraftDeparture] = useState(new Date());
  const [pickerMode, setPickerMode] = useState<PickerMode>(null);
  const [seats, setSeats] = useState(1);
  const [fare, setFare] = useState("");
  const [now] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(
    id ? null : "Trip reference is missing.",
  );
  const [focus, setFocus] = useState<FocusKey | null>(null);

  useFocusEffect(
    useCallback(
      () => {
        if (!session || !id) return;

        setLoading(true);
        setError(null);
        let active = true;

        fetchMobileDriver(session)
          .then((response) => {
            if (!active) return;

            const found = response.trips.find((item) => item.id === id) ?? null;

            if (!found) {
              setError("This trip was not found in your driver account.");
              return;
            }

            const departure = new Date(found.departureAt);

            setTrip(found);
            setFrom(found.from);
            setTo(found.to);
            setDepartureAt(departure);
            setDraftDeparture(departure);
            setSeats(found.seatCapacity);
            setFare(String(found.fareCents / 100));
          })
          .catch((reason: unknown) => {
            if (active) {
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to load trip",
              );
            }
          })
          .finally(() => {
            if (active) setLoading(false);
          });

        return () => {
          active = false;
        };
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps -- Retry and refresh counters intentionally reload this request.
      [id, session, retryVersion],
    ),
  );

  const fareAmount = Number(fare);
  const editable =
    trip !== null &&
    trip.status !== "Boarding" &&
    trip.status !== "Completed" &&
    trip.status !== "Cancelled";

  const valid =
    editable &&
    from.trim().length >= 2 &&
    to.trim().length >= 2 &&
    from.trim().toLowerCase() !== to.trim().toLowerCase() &&
    departureAt.getTime() > now &&
    seats >= (trip?.seatsBooked ?? 0) &&
    seats >= 1 &&
    seats <= 8 &&
    Number.isFinite(fareAmount) &&
    fareAmount > 0 &&
    fareAmount <= 10000;

  function blur(key: FocusKey) {
    setFocus((current) => (current === key ? null : current));
  }

  function openPicker(mode: Exclude<PickerMode, null>) {
    haptic.tap();
    setDraftDeparture(new Date(departureAt));
    setPickerMode(mode);
  }

  function updateDraftDate(selectedDate: Date) {
    const next = new Date(draftDeparture);
    next.setFullYear(
      selectedDate.getFullYear(),
      selectedDate.getMonth(),
      selectedDate.getDate(),
    );
    setDraftDeparture(next);
  }

  function updateDraftTime(selectedTime: Date) {
    const next = new Date(draftDeparture);
    next.setHours(selectedTime.getHours(), selectedTime.getMinutes(), 0, 0);
    setDraftDeparture(next);
  }

  function confirmIosPicker() {
    setDepartureAt(new Date(draftDeparture));
    setPickerMode(null);
  }

  async function save() {
    if (!session || !trip || !valid || saving) return;
    if (departureAt.getTime() <= Date.now()) { setError("Choose a future departure time."); return; }

    setSaving(true);
    setError(null);

    try {
      await updateDriverTripDetails(session, trip.id, {
        from: from.trim(),
        to: to.trim(),
        departureAt: departureAt.toISOString(),
        seats,
        fare: fareAmount,
      });

      router.replace({
        pathname: "/driver-trip/[id]",
        params: {
          id: trip.id,
          refresh: "updated",
        },
      });
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to update trip",
      );
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={[styles.center, styles.loading]}>
          <ActivityIndicator color={C.primary} />
          <Text style={styles.loadingText}>Loading trip</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!session) {
    return <StateCard icon="profile" title="Sign in to edit this trip" />;
  }

  if (!trip) {
    return (
      <StateCard
        icon="alert"
        tone="danger"
        title="Trip unavailable"
        text={error || "Trip not found."}
      >
        <Button
          label="Back to Driver"
          variant="outline"
          onPress={() => router.replace("/explore")}
          style={styles.stateButton}
        />
      </StateCard>
    );
  }

  if (!editable) {
    return (
      <StateCard
        icon="lock"
        tone="warning"
        title="Trip details are locked"
        text="Boarding, completed and cancelled trips can no longer have their route, departure, fare or capacity changed."
      >
        <Button
          label="Back to trip"
          variant="outline"
          onPress={() => router.back()}
          style={styles.stateButton}
        />
      </StateCard>
    );
  }

  const minSeats = Math.max(1, trip.seatsBooked);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.page}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <ScreenHeader onBack={() => router.back()} />

          <Animated.View entering={enter(0)}>
            <Text style={styles.eyebrow}>DRIVER MODE</Text>
            <Text style={styles.title} accessibilityRole="header">
              Edit trip
            </Text>
            <Text style={styles.subtitleRoute} numberOfLines={2}>
              {trip.from} → {trip.to}
            </Text>
            <Text style={styles.subtitle}>
              Update the trip before boarding begins.
            </Text>
          </Animated.View>

          <Animated.View entering={enter(1)}>
            <SectionLabel>Route & time</SectionLabel>
            <View style={styles.card}>
              <RouteFields
                focused={focus === "from" || focus === "to" ? focus : null}
                from={
                  <TextInput
                    accessibilityLabel="Leaving from"
                    value={from}
                    onChangeText={setFrom}
                    onFocus={() => setFocus("from")}
                    onBlur={() => blur("from")}
                    autoCapitalize="words"
                    style={styles.routeInput}
                    selectionColor={C.primary}
                    cursorColor={C.primary}
                  />
                }
                to={
                  <TextInput
                    accessibilityLabel="Going to"
                    value={to}
                    onChangeText={setTo}
                    onFocus={() => setFocus("to")}
                    onBlur={() => blur("to")}
                    autoCapitalize="words"
                    style={styles.routeInput}
                    selectionColor={C.primary}
                    cursorColor={C.primary}
                  />
                }
              />

              <View style={styles.tiles}>
                <DateTile
                  icon="calendar"
                  label="Date"
                  value={formatDate(departureAt)}
                  onPress={() => openPicker("date")}
                />
                <DateTile
                  icon="clock"
                  label="Time"
                  value={formatTime(departureAt)}
                  onPress={() => openPicker("time")}
                />
              </View>

              {departureAt.getTime() <= now ? (
                <View style={styles.warning}>
                  <AppIcon name="warning" size={17} color={C.warning} />
                  <Text style={styles.warningText}>
                    Departure must remain in the future.
                  </Text>
                </View>
              ) : null}
            </View>
          </Animated.View>

          <Animated.View entering={enter(2)}>
            <SectionLabel>Seats & fare</SectionLabel>
            <View style={styles.card}>
              <View style={styles.seatRow}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>Seat capacity</Text>
                  <Text style={styles.rowHint}>
                    {trip.seatsBooked} seat{trip.seatsBooked === 1 ? "" : "s"}{" "}
                    already booked
                  </Text>
                </View>
                <Stepper
                  value={seats}
                  decreaseDisabled={seats <= minSeats}
                  increaseDisabled={seats >= 8}
                  onDecrease={() =>
                    setSeats((value) =>
                      Math.max(Math.max(1, trip.seatsBooked), value - 1),
                    )
                  }
                  onIncrease={() => setSeats((value) => Math.min(8, value + 1))}
                />
              </View>

              <View style={styles.cardDivider} />

              <Text style={styles.rowTitle}>Fare per seat</Text>
              <Text style={styles.rowHint}>Applies to future bookings</Text>
              <View
                style={[styles.money, focus === "fare" && styles.moneyFocused]}
              >
                <Text style={styles.currency}>R</Text>
                <TextInput
                  accessibilityLabel="Fare per seat"
                  value={fare}
                  onChangeText={(value) =>
                    setFare(value.replace(/[^0-9.]/g, "").slice(0, 7))
                  }
                  onFocus={() => setFocus("fare")}
                  onBlur={() => blur("fare")}
                  keyboardType="decimal-pad"
                  style={styles.moneyInput}
                  selectionColor={C.primary}
                  cursorColor={C.primary}
                />
                <Text style={styles.moneySuffix}>per seat</Text>
              </View>
            </View>
          </Animated.View>

          <Animated.View entering={enter(3)} style={styles.notice}>
            <View style={styles.noticeIcon}>
              <AppIcon name="people" size={17} color={C.primary} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.noticeTitle}>Existing bookings stay linked</Text>
              <Text style={styles.noticeText}>
                Changing the route or departure updates the shared trip for current
                passengers. Existing paid booking amounts are not recalculated.
              </Text>
            </View>
          </Animated.View>

          <Animated.View entering={enter(4)}>
            <TripTicket
              eyebrow="Updated trip"
              status={trip.status}
              from={from.trim() || null}
              to={to.trim() || null}
              when={`${formatDate(departureAt)} · ${formatTime(departureAt)}`}
              rows={[{ label: "Seats", value: `${seats} seats` }]}
              fare={fareAmount > 0 ? `R${fareAmount}` : "R—"}
            />
          </Animated.View>
        </ScrollView>

        <StickyFooter>
          {error ? (
            <View style={styles.alert}>
              <View style={styles.noticeHead}>
                <AppIcon name="alert" size={18} color={C.danger} />
                <Text style={styles.alertText}>{error}</Text>
              </View>
              <RetryButton onPress={() => setRetryVersion((v) => v + 1)} />
            </View>
          ) : null}
          <Button
            label="Save trip changes"
            arrow
            loading={saving}
            disabled={!valid}
            onPress={() => void save()}
          />
        </StickyFooter>
      </KeyboardAvoidingView>

      {Platform.OS === "ios" && pickerMode ? (
        <Modal
          transparent
          animationType="slide"
          presentationStyle="overFullScreen"
          onRequestClose={() => setPickerMode(null)}
        >
          <View style={styles.modalBackdrop}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={StyleSheet.absoluteFill}
              onPress={() => setPickerMode(null)}
            />

            <View style={styles.sheet}>
              <View style={styles.sheetHandle} />

              <View style={styles.sheetHeader}>
                <View style={styles.flex}>
                  <Text style={styles.sheetEyebrow}>
                    {pickerMode === "date"
                      ? "DEPARTURE DATE"
                      : "DEPARTURE TIME"}
                  </Text>
                  <Text style={styles.sheetTitle}>
                    {pickerMode === "date"
                      ? formatDate(draftDeparture)
                      : formatTime(draftDeparture)}
                  </Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  onPress={confirmIosPicker}
                  style={({ pressed }) => [
                    styles.doneButton,
                    pressed && styles.donePressed,
                  ]}
                >
                  <Text style={styles.doneButtonText}>Done</Text>
                </Pressable>
              </View>

              <View style={styles.nativePickerWrap}>
                <DateTimePicker
                  value={draftDeparture}
                  onValueChange={(_, selectedValue) => {
                    if (pickerMode === "date") {
                      updateDraftDate(selectedValue);
                    } else {
                      updateDraftTime(selectedValue);
                    }
                  }}
                  mode={pickerMode}
                  display={pickerMode === "date" ? "inline" : "spinner"}
                  minimumDate={
                    pickerMode === "date" ? new Date(now) : undefined
                  }
                  is24Hour
                  accentColor={C.primary}
                  themeVariant={dark ? "dark" : "light"}
                  locale="en_ZA"
                  timeZoneName="Africa/Johannesburg"
                  style={styles.nativePicker}
                />
              </View>
            </View>
          </View>
        </Modal>
      ) : null}

      {Platform.OS === "android" && pickerMode ? (
        <DateTimePicker
          value={departureAt}
          onValueChange={(_, selectedValue) => {
            const next = new Date(departureAt);

            if (pickerMode === "date") {
              next.setFullYear(
                selectedValue.getFullYear(),
                selectedValue.getMonth(),
                selectedValue.getDate(),
              );
            } else {
              next.setHours(
                selectedValue.getHours(),
                selectedValue.getMinutes(),
                0,
                0,
              );
            }

            setDepartureAt(next);
            setPickerMode(null);
          }}
          onDismiss={() => setPickerMode(null)}
          mode={pickerMode}
          presentation="dialog"
          minimumDate={pickerMode === "date" ? new Date(now) : undefined}
          is24Hour
          accentColor={C.primary}
        />
      ) : null}
    </SafeAreaView>
  );
}

/* ---------- Form pieces (kept in step with driver-publish.tsx) ---------- */

function SectionLabel({ children }: { children: string }) {
  const styles = useStyles();
  return (
    <Text style={styles.sectionLabel} accessibilityRole="header">
      {children.toUpperCase()}
    </Text>
  );
}

/** From / to inputs in one field-coloured box, joined by a route rail. */
function RouteFields({
  focused,
  from,
  to,
}: {
  focused: "from" | "to" | null;
  from: ReactNode;
  to: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={[styles.routeBox, focused && styles.routeBoxFocused]}>
      <View style={styles.routeRow}>
        <View style={styles.routeMarker}>
          <RouteDot kind="origin" />
        </View>
        <View style={styles.routeCopy}>
          <Text
            style={[
              styles.routeLabel,
              focused === "from" && styles.routeLabelFocused,
            ]}
          >
            Leaving from
          </Text>
          {from}
        </View>
      </View>
      <View style={styles.routeDivider} />
      <View style={styles.routeRow}>
        <View style={styles.routeMarker}>
          <RouteDot kind="destination" />
        </View>
        <View style={styles.routeCopy}>
          <Text
            style={[
              styles.routeLabel,
              focused === "to" && styles.routeLabelFocused,
            ]}
          >
            Going to
          </Text>
          {to}
        </View>
      </View>
      <View pointerEvents="none" style={styles.routeRail} />
    </View>
  );
}

/** Date or time button that opens the picker. */
function DateTile({
  icon,
  label,
  value,
  onPress,
}: {
  icon: AppIconName;
  label: string;
  value: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  const { color: C } = useDesign();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Departure ${label.toLowerCase()}, ${value}`}
      onPress={onPress}
      style={styles.tile}
    >
      <View style={styles.tileIcon}>
        <AppIcon name={icon} size={18} color={C.primary} />
      </View>
      <View style={styles.tileCopy}>
        <Text style={styles.tileLabel}>{label}</Text>
        <Text style={styles.tileValue} numberOfLines={1}>
          {value}
        </Text>
      </View>
    </PressableScale>
  );
}

/** Seat stepper: round minus / plus buttons on a field pill with the count in the middle. */
function Stepper({
  value,
  decreaseDisabled,
  increaseDisabled,
  onDecrease,
  onIncrease,
}: {
  value: number;
  decreaseDisabled: boolean;
  increaseDisabled: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.stepper}>
      <StepButton
        icon="minus"
        accessibilityLabel="Remove a seat"
        disabled={decreaseDisabled}
        onPress={onDecrease}
      />
      <View style={styles.stepValue}>
        <Odometer
          value={String(value)}
          height={30}
          style={styles.stepNumber}
          accessibilityLabel={value + (value === 1 ? " seat" : " seats")}
        />
      </View>
      <StepButton
        icon="plus"
        accessibilityLabel="Add a seat"
        disabled={increaseDisabled}
        onPress={onIncrease}
      />
    </View>
  );
}

function StepButton({
  icon,
  accessibilityLabel,
  disabled,
  onPress,
}: {
  icon: AppIconName;
  accessibilityLabel: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const { color: C } = useDesign();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={[styles.stepButton, disabled && styles.stepDisabled]}
    >
      <AppIcon name={icon} size={18} color={C.text} />
    </PressableScale>
  );
}

/** Ink ticket that sums up the trip as it will be saved. */
function TripTicket({
  eyebrow,
  status,
  from,
  to,
  when,
  rows,
  fare,
}: {
  eyebrow: string;
  status?: string;
  from: string | null;
  to: string | null;
  when: string;
  rows: { label: string; value: string }[];
  fare: string;
}) {
  const styles = useStyles();
  const { color: C } = useDesign();
  return (
    <View style={styles.ticket}>
      <View style={styles.ticketTop}>
        <View style={styles.ticketHead}>
          <View style={styles.ticketEyebrow}>
            <AppIcon name="ticket" size={15} color={C.lime} />
            <Text style={styles.ticketEyebrowText}>{eyebrow}</Text>
          </View>
          {status ? (
            <View style={styles.ticketPill}>
              <Text style={styles.ticketPillText}>{status}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.ticketRoute}>
          <View style={styles.ticketStop}>
            <View style={styles.ticketMarker}>
              <RouteDot kind="origin" onInk />
            </View>
            <Text
              style={[styles.ticketCity, !from && styles.ticketCityEmpty]}
              numberOfLines={1}
            >
              {from ?? "Leaving from"}
            </Text>
          </View>
          <View style={styles.ticketMarker}>
            <RouteLine height={16} onInk />
          </View>
          <View style={styles.ticketStop}>
            <View style={styles.ticketMarker}>
              <RouteDot kind="destination" onInk />
            </View>
            <Text
              style={[styles.ticketCity, !to && styles.ticketCityEmpty]}
              numberOfLines={1}
            >
              {to ?? "Going to"}
            </Text>
          </View>
        </View>
        <View style={styles.ticketWhen}>
          <AppIcon name="calendar" size={15} color={C.onInkMuted} />
          <Text style={styles.ticketWhenText}>{when}</Text>
        </View>
      </View>
      <Perforation />
      <View style={styles.ticketBottom}>
        {rows.map((row) => (
          <View key={row.label} style={styles.ticketRow}>
            <Text style={styles.ticketRowLabel}>{row.label}</Text>
            <Text style={styles.ticketRowValue} numberOfLines={1}>
              {row.value}
            </Text>
          </View>
        ))}
        <View style={styles.ticketDivider} />
        <View style={styles.ticketRow}>
          <Text style={styles.ticketRowLabel}>Fare per seat</Text>
          <Text style={styles.ticketFare}>{fare}</Text>
        </View>
      </View>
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

/** Centred card for signed-out, unavailable and locked states. */
function StateCard({
  icon,
  tone = "lime",
  title,
  text,
  children,
}: {
  icon: AppIconName;
  tone?: "lime" | "warning" | "danger";
  title: string;
  text?: string;
  children?: ReactNode;
}) {
  const styles = useStyles();
  const { color: C } = useDesign();
  const iconColor =
    tone === "danger" ? C.danger : tone === "warning" ? C.warning : C.primary;
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.center}>
        <Animated.View entering={enter(0)} style={styles.stateCard}>
          <View
            style={[
              styles.stateIcon,
              tone === "danger" && styles.stateIconDanger,
              tone === "warning" && styles.stateIconWarning,
            ]}
          >
            <AppIcon name={icon} size={26} color={iconColor} />
          </View>
          <Text style={styles.stateTitle} accessibilityRole="header">
            {title}
          </Text>
          {text ? <Text style={styles.stateText}>{text}</Text> : null}
          {children}
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  page: { ...Design.page, paddingBottom: 28 },
  center: {
    flex: 1,
    justifyContent: "center",
    padding: 20,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  loading: { alignItems: "center", gap: 12 },
  loadingText: { color: C.muted, fontSize: 15, fontWeight: "600" },

  // Header
  eyebrow: {
    color: C.primary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginTop: 14,
  },
  title: {
    color: C.text,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "800",
    letterSpacing: -1.1,
    marginTop: 6,
  },
  subtitleRoute: {
    color: C.text,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "700",
    letterSpacing: -0.2,
    marginTop: 6,
  },
  subtitle: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 2 },
  sectionLabel: {
    color: C.muted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: 26,
    marginBottom: 10,
    marginLeft: 4,
  },

  card: {
    padding: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  cardDivider: { height: 1, backgroundColor: C.divider, marginVertical: 16 },

  // From / to box
  routeBox: {
    borderRadius: 20,
    backgroundColor: C.field,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  routeBoxFocused: { borderColor: C.mark, backgroundColor: C.surface },
  routeRow: {
    height: ROW,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
  },
  routeMarker: { width: 24, alignItems: "center" },
  routeCopy: { flex: 1, marginLeft: 10 },
  routeLabel: { color: C.muted, fontSize: 12, lineHeight: 16, fontWeight: "700" },
  routeLabelFocused: { color: C.primary },
  routeInput: {
    height: 40,
    color: C.text,
    fontSize: 17,
    fontWeight: "700",
    padding: 0,
    ...Platform.select({ web: { outlineStyle: "none" } as object }),
  },
  routeDivider: {
    height: 1,
    marginLeft: 48,
    marginRight: 14,
    backgroundColor: C.border,
  },
  routeRail: {
    position: "absolute",
    left: 25,
    top: ROW / 2 + 10,
    height: ROW - 19,
    width: 0,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: C.placeholder,
    opacity: 0.5,
  },

  // Date and time
  tiles: { flexDirection: "row", gap: 10, marginTop: 10 },
  tile: {
    flex: 1,
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 18,
    backgroundColor: C.field,
  },
  tileIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  tileCopy: { flex: 1 },
  tileLabel: { color: C.muted, fontSize: 12, fontWeight: "700" },
  tileValue: {
    color: C.text,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.3,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  warning: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: C.warningSoft,
  },
  warningText: { flex: 1, color: C.warning, fontSize: 13, lineHeight: 19, fontWeight: "700" },

  // Seats and fare
  seatRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowTitle: { color: C.text, fontSize: 15, fontWeight: "700" },
  rowHint: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    padding: 4,
    borderRadius: Design.radius.pill,
    backgroundColor: C.field,
  },
  stepButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.surface,
  },
  stepDisabled: { opacity: 0.35 },
  stepValue: { minWidth: 36, alignItems: "center" },
  stepNumber: {
    color: C.text,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  money: {
    marginTop: 12,
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    borderRadius: Design.radius.control,
    backgroundColor: C.field,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  moneyFocused: { borderColor: C.mark, backgroundColor: C.surface },
  currency: { color: C.muted, fontSize: 22, fontWeight: "800" },
  moneyInput: {
    flex: 1,
    minWidth: 0,
    height: 56,
    color: C.text,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.5,
    padding: 0,
    fontVariant: ["tabular-nums"],
    ...Platform.select({ web: { outlineStyle: "none" } as object }),
  },
  moneySuffix: { color: C.muted, fontSize: 13, fontWeight: "600" },

  // Notice
  notice: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 16,
    borderRadius: 20,
    backgroundColor: C.limeSoft,
  },
  noticeIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  noticeTitle: { color: C.text, fontSize: 14, fontWeight: "800", letterSpacing: -0.2 },
  noticeText: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 2 },
  noticeHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },

  // Ink ticket
  ticket: {
    marginTop: 26,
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
  ticketEyebrow: { flexDirection: "row", alignItems: "center", gap: 7, flexShrink: 1 },
  ticketEyebrowText: {
    color: C.onInkMuted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  ticketPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Design.radius.pill,
    backgroundColor: C.inkRaised,
  },
  ticketPillText: { color: C.lime, fontSize: 12, fontWeight: "700" },
  ticketRoute: { marginTop: 18 },
  ticketStop: { flexDirection: "row", alignItems: "center", gap: 14 },
  ticketMarker: { width: 14, alignItems: "center" },
  ticketCity: {
    flex: 1,
    color: C.onInk,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  ticketCityEmpty: { color: C.onInkMuted, fontWeight: "700" },
  ticketWhen: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 16 },
  ticketWhenText: { color: C.onInkMuted, fontSize: 13, fontVariant: ["tabular-nums"] },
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
  ticketBottom: { padding: 22, paddingTop: 14 },
  ticketRow: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  ticketRowLabel: { color: C.onInkMuted, fontSize: 13 },
  ticketRowValue: {
    flexShrink: 1,
    color: C.onInk,
    fontSize: 15,
    fontWeight: "700",
    textAlign: "right",
  },
  ticketDivider: { height: 1, backgroundColor: C.inkLine, marginVertical: 8 },
  ticketFare: {
    color: C.lime,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.8,
    fontVariant: ["tabular-nums"],
  },

  // Sticky footer
  footer: {
    paddingTop: 12,
    backgroundColor: C.surface,
    borderTopWidth: 1,
    borderTopColor: C.border,
    boxShadow: t.shadow.float,
  },
  footerInner: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 20,
    gap: 10,
  },
  alert: { padding: 14, borderRadius: 18, backgroundColor: C.dangerSoft },
  alertText: { flex: 1, color: C.danger, fontSize: 14, lineHeight: 20, fontWeight: "600" },

  // Gate states
  stateCard: {
    alignItems: "center",
    padding: 24,
    paddingTop: 30,
    borderRadius: 28,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  stateIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  stateIconDanger: { backgroundColor: C.dangerSoft },
  stateIconWarning: { backgroundColor: C.warningSoft },
  stateTitle: {
    color: C.text,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
    textAlign: "center",
  },
  stateText: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 8,
    maxWidth: 300,
  },
  stateButton: { alignSelf: "stretch", marginTop: 22 },

  // iOS picker sheet
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: t.dark ? "rgba(0, 0, 0, 0.6)" : "rgba(12, 13, 11, 0.45)",
  },
  sheet: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    backgroundColor: C.surface,
    borderTopLeftRadius: Design.radius.sheet,
    borderTopRightRadius: Design.radius.sheet,
    borderWidth: t.dark ? 1 : 0,
    borderBottomWidth: 0,
    borderColor: C.border,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 34,
    boxShadow: t.shadow.float,
  },
  sheetHandle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: C.border,
    alignSelf: "center",
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  sheetEyebrow: {
    color: C.primary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  sheetTitle: {
    color: C.text,
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.6,
    marginTop: 3,
  },
  doneButton: {
    minWidth: 84,
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: Design.radius.pill,
    backgroundColor: C.lime,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: t.shadow.button,
  },
  donePressed: { backgroundColor: C.limePressed },
  doneButtonText: { color: C.onLime, fontSize: 15, fontWeight: "800" },
  nativePickerWrap: {
    marginTop: 14,
    minHeight: 250,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  nativePicker: { width: "100%", minHeight: 240 },
}));
