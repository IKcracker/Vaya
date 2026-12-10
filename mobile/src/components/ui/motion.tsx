/**
 * Motion primitives for Vaya. Every loop stops and every entrance is skipped
 * when the system "Reduce Motion" setting is on.
 *
 * Shared values use .get()/.set() so they stay compatible with the React Compiler.
 */
import { useEffect, type ComponentRef, type ReactNode, type Ref } from "react";
import {
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  ReduceMotion,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Design } from "@/constants/design";
import { useDesign } from "@/hooks/use-design";
import { AppIcon } from "@/components/app-icon";

const C = Design.color;
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Staggered "rise in" entrance. Pass the element's position in the reveal order. */
export function enter(step: number) {
  return FadeInDown.duration(620)
    .delay(80 + step * 75)
    .easing(Easing.out(Easing.exp))
    .reduceMotion(ReduceMotion.System);
}

/** Pressable that springs down slightly while held, like a physical card. */
export function PressableScale({
  ref,
  style,
  scaleTo = 0.97,
  children,
  onPressIn,
  onPressOut,
  ...props
}: Omit<PressableProps, "style" | "children"> & {
  ref?: Ref<ComponentRef<typeof Pressable>>;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  children: ReactNode;
}) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <AnimatedPressable
      {...props}
      ref={ref}
      onPressIn={(event) => {
        scale.set(withSpring(scaleTo, { damping: 20, stiffness: 420 }));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        scale.set(withSpring(1, { damping: 13, stiffness: 260 }));
        onPressOut?.(event);
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}

/** Gently pulsing placeholder block for loading states. */
export function Skeleton({ style, onInk = false }: { style?: StyleProp<ViewStyle>; onInk?: boolean }) {
  const { dark, color } = useDesign();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0.6);
  useEffect(() => {
    if (reduced) return;
    opacity.set(withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(opacity);
  }, [opacity, reduced]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.skeleton, { backgroundColor: onInk ? color.inkRaised : dark ? color.field : color.divider }, style, animated]}
    />
  );
}

/** A soft ring that radiates out of its child on a loop, for "live" markers. */
export function PulseRing({
  size,
  color = C.lime,
  radius,
  children,
  delay = 0,
}: {
  size: number;
  color?: string;
  radius?: number;
  children: ReactNode;
  delay?: number;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    progress.set(
      withDelay(delay, withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1, false)),
    );
    return () => cancelAnimation(progress);
  }, [delay, progress, reduced]);
  const ring = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0, 1], [0.55, 0]),
    transform: [{ scale: interpolate(progress.get(), [0, 1], [1, 2.4]) }],
  }));
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {reduced ? null : (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { borderRadius: radius ?? size / 2, backgroundColor: color },
            ring,
          ]}
        />
      )}
      {children}
    </View>
  );
}

const CAR = 34;

/**
 * Hero illustration: a car drives from the origin ring to the destination,
 * leaving a lime trail over a dashed road, then loops. `onAccent` draws it in ink, for the
 * bright lime cards.
 */
