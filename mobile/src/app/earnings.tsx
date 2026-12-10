import { AppIcon } from "@/components/app-icon";
import {
  Badge,
  Button,
  ScreenHeader,
  SectionHeader,
  type BadgeTone,
} from "@/components/ui/kit";
import { Skeleton, enter } from "@/components/ui/motion";
import { EarningsBars } from "@/components/earnings-bars";
import { Design, VOLT } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { useState, useCallback } from "react";
import { useRouter, useFocusEffect } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { DriverEarnings, fetchDriverEarnings } from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

/** Payout statuses shown with the kit's Badge tones. */
function payoutTone(status: string): BadgeTone {
  const value = status.toLowerCase();
  if (["paid", "settled", "completed", "complete"].includes(value))
    return "success";
  if (
    ["failed", "cancelled", "canceled", "reversed", "refunded", "rejected"].includes(
      value,
    )
  )
    return "danger";
  if (["processing", "pending", "queued", "in review"].includes(value))
    return "warning";
  return "neutral";
}

/** Height of the tallest bar in the monthly chart. */
const CHART_HEIGHT = 132;

export default function EarningsScreen() {
  const styles = useStyles();
  const C = useColors();
  const [retryVersion, setRetryVersion] = useState(0);
  const router = useRouter();
  const { session } = usePassengerAuth();
  const [data, setData] = useState<DriverEarnings | null>(null);
  const [loading, setLoading] = useState(Boolean(session));
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(
      () => {
        if (!session) return;
        setLoading(true);
        setError(null);
        let active = true;
        fetchDriverEarnings(session)
          .then((r) => {
            if (active) setData(r.earnings);
          })
          .catch((reason: unknown) => {
            if (active)
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to load earnings",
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
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader onBack={() => router.back()} />
        <Animated.View entering={enter(0)}>
          <Text style={styles.eyebrow}>DRIVER · EARNINGS</Text>
          <Text style={styles.title} accessibilityRole="header">
            Earnings
          </Text>
          <Text style={styles.subtitle}>
            Paid bookings from your trips, month by month.
          </Text>
        </Animated.View>
        {loading ? (
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Loading earnings"
          >
            <Skeleton style={styles.skeletonHero} />
            <Skeleton style={styles.skeletonChart} />
            <Skeleton style={styles.skeletonLabel} />
            <Skeleton style={styles.skeletonList} />
          </View>
        ) : error ? (
          <Animated.View entering={enter(1)} style={styles.stateCard}>
            <View style={styles.stateIcon}>
              <AppIcon name="wallet" size={24} color={C.primary} />
            </View>
            <Text style={styles.stateTitle}>Earnings unavailable</Text>
            <Text style={styles.stateText}>{error}</Text>
            <Button
              label="Try again"
              variant="outline"
              onPress={() => setRetryVersion((v) => v + 1)}
              style={styles.stateButton}
            />
          </Animated.View>
        ) : data ? (
          <>
            <Animated.View entering={enter(1)} style={styles.hero}>
              <View style={styles.heroTop}>
                <View style={styles.heroIcon}>
                  <AppIcon name="wallet" size={18} color={C.lime} />
                </View>
                <Text style={styles.heroLabel}>Total earnings</Text>
              </View>
              <Text
                style={styles.total}
                numberOfLines={1}
                adjustsFontSizeToFit
                accessibilityLabel={`Total earnings ${data.total}`}
              >
                {data.total}
              </Text>
              <View style={styles.monthPill}>
                <AppIcon name="trend" size={15} color={C.lime} />
                <Text style={styles.monthPillText} numberOfLines={1}>
                  {data.thisMonth} this month
                </Text>
              </View>
            </Animated.View>

            <Animated.View entering={enter(2)} style={styles.chartCard}>
              <View style={styles.chartHead}>
                <Text style={styles.chartTitle}>Monthly earnings</Text>
                <Text style={styles.chartNote}>
                  Last {data.chart.length} months
                </Text>
              </View>
              <View style={styles.chart}>
                <EarningsBars chart={data.chart} height={CHART_HEIGHT} />
              </View>
            </Animated.View>

            <Animated.View entering={enter(3)}>
              <SectionHeader title="Recent payouts" />
              {data.payouts.length ? (
                <View style={styles.list}>
                  {data.payouts.map((p, index) => (
                    <View key={p.reference}>
                      <View
                        style={styles.row}
                        accessible
                        accessibilityLabel={`${p.route}, ${dateLabel(p.createdAt)}, ${p.amount}, ${p.status}`}
                      >
                        <View style={styles.rowIcon}>
                          <AppIcon name="receipt" size={18} color={C.primary} />
                        </View>
                        <View style={styles.flex}>
                          <Text style={styles.route} numberOfLines={2}>
                            {p.route}
                          </Text>
                          <Text style={styles.date} numberOfLines={1}>
                            {dateLabel(p.createdAt)} · {p.reference}
                          </Text>
                        </View>
                        <View style={styles.rowEnd}>
                          <Text style={styles.amount} numberOfLines={1}>
                            {p.amount}
                          </Text>
                          <Badge label={p.status} tone={payoutTone(p.status)} />
                        </View>
                      </View>
                      {index < data.payouts.length - 1 ? (
                        <View style={styles.divider} />
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : (
                <View style={styles.stateCard}>
                  <View style={styles.stateIcon}>
                    <AppIcon name="receipt" size={24} color={C.primary} />
                  </View>
                  <Text style={styles.stateTitle}>No settled earnings yet</Text>
                  <Text style={styles.stateText}>
                    Completed paid bookings from your trips will appear here.
                  </Text>
                </View>
              )}
            </Animated.View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  page: Design.page,
  flex: { flex: 1 },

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
    marginTop: 4,
  },
  subtitle: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },

  // Lime hero: the total.
  hero: {
    marginTop: 22,
    padding: 20,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: C.lime,
    backgroundImage: VOLT,
    boxShadow: t.shadow.button,
  },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  heroIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.onLime,
    alignItems: "center",
    justifyContent: "center",
  },
  heroLabel: { color: C.onLime, fontSize: 14, fontWeight: "700" },
  total: {
    color: C.onLime,
    fontSize: 42,
    lineHeight: 50,
    fontWeight: "800",
    letterSpacing: -1.6,
    marginTop: 16,
    fontVariant: ["tabular-nums"],
  },
  monthPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Design.radius.pill,
    backgroundColor: C.onLime,
  },
  monthPillText: { color: C.lime, fontSize: 13, fontWeight: "700" },

  // Monthly bar chart.
  chartCard: {
    marginTop: 14,
    padding: 18,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  chartHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 12,
  },
  chartTitle: { color: C.text, fontSize: 16, fontWeight: "800", letterSpacing: -0.3 },
  chartNote: { color: C.muted, fontSize: 12, fontWeight: "600" },
  chart: { marginTop: 14 },

  // Payout receipts.
  list: {
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
    overflow: "hidden",
  },
  row: {
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  route: { color: C.text, fontSize: 15, fontWeight: "700" },
  date: { color: C.muted, fontSize: 13, marginTop: 3 },
  rowEnd: { alignItems: "flex-end", gap: 6 },
  amount: {
    color: C.text,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.4,
    fontVariant: ["tabular-nums"],
  },
  divider: { height: 1, marginLeft: 68, backgroundColor: C.divider },

  // Error and empty states.
  stateCard: {
    marginTop: 22,
    alignItems: "center",
    paddingHorizontal: 22,
    paddingVertical: 28,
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
    marginBottom: 16,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  stateTitle: {
    color: C.text,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.4,
    textAlign: "center",
  },
  stateText: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 6,
    textAlign: "center",
    maxWidth: 300,
  },
  stateButton: { alignSelf: "stretch", marginTop: 20 },

  // Loading placeholders.
  skeletonHero: { height: 178, borderRadius: 28, marginTop: 22 },
  skeletonChart: { height: 236, borderRadius: Design.radius.card, marginTop: 14 },
  skeletonLabel: { width: 150, height: 18, borderRadius: 9, marginTop: 30 },
  skeletonList: { height: 220, borderRadius: Design.radius.card, marginTop: 14 },
}));
