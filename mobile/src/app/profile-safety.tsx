import { AppIcon } from "@/components/app-icon";
import { RetryButton } from "@/components/retry-button";
import { Button, ScreenHeader } from "@/components/ui/kit";
import { PressableScale, Skeleton, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { haptic } from "@/lib/haptics";
import { useState, useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { ScrollView, Text, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  fetchPassengerTrips,
  PassengerTrip,
  submitPassengerSafetyReport,
} from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

export default function ProfileSafetyScreen() {
  const styles = useStyles();
  const C = useColors();
  const [retryVersion, setRetryVersion] = useState(0);
  const { session } = usePassengerAuth();
  const [trips, setTrips] = useState<PassengerTrip[]>([]);
  const [tripId, setTripId] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [note, setNote] = useState("");
  const [loadingTrips, setLoadingTrips] = useState(Boolean(session));
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState<"subject" | "note" | null>(null);

  useFocusEffect(
    useCallback(
      () => {
        if (!session) return;

        let active = true;

        fetchPassengerTrips(session)
          .then((response) => {
            if (active) setTrips(response.trips.slice(0, 6));
          })
          .catch(() => {
            if (active) setTrips([]);
          })
          .finally(() => {
            if (active) setLoadingTrips(false);
          });

        return () => {
          active = false;
        };
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps -- Retry and refresh counters intentionally reload this request.
      [session, retryVersion],
    ),
  );

  const valid = subject.trim().length >= 3 && note.trim().length >= 10;

  function chooseTrip(value: string | null) {
    if (value !== tripId) haptic.select();
    setTripId(value);
  }

  async function submit() {
    if (!session || !valid || submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const response = await submitPassengerSafetyReport(session, {
        subject: subject.trim(),
        note: note.trim(),
        tripId,
      });
      setSubmittedId(response.safetyCase.id);
      setSubject("");
      setNote("");
      setTripId(null);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to submit safety report",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title="Report a concern" fallback="/profile" />

        <Animated.View entering={enter(0)} style={styles.alert}>
          <View style={styles.alertIcon}>
            <AppIcon name="sos" size={20} color={C.danger} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.alertTitle}>
              For immediate danger, contact emergency services.
            </Text>
            <Text style={styles.alertText}>
              This form creates a high-priority case for Vaya Operations. It is
              intended for trip safety, driver/passenger conduct, or serious
              travel concerns.
            </Text>
          </View>
        </Animated.View>

        <Animated.View entering={enter(1)}>
          <Text style={styles.sectionTitle}>Related trip</Text>
          <View style={styles.tripList}>
            <TripRow
              title="Not linked to a specific trip"
              selected={tripId === null}
              onPress={() => chooseTrip(null)}
            />
            {loadingTrips ? (
              <>
                <View style={styles.divider} />
                <View style={styles.loadingRow}>
                  <Skeleton style={styles.skeletonTile} />
                  <View style={styles.flex}>
                    <Skeleton style={styles.skeletonLine} />
                    <Skeleton style={styles.skeletonMeta} />
                  </View>
                </View>
              </>
            ) : (
              trips.map((trip) => (
                <View key={trip.id}>
                  <View style={styles.divider} />
                  <TripRow
                    title={trip.route}
                    meta={`${trip.id} · ${trip.bookingStatus}`}
                    selected={tripId === trip.tripId}
                    onPress={() => chooseTrip(trip.tripId)}
                  />
                </View>
              ))
            )}
          </View>
        </Animated.View>

        <Animated.View entering={enter(2)}>
          <Text style={styles.sectionTitle}>Concern details</Text>
          <View style={styles.card}>
            <View style={styles.field}>
              <Text style={styles.label}>Subject</Text>
              <TextInput
                accessibilityLabel="What happened?"
                value={subject}
                onChangeText={setSubject}
                onFocus={() => setFocus("subject")}
                onBlur={() => setFocus((current) => (current === "subject" ? null : current))}
                style={[styles.input, focus === "subject" && styles.inputFocused]}
                placeholder="What happened?"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Details</Text>
              <TextInput
                accessibilityLabel="Tell Vaya Operations what happened, where, and what you need help with."
                value={note}
                onChangeText={setNote}
                onFocus={() => setFocus("note")}
                onBlur={() => setFocus((current) => (current === "note" ? null : current))}
                style={[styles.input, styles.textarea, focus === "note" && styles.inputFocused]}
                placeholder="Tell Vaya Operations what happened, where, and what you need help with."
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
                multiline
                textAlignVertical="top"
              />
            </View>
          </View>
        </Animated.View>

        {submittedId ? (
          <Animated.View entering={enter(0)} style={styles.success}>
            <View style={styles.successIcon}>
              <AppIcon name="check" size={18} color={C.success} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.successTitle}>Report submitted</Text>
              <Text style={styles.successText}>
                Reference {submittedId}. Vaya Operations can now see this case in
                the Admin CRM.
              </Text>
            </View>
          </Animated.View>
        ) : null}

        {error ? (
          <View style={styles.error}>
            <>
              <Text style={styles.errorText}>{error}</Text>
              <RetryButton onPress={() => setRetryVersion((v) => v + 1)} />
            </>
          </View>
        ) : null}

        <Animated.View entering={enter(3)}>
          <Button
            label="Submit safety report"
            loading={submitting}
            disabled={!valid}
            onPress={() => void submit()}
            style={styles.primary}
          />
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

function TripRow({
  title,
  meta,
  selected,
  onPress,
}: {
  title: string;
  meta?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <PressableScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.tripRow, selected && styles.tripRowSelected]}
    >
      <View style={[styles.tripIcon, selected && styles.tripIconSelected]}>
        <AppIcon name={meta ? "ticket" : "close"} size={17} color={selected ? C.primary : C.muted} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.tripTitle}>{title}</Text>
        {meta ? <Text style={styles.tripMeta}>{meta}</Text> : null}
      </View>
      <View style={[styles.radio, selected && styles.radioSelected]}>
        {selected ? <AppIcon name="check" size={13} color={C.onLime} /> : null}
      </View>
    </PressableScale>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  page: Design.page,
  flex: { flex: 1 },

  alert: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 16,
    borderRadius: 22,
    backgroundColor: C.dangerSoft,
    borderWidth: 1,
    borderColor: t.dark ? "rgba(255, 138, 128, 0.25)" : "#FECDCA",
  },
  alertIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  alertTitle: { color: C.danger, fontSize: 16, lineHeight: 21, fontWeight: "800", letterSpacing: -0.2 },
  alertText: { color: C.text, fontSize: 13.5, lineHeight: 20, marginTop: 4 },

  sectionTitle: {
    color: C.muted,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 26,
    marginBottom: 10,
    marginLeft: 4,
  },

  // Trip picker.
  tripList: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: Design.radius.card,
    boxShadow: t.shadow.card,
    overflow: "hidden",
  },
  tripRow: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: C.surface,
  },
  tripRowSelected: { backgroundColor: C.limeSoft },
  tripIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  tripIconSelected: { backgroundColor: C.surface },
  tripTitle: { color: C.text, fontSize: 15, fontWeight: "600" },
  tripMeta: { color: C.muted, fontSize: 12.5, marginTop: 2 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: { borderColor: C.lime, backgroundColor: C.lime },
  divider: { height: 1, marginLeft: 64, backgroundColor: C.divider },
  loadingRow: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 },
  skeletonTile: { width: 36, height: 36, borderRadius: 12 },
  skeletonLine: { width: "70%", height: 13 },
  skeletonMeta: { width: "40%", height: 10, marginTop: 6 },

  // Form.
  card: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: Design.radius.card,
    boxShadow: t.shadow.card,
    padding: 18,
    gap: 16,
  },
  field: { gap: 8 },
  label: { color: C.muted, fontSize: 13, fontWeight: "600" },
  input: {
    minHeight: 54,
    borderWidth: 1.5,
    borderColor: "transparent",
    borderRadius: Design.radius.control,
    backgroundColor: C.field,
    color: C.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: "600",
  },
  inputFocused: { borderColor: C.lime },
  textarea: { minHeight: 130, paddingTop: 14, fontWeight: "500" },

  success: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderRadius: 20,
    backgroundColor: C.successSoft,
    padding: 16,
  },
  successIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  successTitle: { color: C.success, fontSize: 16, fontWeight: "800" },
  successText: { color: C.text, fontSize: 13.5, lineHeight: 20, marginTop: 2 },

  error: {
    marginTop: 14,
    borderRadius: 20,
    backgroundColor: C.dangerSoft,
    padding: 16,
  },
  errorText: { color: C.danger, fontSize: 14, lineHeight: 21 },
  primary: { marginTop: 20 },
}));
