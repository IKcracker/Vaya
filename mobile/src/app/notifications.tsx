import { RetryButton } from "@/components/retry-button";
import { AppIcon, type AppIconName } from "@/components/app-icon";
import { ScreenHeader } from "@/components/ui/kit";
import { Skeleton, enter } from "@/components/ui/motion";
import { themedStyles, useColors } from "@/hooks/use-design";
import { haptic } from "@/lib/haptics";
import { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { useFocusEffect } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { fetchMobileNotifications, MobileNotification } from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

const DAY = 24 * 60 * 60 * 1000;
const SNAP = { damping: 22, stiffness: 260, mass: 0.9, reduceMotion: ReduceMotion.System };
const TAB_PAD = 4;
const TABS = [
  { value: "all", label: "All" },
  { value: "recent", label: "Last 24h" },
] as const;
type Tab = (typeof TABS)[number]["value"];

function iconFor(kind: string): AppIconName {
  if (kind === "payment") return "card";
  if (kind === "verification") return "shield";
  return "car";
}
function isSuccessKind(kind: string) {
  return kind === "payment" || kind === "verification";
}
function relative(value: string) {
  const diff = Math.max(0, Date.now() - new Date(value).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return mins <= 1 ? "now" : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export default function NotificationsScreen() {
  const styles = useStyles();
  const C = useColors();
  const [retryVersion, setRetryVersion] = useState(0);
  const { session } = usePassengerAuth();
  const [items, setItems] = useState<MobileNotification[]>([]);
  const [loading, setLoading] = useState(Boolean(session));
  const [tab, setTab] = useState<Tab>("all");
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  useFocusEffect(
    useCallback(
      () => {
        if (!session) return;
        setLoading(true);
        setError(null);
        let active = true;
        fetchMobileNotifications(session)
          .then((r) => {
            if (active) setItems(r.notifications);
          })
          .catch((reason: unknown) => {
            if (active)
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to load notifications",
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
  const visible = useMemo(
    () =>
      tab === "all"
        ? items
        : items.filter(
            (item) =>
              now - new Date(item.createdAt).getTime() < DAY,
          ),
    [items, now, tab],
  );

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Notifications" />
        <Animated.View entering={enter(0)}>
          <Tabs value={tab} onChange={setTab} />
        </Animated.View>
        {loading ? (
          <View style={styles.list} accessibilityLabel="Loading notifications">
            {[0, 1, 2, 3].map((slot) => (
              <View key={slot}>
                <View style={styles.row}>
                  <Skeleton style={styles.skeletonIcon} />
                  <View style={styles.flex}>
                    <Skeleton style={styles.skeletonTitle} />
                    <Skeleton style={styles.skeletonText} />
                  </View>
                </View>
                {slot < 3 ? <View style={styles.divider} /> : null}
              </View>
            ))}
          </View>
        ) : error ? (
          <View style={styles.error}>
            <>
              <View style={styles.errorHead}>
                <AppIcon name="alert" size={18} color={C.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
              <RetryButton onPress={() => setRetryVersion((v) => v + 1)} />
            </>
          </View>
        ) : visible.length ? (
          <Animated.View entering={enter(1)} style={styles.list}>
            {visible.map((item, index) => {
              const fresh = now - new Date(item.createdAt).getTime() < DAY;
              const success = isSuccessKind(item.kind);
              const when = relative(item.createdAt);
              return (
                <View key={item.id}>
                  <View
                    accessible
                    accessibilityLabel={`${fresh ? "New. " : ""}${item.title}. ${item.text}. ${when}`}
                    style={[styles.row, fresh && styles.rowFresh]}
                  >
                    <View style={[styles.icon, success ? styles.iconSuccess : styles.iconAccent]}>
                      <AppIcon name={iconFor(item.kind)} size={18} color={success ? C.success : C.primary} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={[styles.rowTitle, fresh && styles.rowTitleFresh]}>{item.title}</Text>
                      <Text style={styles.rowText}>{item.text}</Text>
                    </View>
                    <View style={styles.meta}>
                      <Text style={[styles.time, fresh && styles.timeFresh]}>{when}</Text>
                      {fresh ? <View style={styles.dot} /> : null}
                    </View>
                  </View>
                  {index < visible.length - 1 ? <View style={styles.divider} /> : null}
                </View>
              );
            })}
          </Animated.View>
        ) : (
          <Animated.View entering={enter(1)} style={styles.state}>
            <View style={styles.emptyIcon}>
              <AppIcon name="bell" size={28} color={C.primary} />
            </View>
            <Text style={styles.emptyTitle}>No notifications yet</Text>
            <Text style={styles.emptyText}>
              Trip, payment and verification updates will appear here.
            </Text>
          </Animated.View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** All / Last 24h, with a fill that springs to the chosen tab. */
function Tabs({ value, onChange }: { value: Tab; onChange: (value: Tab) => void }) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const placedFor = useRef(0);
  const index = Math.max(
    0,
    TABS.findIndex((item) => item.value === value),
  );
  const segment = width > 0 ? (width - TAB_PAD * 2) / TABS.length : 0;

  useEffect(() => {
    if (!segment) return;
    const target = index * segment;
    if (placedFor.current !== segment) {
      placedFor.current = segment;
      x.set(target);
    } else {
      x.set(withSpring(target, SNAP));
    }
  }, [index, segment, x]);

  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View
      style={styles.tabs}
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width;
        if (Math.abs(next - width) > 0.5) setWidth(next);
      }}
    >
      {segment ? (
        <Animated.View pointerEvents="none" style={[styles.tabIndicator, { width: segment }, indicator]} />
      ) : null}
      {TABS.map((item) => {
        const selected = item.value === value;
        return (
          <Pressable
            key={item.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) haptic.select();
              onChange(item.value);
            }}
            style={styles.tab}
          >
            <Text style={[styles.tabText, selected && styles.tabTextActive]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  page: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 40,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  tabs: {
    marginTop: 16,
    flexDirection: "row",
    backgroundColor: C.field,
    padding: TAB_PAD,
    borderRadius: 16,
  },
  tabIndicator: {
    position: "absolute",
    top: TAB_PAD,
    bottom: TAB_PAD,
    left: TAB_PAD,
    borderRadius: 12,
    backgroundColor: C.lime,
    boxShadow: t.shadow.button,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  tabText: { color: C.muted, fontSize: 14, fontWeight: "600" },
  tabTextActive: { color: C.onLime, fontWeight: "700" },
  list: {
    marginTop: 16,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 24,
    boxShadow: t.shadow.card,
    overflow: "hidden",
  },
  row: {
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  rowFresh: { backgroundColor: t.dark ? "rgba(255, 107, 44, 0.07)" : "rgba(255, 107, 44, 0.05)" },
  divider: { height: 1, marginLeft: 66, backgroundColor: C.divider },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  iconAccent: { backgroundColor: C.limeSoft },
  iconSuccess: { backgroundColor: C.successSoft },
  rowTitle: { color: C.text, fontSize: 15, fontWeight: "600" },
  rowTitleFresh: { fontWeight: "800" },
  rowText: { color: C.muted, fontSize: 13.5, lineHeight: 19, marginTop: 2 },
  meta: { alignItems: "flex-end", alignSelf: "flex-start", gap: 8, paddingTop: 2 },
  time: { color: C.placeholder, fontSize: 12, fontWeight: "600" },
  timeFresh: { color: C.primary, fontWeight: "700" },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.lime },
  skeletonIcon: { width: 40, height: 40, borderRadius: 14 },
  skeletonTitle: { width: "50%", height: 14, borderRadius: 7 },
  skeletonText: { width: "80%", height: 10, borderRadius: 5, marginTop: 8 },
  state: {
    minHeight: 260,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  emptyIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: { color: C.text, fontSize: 19, fontWeight: "800", letterSpacing: -0.4 },
  emptyText: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 6,
    maxWidth: 300,
  },
  error: {
    marginTop: 16,
    borderRadius: 20,
    backgroundColor: C.dangerSoft,
    padding: 16,
  },
  errorHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  errorText: { flex: 1, color: C.danger, fontSize: 14, lineHeight: 20 },
}));
