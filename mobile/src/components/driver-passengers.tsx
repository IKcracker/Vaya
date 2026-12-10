import { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { AppIcon } from "@/components/app-icon";
import { Badge, type BadgeTone } from "@/components/ui/kit";
import { PressableScale, Skeleton } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { DriverTripPassenger, fetchDriverTripPassengers } from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";
import { RetryButton } from "./retry-button";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Badge colour for a booking's status line. */
function statusTone(label: string): BadgeTone {
  switch (label.toLowerCase()) {
    case "confirmed":
    case "paid":
      return "success";
    case "pending":
    case "awaiting payment":
      return "warning";
    case "cancelled":
    case "rejected":
    case "failed":
      return "danger";
    case "completed":
      return "neutral";
    default:
      return "lime";
  }
}

export function DriverPassengers({ tripId, version }: { tripId: string; version: number }) {
  const styles = useStyles();
  const C = useColors();
  const { session } = usePassengerAuth();
  const router = useRouter();
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<DriverTripPassenger[]>([]);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    if (!session) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetchDriverTripPassengers(session, tripId).then((response) => {
      if (active) setBookings(response.bookings);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Unable to load passengers");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Reload after lifecycle changes and explicit retries.
  }, [session, tripId, version, retry]));
  const passengers = bookings.filter((booking) => booking.status !== "Cancelled");
  const confirmedSeats = passengers.filter((booking) => booking.paymentStatus === "Paid")
    .reduce((sum, booking) => sum + booking.seats, 0);
  const loaded = !loading && !error;
  return <View style={styles.card}>
    <View style={styles.head}>
      <View style={styles.headIcon}>
        <AppIcon name="people" size={18} color={C.primary} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.title} accessibilityRole="header">Passengers</Text>
        {loaded ? <Text style={styles.copy}>{confirmedSeats} paid seat{confirmedSeats === 1 ? "" : "s"} ready for boarding</Text> : null}
      </View>
      {loaded ? <Pressable accessibilityRole="button" accessibilityLabel="Refresh passengers"
        onPress={() => setRetry((value) => value + 1)}
        style={({ pressed }) => [styles.refresh, pressed && styles.pressed]}>
        <Text style={styles.refreshText}>Refresh</Text>
      </Pressable> : null}
    </View>
    {loading ? <View accessible accessibilityLabel="Loading passengers">
      {[0, 1].map((item) => <View key={item} style={[styles.row, styles.rowDivider]}>
        <Skeleton style={styles.skeletonAvatar} />
        <View style={styles.detail}>
          <Skeleton style={styles.skeletonName} />
          <Skeleton style={styles.skeletonMeta} />
        </View>
      </View>)}
    </View> : error ? <View style={styles.error}>
      <View style={styles.errorHead}>
        <AppIcon name="alert" size={17} color={C.danger} />
        <Text style={styles.errorText}>{error}</Text>
      </View>
      <RetryButton onPress={() => setRetry((value) => value + 1)} />
    </View> : passengers.length ? passengers.map((booking) => {
      const label = booking.paymentStatus === "Paid" ? booking.status : "Awaiting payment";
      return <View key={booking.id} style={[styles.row, styles.rowDivider]}>
        <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={styles.avatarText}>{initials(booking.name)}</Text>
        </View>
        <View style={styles.detail}>
          <Text style={styles.name} numberOfLines={1}>{booking.name}</Text>
          <View style={styles.metaRow}>
            <Badge label={label} tone={statusTone(label)} />
            <Text style={styles.meta}>{booking.seats} seat{booking.seats === 1 ? "" : "s"}</Text>
          </View>
          <Text style={styles.reference} numberOfLines={1}>{booking.id}</Text>
        </View>
        <PressableScale scaleTo={0.92} accessibilityRole="button" accessibilityLabel={`Message ${booking.name}`}
          onPress={() => router.push({ pathname: "/conversation/[email]", params: { email: booking.email, tripId, name: booking.name } })}
          style={styles.message}>
          <AppIcon name="chat" size={19} color={C.text} />
        </PressableScale>
      </View>;
    }) : <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <AppIcon name="seat" size={18} color={C.primary} />
      </View>
      <Text style={styles.emptyText}>No passengers have reserved seats yet.</Text>
    </View>}
  </View>;
}

const useStyles = themedStyles((C, t) => ({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  card: {
    padding: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingBottom: 4 },
  headIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { color: C.text, fontSize: 17, fontWeight: "800", letterSpacing: -0.3 },
  copy: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  refresh: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
  refreshText: { color: C.primary, fontSize: 13, fontWeight: "700" },

  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 12 },
  rowDivider: { borderTopWidth: 1, borderTopColor: C.divider, marginTop: 8 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: C.primaryDark, fontSize: 14, fontWeight: "800" },
  detail: { flex: 1, minWidth: 0, gap: 4 },
  name: { color: C.text, fontSize: 15, fontWeight: "700", letterSpacing: -0.2 },
  metaRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  meta: { color: C.muted, fontSize: 13, fontWeight: "600" },
  reference: { color: C.placeholder, fontSize: 12 },
  message: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },

  skeletonAvatar: { width: 42, height: 42, borderRadius: 21 },
  skeletonName: { width: "55%", height: 15, borderRadius: 7 },
  skeletonMeta: { width: "35%", height: 12, borderRadius: 6 },

  error: { marginTop: 12, padding: 14, borderRadius: 18, backgroundColor: C.dangerSoft },
  errorHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  errorText: { flex: 1, color: C.danger, fontSize: 13.5, lineHeight: 20, fontWeight: "600" },

  empty: {
    marginTop: 12,
    paddingVertical: 16,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: C.field,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  emptyIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: { flex: 1, color: C.muted, fontSize: 13.5, lineHeight: 19 },
}));