export function RouteRibbon({ style, onAccent = false }: { style?: StyleProp<ViewStyle>; onAccent?: boolean }) {
  const reduced = useReducedMotion();
  const width = useSharedValue(0);
  const progress = useSharedValue(reduced ? 0.62 : 0);
  useEffect(() => {
    if (reduced) {
      progress.set(0.62);
      return;
    }
    progress.set(
      withRepeat(
        withSequence(
          withDelay(500, withTiming(1, { duration: 3400, easing: Easing.inOut(Easing.cubic) })),
          withDelay(900, withTiming(0, { duration: 0 })),
        ),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(progress);
  }, [progress, reduced]);
  const fade = (t: number) => {
    "worklet";
    return interpolate(t, [0, 0.06, 0.94, 1], [0, 1, 1, 0]);
  };
  const car = useAnimatedStyle(() => ({
    opacity: reduced ? 1 : fade(progress.get()),
    transform: [{ translateX: progress.get() * Math.max(0, width.get() - CAR) }],
  }));
  const trail = useAnimatedStyle(() => ({
    opacity: reduced ? 1 : fade(progress.get()),
    width: progress.get() * Math.max(0, width.get() - CAR / 2),
  }));
  return (
    <View
      style={[styles.ribbon, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.ribbonOrigin, onAccent && styles.ribbonOriginOnAccent]} />
      <View style={styles.ribbonTrack} onLayout={(event) => width.set(event.nativeEvent.layout.width)}>
        <View style={[styles.ribbonRoad, onAccent && styles.ribbonRoadOnAccent]} />
        <Animated.View style={[styles.ribbonTrail, onAccent && styles.ribbonTrailOnAccent, trail]} />
        <Animated.View style={[styles.ribbonCar, onAccent && styles.ribbonCarOnAccent, car]}>
          <AppIcon name="car" size={17} color={onAccent ? C.lime : C.onLime} />
        </Animated.View>
      </View>
      <PulseRing size={18} radius={6} delay={400} color={onAccent ? "rgba(11, 11, 12, 0.4)" : C.lime}>
        <View style={[styles.ribbonDestination, onAccent && styles.ribbonDestinationOnAccent]}>
          <View style={[styles.ribbonDestinationCore, onAccent && styles.ribbonDestinationCoreOnAccent]} />
        </View>
      </PulseRing>
    </View>
  );
}

/**
 * A soft diagonal sheen that sweeps across its (overflow: hidden) parent every
 * few seconds, like light catching a printed pass.
 */
export function Shine({ travel = 520, delay = 1100, every = 5200 }: { travel?: number; delay?: number; every?: number }) {
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    x.set(
      withDelay(
        delay,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }),
            withDelay(every, withTiming(0, { duration: 0 })),
          ),
          -1,
          false,
        ),
      ),
    );
    return () => cancelAnimation(x);
  }, [delay, every, reduced, x]);
  const sweep = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(x.get(), [0, 1], [-140, travel]) }, { rotate: "18deg" }],
  }));
  if (reduced) return null;
  return <Animated.View pointerEvents="none" style={[styles.shine, sweep]} />;
}

/** Small looping drift, for decorative icons (e.g. a car "idling"). */
export function useDrift(distance = 3, duration = 1400) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    t.set(withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(t);
  }, [duration, reduced, t]);
  return useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(t.get(), [0, 1], [-distance, distance]) }],
  }));
}

const styles = StyleSheet.create({
  skeleton: { backgroundColor: C.divider, borderRadius: 12 },
  skeletonOnInk: { backgroundColor: C.inkRaised },
  shine: {
    position: "absolute",
    top: -80,
    bottom: -80,
    left: 0,
    width: 110,
    backgroundImage:
      "linear-gradient(90deg, rgba(212, 255, 58, 0) 0%, rgba(212, 255, 58, 0.10) 50%, rgba(212, 255, 58, 0) 100%)",
  },

  ribbon: { flexDirection: "row", alignItems: "center", gap: 10, height: CAR },
  ribbonOrigin: { width: 14, height: 14, borderRadius: 7, borderWidth: 3.5, borderColor: C.lime, backgroundColor: C.ink },
  ribbonTrack: { flex: 1, height: CAR, justifyContent: "center" },
  ribbonRoad: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 0,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#3A4640",
  },
  ribbonTrail: { position: "absolute", left: 0, height: 3, borderRadius: 2, backgroundColor: C.lime },
  ribbonCar: {
    position: "absolute",
    left: 0,
    width: CAR,
    height: CAR,
    borderRadius: CAR / 2,
    backgroundColor: C.lime,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 0px 18px rgba(212, 255, 58, 0.55)",
  },
  ribbonDestination: {
    width: 18,
    height: 18,
    borderRadius: 6,
    backgroundColor: C.onInk,
    alignItems: "center",
    justifyContent: "center",
  },
  ribbonDestinationCore: { width: 7, height: 7, borderRadius: 2, backgroundColor: C.ink },

  // Ink on the lime gradient.
  ribbonOriginOnAccent: { borderColor: C.onLime, backgroundColor: "transparent" },
  ribbonRoadOnAccent: { borderColor: "rgba(11, 11, 12, 0.4)" },
  ribbonTrailOnAccent: { backgroundColor: C.onLime },
  ribbonCarOnAccent: { backgroundColor: C.onLime, boxShadow: "0px 6px 14px rgba(11, 11, 12, 0.3)" },
  ribbonDestinationOnAccent: { backgroundColor: C.onLime },
  ribbonDestinationCoreOnAccent: { backgroundColor: C.lime },
});
