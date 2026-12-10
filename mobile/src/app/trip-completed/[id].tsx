import { RetryButton } from "@/components/retry-button";
import { AppIcon } from "@/components/app-icon";
import { DriverAvatar } from "@/components/journey-card";
import { Button, ScreenHeader } from "@/components/ui/kit";
import { PressableScale, enter } from "@/components/ui/motion";
import { Design, SUNSET } from "@/constants/design";
import { themedStyles, useColors, useDesign } from "@/hooks/use-design";
import { haptic } from "@/lib/haptics";
import { API_URL } from "@/lib/api";
import { useState, useCallback } from "react";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  fetchPassengerTripExperience,
  PassengerTripExperience,
  submitDriverReview,
} from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

const STARS = [1, 2, 3, 4, 5];
const RATING_WORDS = ["", "Poor", "Fair", "Good", "Great", "Excellent"];
// Tint on the sunset hero, which is bright orange in both appearances (onLime text on it).
const HERO_SOFT = "rgba(26, 14, 8, 0.12)";

function formatDeparture(value: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export default function TripCompletedScreen() {
  const styles = useStyles();
  const C = useColors();
  const [retryVersion, setRetryVersion] = useState(0);
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const { session } = usePassengerAuth();
  const tripId = typeof params.id === "string" ? params.id : "";
  const [trip, setTrip] = useState<PassengerTripExperience | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(Boolean(session && tripId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);

  useFocusEffect(
    useCallback(
      () => {
        if (!session || !tripId) return;
        setLoading(true);
        setError(null);
        let active = true;
        fetchPassengerTripExperience(session, tripId)
          .then((r) => {
            if (!active) return;
            setTrip(r.trip);
            if (r.trip.review?.rating) setRating(r.trip.review.rating);
            if (r.trip.review?.comment) setComment(r.trip.review.comment);
          })
          .catch((reason: unknown) => {
            if (active)
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to load trip",
              );
          })
          .finally(() => {
            if (active) setLoading(false);
          });
        return () => {
          active = false;
        };
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps -- Retry and refresh counters intentionally reload this request.
      [session, tripId, retryVersion],
    ),
  );

  async function submit() {
    if (!session || !trip || saving || trip.review) return;
    setSaving(true);
    setError(null);
    try {
      const r = await submitDriverReview(session, trip.tripId, {
        rating,
        comment,
      });
      setTrip({ ...trip, review: r.review });
      setSuccess("Thanks — your review has been saved.");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to submit review",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading)
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
        </View>
      </SafeAreaView>
    );

  const completed = trip?.tripStatus === "Completed";
  const editable = Boolean(trip && !trip.review && completed);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Trip Completed" onBack={() => router.back()} />
        {!trip ? (
          <Animated.View entering={enter(0)} style={styles.state}>
            <View style={styles.stateIcon}>
              <AppIcon name="ticket" size={24} color={C.primaryDark} />
            </View>
            <Text style={styles.stateTitle}>Trip unavailable</Text>
            <Text style={styles.stateText}>
              {error ?? "This trip could not be loaded."}
            </Text>
          </Animated.View>
        ) : (
          <>
            <Animated.View entering={enter(0)} style={styles.hero}>
              <View style={styles.heroTop}>
                <View style={styles.heroBadge}>
                  <AppIcon name={completed ? "sparkle" : "car"} size={24} color={C.onLime} />
                </View>
                <View style={styles.eyebrow}>
                  <View style={styles.eyebrowDot} />
                  <Text style={styles.eyebrowText}>
                    {completed ? "TRIP COMPLETE" : trip.tripStatus.toUpperCase()}
                  </Text>
                </View>
              </View>
              <Text style={styles.title} accessibilityRole="header">
                Thanks for riding with {trip.driver.name}!
              </Text>
              <Text style={styles.subtitle}>
                {trip.route}
                {"\n"}
                {formatDeparture(trip.departureAt)}
              </Text>
              <View style={styles.heroFoot}>
                <DriverAvatar
                  name={trip.driver.name}
                  photo={trip.driver.profileImageUrl ? { uri: API_URL + trip.driver.profileImageUrl } : null}
                  size={36}
                />
                <View style={styles.flex}>
                  <Text style={styles.heroDriver} numberOfLines={1}>
                    {trip.driver.name}
                  </Text>
                  {trip.vehicle?.label ? (
                    <Text style={styles.heroVehicle} numberOfLines={1}>
                      {trip.vehicle.label}
                    </Text>
                  ) : null}
                </View>
                <Text style={styles.heroAmount}>{trip.amount}</Text>
              </View>
            </Animated.View>

            {!completed ? (
              <Animated.View entering={enter(1)} style={styles.notice}>
                <AppIcon name="clock" size={18} color={C.warning} />
                <View style={styles.flex}>
                  <Text style={styles.noticeTitle}>
                    Trip is not completed yet
                  </Text>
                  <Text style={styles.noticeText}>
                    A review can be submitted once the driver marks the trip as
                    completed.
                  </Text>
                </View>
              </Animated.View>
            ) : null}

            <Animated.View entering={enter(2)} style={styles.card}>
              <Text style={styles.label} accessibilityRole="header">
                {trip.review ? "Your review" : "How was your trip?"}
              </Text>
              <Text style={styles.ratingWord}>{RATING_WORDS[rating] ?? ""}</Text>
              <View style={styles.stars}>
                {STARS.map((s) => (
                  <Star
                    key={s}
                    value={s}
                    active={s <= rating}
                    disabled={Boolean(trip.review)}
                    onPress={() => {
                      if (s !== rating) haptic.select();
                      setRating(s);
                    }}
                  />
                ))}
              </View>
              <TextInput
                accessibilityLabel="Add a comment (optional)"
                editable={editable}
                value={comment}
                onChangeText={setComment}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                multiline
                placeholder="Add a comment (optional)"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
                cursorColor={C.primary}
                style={[styles.input, focused && styles.inputFocused, trip.review && styles.inputDisabled]}
                maxLength={1200}
              />
            </Animated.View>
            {success ? (
              <Animated.View entering={enter(0)} style={styles.success} accessibilityLiveRegion="polite">
                <AppIcon name="check" size={18} color={C.success} />
                <Text style={styles.successText}>{success}</Text>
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
              {!trip.review && completed ? (
                <Button
                  label="Submit Review"
                  arrow
                  loading={saving}
                  onPress={() => void submit()}
                  style={styles.primary}
                />
              ) : (
                <Button
                  label="Back to My Trips"
                  arrow
                  onPress={() => router.replace("/trips")}
                  style={styles.primary}
                />
              )}
            </Animated.View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** One rating star: springs down under the finger and fills with sunset orange. */
function Star({ value, active, disabled, onPress }: { value: number; active: boolean; disabled: boolean; onPress: () => void }) {
  const styles = useStyles();
  const { dark, color: C } = useDesign();
  return (
    <PressableScale
      scaleTo={0.82}
      accessibilityRole="button"
      accessibilityLabel={value + (value === 1 ? " star" : " stars")}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={[styles.star, active && styles.starActive]}
    >
      <AppIcon name="star" size={26} color={active ? C.lime : dark ? "rgba(255, 255, 255, 0.22)" : C.border} />
    </PressableScale>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  page: { ...Design.page, paddingTop: 12, paddingBottom: 40 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  // Hero: the one bright card on the screen
  hero: {
    marginTop: 14,
    padding: 18,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: C.lime,
    backgroundImage: SUNSET,
    boxShadow: `0px 18px 40px rgba(255, 107, 44, ${t.dark ? 0.28 : 0.32})`,
  },
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  heroBadge: { width: 52, height: 52, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: HERO_SOFT },
  eyebrow: { flexDirection: "row", alignItems: "center", gap: 6, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: HERO_SOFT },
  eyebrowDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.onLime },
  eyebrowText: { color: C.onLime, fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  title: {
    color: C.onLime,
    fontSize: 26,
    lineHeight: 31,
    fontWeight: "800",
    letterSpacing: -0.8,
    marginTop: 18,
  },
  subtitle: {
    color: C.onLime,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "600",
    marginTop: 6,
    opacity: 0.85,
  },
  heroFoot: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "rgba(26, 14, 8, 0.16)",
  },
  heroDriver: { color: C.onLime, fontSize: 14, fontWeight: "700" },
  heroVehicle: { color: C.onLime, fontSize: 12, marginTop: 1, opacity: 0.8 },
  heroAmount: { color: C.onLime, fontSize: 18, fontWeight: "800", letterSpacing: -0.5, fontVariant: ["tabular-nums"] },

  notice: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderRadius: 20,
    backgroundColor: C.warningSoft,
    padding: 16,
  },
  noticeTitle: {
    color: C.warning,
    fontSize: 15,
    fontWeight: "800",
    flexShrink: 1,
  },
  noticeText: {
    color: C.text,
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 3,
    flexShrink: 1,
  },

  // Rating
  card: {
    marginTop: 16,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: Design.radius.card,
    padding: 18,
    boxShadow: t.shadow.card,
  },
  label: {
    color: C.text,
    fontSize: 19,
    fontWeight: "800",
    letterSpacing: -0.4,
    textAlign: "center",
    flexShrink: 1,
  },
  ratingWord: { color: C.primary, fontSize: 13, fontWeight: "700", textAlign: "center", marginTop: 4, minHeight: 18 },
  stars: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginTop: 14,
  },
  star: {
    width: 50,
    height: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.field,
  },
  starActive: { backgroundColor: C.limeSoft },
  input: {
    marginTop: 18,
    minHeight: 96,
    borderWidth: 1.5,
    borderColor: "transparent",
    borderRadius: Design.radius.control,
    backgroundColor: C.field,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    lineHeight: 21,
    color: C.text,
    textAlignVertical: "top",
    flexShrink: 1,
  },
  inputFocused: { borderColor: C.lime },
  inputDisabled: { opacity: 0.75 },
  primary: { marginTop: 18 },
  success: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    backgroundColor: C.successSoft,
    padding: 14,
  },
  successText: { flex: 1, color: C.success, fontSize: 14, fontWeight: "600" },
  error: {
    marginTop: 12,
    borderRadius: 20,
    backgroundColor: C.dangerSoft,
    padding: 16,
  },
  errorText: { color: C.danger, fontSize: 14, lineHeight: 20, flexShrink: 1 },

  // Trip unavailable
  state: {
    marginTop: 24,
    alignItems: "center",
    padding: 24,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  stateIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginBottom: 14,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  stateTitle: { color: C.text, fontSize: 19, fontWeight: "800", letterSpacing: -0.4, flexShrink: 1 },
  stateText: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 6,
    flexShrink: 1,
  },
}));
