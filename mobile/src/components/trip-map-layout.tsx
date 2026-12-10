import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import {
  GestureDetector,
  GestureHandlerRootView,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  ReduceMotion,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { AppIcon } from "@/components/app-icon";
import { RouteMap, RouteMapFallback } from "@/components/route-map";
import { IconButton } from "@/components/ui/kit";
import { Skeleton, enter } from "@/components/ui/motion";
import type { RoutePreview } from "@/lib/api";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { haptic } from "@/lib/haptics";

type Props = {
  route: RoutePreview | null;
  from: string;
  to: string;
  message?: string | null;
  title: string;
  subtitle: string;
  status?: string;
  driver?: boolean;
  liveLocation?: {
    latitude: number;
    longitude: number;
    heading?: number | null;
    isFresh?: boolean;
  } | null;
  footer: ReactNode;
  children: ReactNode;
};

const SPRING = { damping: 26, stiffness: 260, mass: 0.9, reduceMotion: ReduceMotion.System };
/** How far ahead, in seconds, a flick carries the sheet when choosing where it rests. */
const FLICK = 0.2;
/** Room kept above a fully open sheet so the back button stays visible. */
const TOP_GAP = 76;

/**
 * The heights the sheet rests at: peek (summary and action), half and almost full screen.
 * Stops that would sit too close together on a short screen are dropped.
 */
function sheetStops(height: number) {
  const peek = Math.min(height - 100, Math.max(250, Math.min(300, height * 0.34)));
  const full = height - TOP_GAP;
  const half = Math.round(height * 0.6);
  if (half > peek + 60 && half < full - 60) return [peek, half, full];
  return full > peek + 40 ? [peek, full] : [peek];
}

function nearest(stops: number[], value: number) {
  "worklet";
  let best = 0;
  for (let i = 1; i < stops.length; i += 1) {
    if (Math.abs(stops[i] - value) < Math.abs(stops[best] - value)) best = i;
  }
  return best;
}

/** Past either end the sheet still follows the finger, but only a quarter as far. */
function resist(value: number, min: number, max: number) {
  "worklet";
  if (value > max) return max + (value - max) * 0.25;
  if (value < min) return min - (min - value) * 0.25;
  return value;
}

/**
 * A trip on the map with a sheet of trip information over it. The sheet rests at
 * peek (summary and the footer action), half or almost full height: drag the top
 * of the sheet to resize it, or tap it to open and close the details (`children`).
 */
export function TripMapLayout({
  route,
  from,
  to,
  message,
  title,
  subtitle,
  status,
  driver = false,
  liveLocation,
  footer,
  children,
}: Props) {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [available, setAvailable] = useState(0);
  const [stop, setStop] = useState(0);
  const height = available || window.height - insets.top - insets.bottom;
  const stops = sheetStops(height);
  const index = Math.min(stop, stops.length - 1);
  const open = index > 0;
  const peek = stops[0];
  const top = stops[stops.length - 1];
  const second = stops[Math.min(1, stops.length - 1)];
  const resizable = stops.length > 1;
  // The map fills the space above the resting sheet; opening the sheet slides it over the map.
  const mapHeight = Math.max(100, height - peek + 22);

  const size = useSharedValue(stops[index]);
  const start = useSharedValue(0);
  const movedAt = useSharedValue(0);

  // Keep the sheet on its stop when the space changes (first layout, rotation, split screen).
  const placed = useRef<string | null>(null);
  const stopsKey = stops.join("|");
  useEffect(() => {
    if (placed.current === stopsKey) return;
    const first = placed.current === null;
    placed.current = stopsKey;
    const target = stops[index];
    size.set(first ? target : withSpring(target, SPRING));
  });

  function goTo(next: number) {
    haptic.select();
    setStop(next);
    size.set(withSpring(stops[next], SPRING));
  }
  function toggle() {
    goTo(open ? 0 : 1);
  }
  function settle(next: number, moved: boolean) {
    if (moved) haptic.select();
    setStop(next);
  }

  const pan = usePanGesture({
    enabled: resizable,
    activeOffsetY: [-6, 6],
    failOffsetX: [-24, 24],
    activeCursor: "grabbing",
    onActivate: (event) => {
      // Catch the sheet where it is, even mid-spring, without a jump.
      cancelAnimation(size);
      start.set(size.get() + event.translationY);
    },
    onUpdate: (event) => {
      movedAt.set(Date.now());
      size.set(resist(start.get() - event.translationY, peek, top));
    },
    onDeactivate: (event) => {
      // A finger that stopped before letting go means "rest here", whatever the last speed was.
      const velocity = Date.now() - movedAt.get() < 90 ? event.velocityY : 0;
      const was = nearest(stops, start.get());
      const next = nearest(stops, size.get() - velocity * FLICK);
      size.set(withSpring(stops[next], { ...SPRING, velocity: -velocity }));
      scheduleOnRN(settle, next, next !== was);
    },
  });
  const tap = useTapGesture({
    enabled: resizable,
    maxDistance: 10,
    runOnJS: true,
    onActivate: () => toggle(),
  });
  const grab = useCompetingGestures(pan, tap);

  const sheetStyle = useAnimatedStyle(() => ({ height: size.get() }));
  // The details fade in as the sheet rises off its peek.
  const detailsStyle = useAnimatedStyle(() => ({
    opacity: interpolate(size.get(), [peek, peek + 70], [0, 1], Extrapolation.CLAMP),
  }));
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: interpolate(size.get(), [peek, second], [-90, 90], Extrapolation.CLAMP) + "deg" },
    ],
  }));
  // The map dims as the sheet covers it, so the open sheet reads as the focus.
  const scrimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(size.get(), [second, top], [0, 0.32], Extrapolation.CLAMP),
  }));

  return (
    <GestureHandlerRootView style={styles.safe}>
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <View
          style={styles.canvas}
          onLayout={(event) => setAvailable(event.nativeEvent.layout.height)}
        >
          <View style={{ height: mapHeight }}>
            {route ? (
              <RouteMap
                route={route}
                from={from}
                to={to}
                height={mapHeight}
                edgeToEdge
                liveLocation={liveLocation}
              />
            ) : (
              <RouteMapFallback
                from={from}
                to={to}
                message={message ?? "Loading road route…"}
                height={mapHeight}
                edgeToEdge
              />
            )}
          </View>
          <Animated.View pointerEvents="none" style={[styles.scrim, scrimStyle]} />
          <View style={styles.header} pointerEvents="box-none">
            <View style={styles.back}>
              <IconButton
                icon="back"
                size={48}
                accessibilityLabel="Go back"
                onPress={() =>
                  router.canGoBack() ? router.back() : router.replace("/")
                }
              />
            </View>
            <View style={[styles.role, driver && styles.driverRole]}>
              <View style={styles.roleDot} />
              <Text style={[styles.roleText, driver && styles.driverRoleText]}>
                {driver ? "Driver · Manage ride" : "Your ride"}
              </Text>
            </View>
          </View>
          <Animated.View style={[styles.sheet, styles.dock, sheetStyle]}>
            <GestureDetector gesture={grab}>
              <View collapsable={false}>
                <View
                  style={styles.handleButton}
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel={open ? "Show more map" : "Show trip details"}
                  accessibilityHint={resizable ? "Drag up or down to resize the trip sheet" : undefined}
                  accessibilityState={{ expanded: open }}
                  accessibilityActions={[{ name: "activate" }]}
                  onAccessibilityAction={(event) => {
                    if (event.nativeEvent.actionName === "activate") toggle();
                  }}
                >
                  <View style={styles.handle} />
                  <View style={styles.expand}>
                    <Text style={styles.expandText}>
                      {open ? "More map" : "Trip details"}
                    </Text>
                    <Animated.View style={chevronStyle}>
                      <AppIcon name="chevron" size={13} color={C.muted} />
                    </Animated.View>
                  </View>
                </View>
                <Animated.View entering={enter(0)} style={styles.summary}>
                  <View style={styles.titleRow}>
                    <Text style={styles.title} numberOfLines={2}>
                      {title}
                    </Text>
                    {status ? (
                      <View style={[styles.badge, driver && styles.driverBadge]}>
                        <Text
                          style={[styles.badgeText, driver && styles.driverBadgeText]}
                          numberOfLines={1}
                        >
                          {status}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.subtitle} numberOfLines={2}>
                    {subtitle}
                  </Text>
                </Animated.View>
              </View>
            </GestureDetector>
            <Animated.View
              style={[styles.details, detailsStyle]}
              pointerEvents={open ? "auto" : "none"}
              accessibilityElementsHidden={!open}
              importantForAccessibility={open ? "auto" : "no-hide-descendants"}
            >
              <ScrollView
                style={styles.details}
                contentContainerStyle={styles.detailContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {children}
              </ScrollView>
            </Animated.View>
            <View style={styles.footer}>{footer}</View>
          </Animated.View>
        </View>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

/** The layout's shape (map above, sheet below) while a trip is loading. */
export function TripMapLayoutSkeleton({ label = "Loading trip" }: { label?: string }) {
  const styles = useStyles();
  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.canvas} accessible accessibilityLabel={label}>
        <Skeleton style={styles.skeletonMap} />
        <View style={[styles.sheet, styles.skeletonSheet]}>
          <View style={styles.handleButton}>
            <View style={styles.handle} />
          </View>
          <Skeleton style={styles.skeletonTitle} />
          <Skeleton style={styles.skeletonLine} />
          <View style={styles.details} />
          <Skeleton style={styles.skeletonButton} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  canvas: { flex: 1, overflow: "hidden" },
  scrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#000000",
  },
  header: {
    position: "absolute",
    top: 14,
    left: 20,
    right: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  back: { borderRadius: 24, boxShadow: t.shadow.float },
  role: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: Design.radius.pill,
    paddingHorizontal: 15,
    minHeight: 40,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.float,
  },
  driverRole: { backgroundColor: C.ink, borderColor: C.ink },
  roleDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.mark },
  roleText: { fontSize: 13, fontWeight: "700", color: C.text },
  driverRoleText: { color: C.lime },

  // The sheet: same feel as the home screen's sheets.
  sheet: {
    borderTopLeftRadius: Design.radius.sheet,
    borderTopRightRadius: Design.radius.sheet,
    backgroundColor: C.surface,
    paddingHorizontal: 20,
    borderWidth: t.dark ? 1 : 0,
    borderBottomWidth: 0,
    borderColor: C.border,
    boxShadow: t.shadow.float,
  },
  // Pinned to the bottom so it grows upwards over the map.
  dock: { position: "absolute", left: 0, right: 0, bottom: 0 },
  handleButton: {
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingTop: 8,
    paddingBottom: 2,
  },
  handle: {
    width: 38,
    height: 5,
    borderRadius: 3,
    backgroundColor: C.placeholder,
    opacity: 0.35,
  },
  expand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingLeft: 11,
    paddingRight: 8,
    paddingVertical: 4,
    borderRadius: Design.radius.pill,
    backgroundColor: C.field,
  },
  expandText: { fontSize: 12, fontWeight: "700", color: C.muted },
  summary: { paddingTop: 8, paddingBottom: 12 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  title: {
    flex: 1,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "800",
    color: C.text,
    letterSpacing: -0.7,
  },
  subtitle: { fontSize: 13, lineHeight: 19, color: C.muted, marginTop: 6 },
  badge: {
    maxWidth: "45%",
    marginTop: 2,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Design.radius.pill,
    backgroundColor: C.limeSoft,
  },
  driverBadge: { backgroundColor: C.ink },
  badgeText: { fontSize: 12, fontWeight: "700", color: C.primaryDark },
  driverBadgeText: { color: C.lime },
  details: { flex: 1 },
  detailContent: { paddingTop: 4, paddingBottom: 16 },
  footer: {
    marginHorizontal: -20,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: C.divider,
  },

  // Loading placeholder
  skeletonMap: { flex: 1, borderRadius: 0 },
  skeletonSheet: { height: 280, marginTop: -26 },
  skeletonTitle: { width: "70%", height: 26, borderRadius: 10, marginTop: 8 },
  skeletonLine: { width: "50%", height: 14, marginTop: 12 },
  skeletonButton: { height: 56, borderRadius: Design.radius.pill, marginBottom: 14 },
}));
