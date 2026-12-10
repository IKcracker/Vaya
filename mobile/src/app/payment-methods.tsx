import { AppIcon } from "@/components/app-icon";
import { RetryButton } from "@/components/retry-button";
import { Badge, ScreenHeader } from "@/components/ui/kit";
import { PressableScale, Skeleton, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { useMemo, useState, useCallback } from "react";
import { useRouter, useFocusEffect } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { fetchPassengerPayments, PassengerPayment } from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

export default function PaymentMethodsScreen() {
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
          .then((r) => {
            if (active) setPayments(r.payments);
          })
          .catch((reason: unknown) => {
            if (active)
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to load payment activity",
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
  const methods = useMemo(
    () => Array.from(new Set(payments.map((p) => p.method).filter(Boolean))),
    [payments],
  );
  const recent = payments.slice(0, 8);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Payment Methods" fallback="/profile" />
        <Animated.View entering={enter(0)} style={styles.notice}>
          <View pointerEvents="none" style={styles.noticeGlow} />
          <View style={styles.noticeIcon}>
            <AppIcon name="lock" size={18} color={C.onLime} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.noticeTitle}>Secure checkout</Text>
            <Text style={styles.noticeText}>
              Vaya uses PayFast for payment processing. You pay on PayFast&apos;s
              secure page, and card details are never stored by Vaya.
            </Text>
          </View>
        </Animated.View>
        {loading ? (
          <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading payment activity">
            <Skeleton style={styles.skeletonLabel} />
            <Skeleton style={styles.skeletonCard} />
            <Skeleton style={styles.skeletonLabel} />
            <Skeleton style={styles.skeletonList} />
          </View>
        ) : error ? (
          <View style={styles.error}>
            <>
              <Text style={styles.errorText}>{error}</Text>
              <RetryButton onPress={() => setRetryVersion((v) => v + 1)} />
            </>
          </View>
        ) : (
          <>
            <Animated.View entering={enter(1)}>
              <Text style={styles.section}>AVAILABLE CHECKOUT</Text>
              <View style={styles.list}>
                <View style={styles.row}>
                  <View style={styles.brand}>
                    <Text style={styles.brandText}>P</Text>
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.number}>PayFast</Text>
                    <Text style={styles.meta}>
                      Card, Instant EFT and other South African methods
                    </Text>
                  </View>
                  <View>
                    <Badge label="Active" tone="success" />
                  </View>
                </View>
              </View>
            </Animated.View>
            <Animated.View entering={enter(2)}>
              <Text style={styles.section}>PAYMENT ACTIVITY</Text>
              {payments.length ? (
                <View style={styles.list}>
                  {recent.map((p, index) => (
                    <View key={p.reference}>
                      {index ? <View style={styles.divider} /> : null}
                      <PressableScale
                        scaleTo={0.98}
                        accessibilityRole="button"
                        onPress={() =>
                          router.push({
                            pathname: "/payment/[id]",
                            params: { id: p.bookingId },
                          })
                        }
                        style={styles.row}
                      >
                        <View style={[styles.brand, styles.brandMuted]}>
                          <Text style={[styles.brandText, styles.brandTextMuted]}>
                            {p.method.slice(0, 1).toUpperCase()}
                          </Text>
                        </View>
                        <View style={styles.flex}>
                          <Text style={styles.number}>
                            {p.amount} · {p.route}
                          </Text>
                          <Text style={styles.meta}>
                            {p.method} · {p.status}
                          </Text>
                        </View>
                        <AppIcon name="chevron" size={15} color={C.placeholder} />
                      </PressableScale>
                    </View>
                  ))}
                </View>
              ) : (
                <View style={styles.state}>
                  <View style={styles.stateIcon}>
                    <AppIcon name="receipt" size={22} color={C.primary} />
                  </View>
                  <Text style={styles.emptyTitle}>No payments yet</Text>
                  <Text style={styles.emptyText}>
                    Your real checkout history will appear here after your first
                    booking.
                  </Text>
                </View>
              )}
              {methods.length > 1 ? (
                <Text style={styles.methods}>
                  Previously used: {methods.join(", ")}
                </Text>
              ) : null}
            </Animated.View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  page: Design.page,
  flex: { flex: 1 },
  notice: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 18,
    borderRadius: Design.radius.card,
    overflow: "hidden",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  noticeGlow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundImage: `radial-gradient(circle at 0% 0%, rgba(255, 107, 44, ${t.dark ? 0.26 : 0.16}) 0%, rgba(255, 107, 44, 0) 60%)`,
  },
  noticeIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: C.lime,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: t.shadow.button,
  },
  noticeTitle: {
    color: C.text,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  noticeText: {
    color: C.muted,
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 3,
  },
  section: {
    color: C.muted,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.6,
    marginTop: 26,
    marginBottom: 10,
    marginLeft: 4,
  },
  list: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: Design.radius.card,
    boxShadow: t.shadow.card,
    overflow: "hidden",
  },
  row: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: C.surface,
  },
  divider: { height: 1, marginLeft: 68, backgroundColor: C.divider },
  brand: {
    width: 40,
    height: 30,
    borderRadius: 9,
    backgroundColor: C.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  brandMuted: { backgroundColor: C.field },
  brandText: {
    color: C.lime,
    fontSize: 15,
    fontWeight: "800",
  },
  brandTextMuted: { color: C.text },
  number: { color: C.text, fontSize: 15, fontWeight: "600" },
  meta: { color: C.muted, fontSize: 12.5, marginTop: 2 },
  state: {
    minHeight: 180,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  stateIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { color: C.text, fontSize: 18, fontWeight: "800", letterSpacing: -0.4, marginTop: 14 },
  emptyText: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 4,
    maxWidth: 300,
  },
  methods: {
    color: C.muted,
    fontSize: 13.5,
    textAlign: "center",
    marginTop: 14,
  },
  error: {
    marginTop: 14,
    borderRadius: 20,
    backgroundColor: C.dangerSoft,
    padding: 16,
  },
  errorText: { color: C.danger, fontSize: 14, lineHeight: 21 },

  skeletonLabel: { width: 150, height: 12, borderRadius: 6, marginTop: 30, marginBottom: 12 },
  skeletonCard: { height: 66, borderRadius: Design.radius.card },
  skeletonList: { height: 200, borderRadius: Design.radius.card },
}));
