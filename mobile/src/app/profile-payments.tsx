import { AppIcon } from "@/components/app-icon";
import { RetryButton } from "@/components/retry-button";
import { Badge, ScreenHeader } from "@/components/ui/kit";
import { PressableScale, Skeleton, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { useState, useCallback } from "react";
import { useRouter, useFocusEffect } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { fetchPassengerPayments, PassengerPayment } from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export default function ProfilePaymentsScreen() {
  const styles = useStyles();
  const C = useColors();
  const [retryVersion, setRetryVersion] = useState(0);
  const router = useRouter();
  const { session } = usePassengerAuth();
  const [payments, setPayments] = useState<PassengerPayment[]>([]);
  const [loading, setLoading] = useState(Boolean(session));
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(
      () => {
        if (!session) return;

        setLoading(true);
        setError(null);
        let active = true;

        fetchPassengerPayments(session)
          .then((response) => {
            if (active) setPayments(response.payments);
          })
          .catch((reason: unknown) => {
            if (active)
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to load payments",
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
      [session, retryVersion],
    ),
  );

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Payments" fallback="/profile" />

        <Animated.View entering={enter(0)}>
          <Text style={styles.subtitle}>
            Payment attempts and settled transactions linked to your bookings.
          </Text>
        </Animated.View>

        {loading ? (
          <View
            style={styles.list}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Loading payments"
          >
            {[0, 1, 2].map((slot) => (
              <View key={slot}>
                {slot ? <View style={styles.divider} /> : null}
                <View style={styles.row}>
                  <Skeleton style={styles.skeletonTile} />
                  <View style={styles.flex}>
                    <Skeleton style={styles.skeletonLine} />
                    <Skeleton style={styles.skeletonMeta} />
                  </View>
                  <Skeleton style={styles.skeletonAmount} />
                </View>
              </View>
            ))}
          </View>
        ) : error ? (
          <Animated.View entering={enter(1)} style={styles.errorCard}>
            <View style={styles.errorHead}>
              <AppIcon name="alert" size={18} color={C.danger} />
              <Text style={styles.errorTitle}>Couldn’t load payments</Text>
            </View>
            <>
              <Text style={styles.errorText}>{error}</Text>
              <RetryButton onPress={() => setRetryVersion((v) => v + 1)} />
            </>
          </Animated.View>
        ) : payments.length ? (
          <Animated.View entering={enter(1)} style={styles.list}>
            {payments.map((payment, index) => {
              const settled = payment.status === "Settled";
              return (
                <View key={payment.reference}>
                  {index ? <View style={styles.divider} /> : null}
                  <PressableScale
                    scaleTo={0.98}
                    accessibilityRole="button"
                    onPress={() =>
                      router.push({
                        pathname: "/payment/[id]",
                        params: { id: payment.bookingId },
                      })
                    }
                    style={styles.row}
                  >
                    <View style={[styles.rowIcon, settled && styles.rowIconSettled]}>
                      <AppIcon
                        name={settled ? "check" : "receipt"}
                        size={17}
                        color={settled ? C.success : C.muted}
                      />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.route}>{payment.route}</Text>
                      <Text style={styles.meta}>
                        {payment.reference} · {formatDate(payment.createdAt)}
                      </Text>
                      <Text style={styles.method}>{payment.method}</Text>
                    </View>
                    <View style={styles.right}>
                      <Text style={styles.amount}>{payment.amount}</Text>
                      <View>
                        <Badge label={payment.status} tone={settled ? "success" : "warning"} />
                      </View>
                    </View>
                  </PressableScale>
                </View>
              );
            })}
          </Animated.View>
        ) : (
          <Animated.View entering={enter(1)} style={styles.stateCard}>
            <View style={styles.stateIcon}>
              <AppIcon name="receipt" size={24} color={C.primary} />
            </View>
            <Text style={styles.stateTitle}>No payment history yet</Text>
            <Text style={styles.stateText}>
              Payments will appear here after you start a booking checkout.
            </Text>
          </Animated.View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  page: Design.page,
  flex: { flex: 1 },
  subtitle: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 12,
    marginBottom: 16,
  },

  stateCard: {
    minHeight: 200,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    boxShadow: t.shadow.card,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  stateIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  stateTitle: {
    color: C.text,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.4,
    marginTop: 14,
  },
  stateText: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 4,
    maxWidth: 300,
  },

  errorCard: {
    borderWidth: 1,
    borderColor: t.dark ? "rgba(255, 138, 128, 0.25)" : "#FECDCA",
    backgroundColor: C.dangerSoft,
    borderRadius: Design.radius.card,
    padding: 16,
  },
  errorHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  errorTitle: { flexShrink: 1, color: C.danger, fontSize: 16, fontWeight: "800" },
  errorText: { color: C.text, fontSize: 14, lineHeight: 21, marginTop: 6 },

  list: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    boxShadow: t.shadow.card,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 72,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: C.surface,
  },
  divider: { height: 1, marginLeft: 64, backgroundColor: C.divider },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  rowIconSettled: { backgroundColor: C.successSoft },
  route: { color: C.text, fontSize: 15, fontWeight: "600" },
  meta: { color: C.muted, fontSize: 12.5, lineHeight: 18, marginTop: 2 },
  method: { color: C.primary, fontSize: 13, fontWeight: "600", marginTop: 3 },
  right: { alignItems: "flex-end", gap: 6 },
  amount: {
    color: C.text,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.5,
    fontVariant: ["tabular-nums"],
  },

  skeletonTile: { width: 36, height: 36, borderRadius: 12 },
  skeletonLine: { width: "70%", height: 13 },
  skeletonMeta: { width: "45%", height: 10, marginTop: 6 },
  skeletonAmount: { width: 56, height: 18, borderRadius: 8 },
}));
