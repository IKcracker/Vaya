import { router, type Href } from "expo-router";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { ActivityIndicator, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GestureDetector, GestureHandlerRootView, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  Easing,
  Extrapolation,
  FadeIn,
  FadeOut,
  ReduceMotion,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { Palettes, type Palette } from "@/constants/design";
import { PLACES, POPULAR_ROUTES, matchPlaces } from "@/constants/places";
import { usePalette } from "@/hooks/use-palette";
import { haptic } from "@/lib/haptics";
import { hereDetail, locateCity, openLocationSettings, useCurrentCity } from "@/lib/location";
import { usePlaceSuggestions, type PlaceSuggestion } from "@/lib/places";
import { AppIcon } from "./app-icon";
import { Button, RouteDot } from "./ui/kit";
import { PressableScale } from "./ui/motion";
import { Odometer } from "./ui/odometer";

/** Corner radius and height of the "Where to?" pill the sheet grows out of. */
export const PILL_RADIUS = 28;
export const PILL_HEIGHT = 56;

const ROW = 60;
const DISMISS_AT = 120;
const MAX_SEATS = 8;
const OPEN = { damping: 26, stiffness: 210, mass: 1, overshootClamping: true, reduceMotion: ReduceMotion.System };
const CLOSE = { damping: 30, stiffness: 280, mass: 1, overshootClamping: true, reduceMotion: ReduceMotion.System };
const SNAP = { damping: 20, stiffness: 260, mass: 0.9, reduceMotion: ReduceMotion.System };

export type Rect = { x: number; y: number; width: number; height: number };
export type SuggestedRoute = { from: string; to: string; fare?: string };
/** A row in the place list: a town from the app's own list, or a Google suggestion. */
type PlaceOption = { key: string; title: string; subtitle?: string; suggestion?: PlaceSuggestion };

/** Inside of the "Where to?" pill; shared by the home screen and the sheet's opening frame so they match exactly. */
export function WherePillContent() {
  const { p, styles } = useSheetTheme();
  return (
    <View style={styles.pill}>
      <AppIcon name="search" size={20} color={p.muted} />
      <Text style={styles.pillTitle}>Where to?</Text>
      <View style={styles.pillGo}>
        <AppIcon name="calendar" size={17} color={p.onAccent} />
      </View>
    </View>
  );
}

/**
 * Full-screen trip planner that grows out of the pill at `origin` (drawn as
 * `ghost` while it is small) and shrinks back into it when dismissed (close button, back button or dragging the
 * header down). `progress` runs 0 → 1 while it opens, so the screen behind can
 * recede with it. Searching pushes the results screen and fades the sheet away.
 */
export function SearchSheet({
  origin,
  originRadius = PILL_RADIUS,
  originColor,
  ghost,
  progress,
  initialFrom,
  initialTo = "",
  homeCity = "",
  autoLocate = false,
  routes,
  onClosed,
}: {
  origin: Rect;
  originRadius?: number;
  /** Background of the pill, so the sheet starts out the same colour. Defaults to the card colour. */
  originColor?: string;
  ghost: ReactNode;
  progress: SharedValue<number>;
  initialFrom: string;
  initialTo?: string;
  homeCity?: string;
  /** Checks where the person is when the planner opens and, unless they change it, leaves from there. */
  autoLocate?: boolean;
  routes: SuggestedRoute[];
  onClosed: () => void;
}) {
  const { p, styles } = useSheetTheme();
  const startColor = originColor ?? p.card;
  const sheetColor = p.page;
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [keyboardTop, setKeyboardTop] = useState<number | null>(null);
  const [from, setFrom] = useState(initialFrom);
  const [fromEdited, setFromEdited] = useState(false);
  const here = useCurrentCity();
  const [appliedCity, setAppliedCity] = useState<string | null>(null);
  const [to, setTo] = useState(initialTo);
  const [date, setDate] = useState("");
  const [seats, setSeats] = useState(1);
  const [focused, setFocused] = useState<"from" | "to" | null>(null);
  const [swaps, setSwaps] = useState(0);
  const fromInput = useRef<ComponentRef<typeof TextInput>>(null);
  const toInput = useRef<ComponentRef<typeof TextInput>>(null);
  const opened = useRef(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closing = useRef(false);
  const wasReady = useRef(false);
  const drag = useSharedValue(0);
  const fade = useSharedValue(1);
  const lift = useSharedValue(0);
  const bump = useSharedValue(1);
  const swapShift = useSharedValue(0);
  const swapTurn = useSharedValue(0);
  const crossed = useSharedValue(false);

  // When the person's town comes in, start from it, unless they already chose where to leave from.
  if (autoLocate && here.city && here.city !== appliedCity) {
    setAppliedCity(here.city);
    const untouched = !fromEdited && (!from.trim() || from === initialFrom);
    if (untouched && to.trim().toLowerCase() !== here.city.toLowerCase()) setFrom(here.city);
  }
  const atHere = Boolean(here.city) && from.trim().toLowerCase() === here.city?.toLowerCase();

  const sameCity = from.trim().length > 1 && from.trim().toLowerCase() === to.trim().toLowerCase();
  const canSearch = from.trim().length > 1 && to.trim().length > 1 && !sameCity;

  const places = useMemo(
    () => unique([homeCity, ...routes.flatMap((route) => [route.from, route.to]), ...PLACES]),
    [homeCity, routes],
  );
  // A field that already holds a known town shows the full suggestions, as if it were empty.
  const fieldText = focused === "from" ? from : focused === "to" ? to : "";
  const query = places.some((place) => place.toLowerCase() === fieldText.trim().toLowerCase()) ? "" : fieldText;
  const other = (focused === "from" ? to : from).trim().toLowerCase();
  const google = usePlaceSuggestions(focused ? query : "", here.coords);
  const local = !focused
    ? []
    : query.trim()
      ? matchPlaces(places, query)
      : focused === "from"
        ? unique([homeCity, ...routes.map((route) => route.from), "Johannesburg", "Pretoria", "Cape Town", "Durban"])
        : unique([...routes.map((route) => route.to), "Durban", "Cape Town", "Johannesburg", "Bloemfontein", "George"]);
  // While typing, Google's places (every town and suburb, nearest first) replace the built-in list once
  // they arrive; towns that already have rides listed stay on top.
  let options: PlaceOption[] = local.map((title) => ({ key: "local:" + title, title }));
  if (query.trim() && google.suggestions?.length) {
    const rideTowns = matchPlaces(unique([homeCity, ...routes.flatMap((route) => [route.from, route.to])]), query, 2);
    const fromGoogleList = (place: PlaceSuggestion): PlaceOption => ({
      key: place.id,
      title: place.title,
      subtitle: place.subtitle || undefined,
      suggestion: place,
    });
    const sameTown = (title: string) => (place: PlaceSuggestion) => place.title.toLowerCase() === title.toLowerCase();
    options = [
      // A ride town Google also found keeps Google's details (its province, and the lookup when picked).
      ...rideTowns.map((title) => {
        const match = google.suggestions?.find(sameTown(title));
        return match ? { ...fromGoogleList(match), title } : { key: "local:" + title, title };
      }),
      ...google.suggestions.filter((place) => !rideTowns.some((town) => sameTown(town)(place))).map(fromGoogleList),
    ];
  }
  const suggestions = options.filter((option) => option.title.toLowerCase() !== other).slice(0, 6);
  const fromGoogle = suggestions.some((option) => option.suggestion);
  const popular = unique(
    [...routes, ...POPULAR_ROUTES].map((route) => route.from + "\u0000" + route.to),
  )
    .slice(0, 5)
    .map((key) => {
      const [routeFrom, routeTo] = key.split("\u0000");
      return { from: routeFrom, to: routeTo, fare: routes.find((route) => route.from === routeFrom && route.to === routeTo)?.fare };
    });

  // Leaving a field switches back to the planning view a beat later, so a tap on a suggestion
  // (which blurs the field first on the web) still lands on the suggestion.
  function focusField(field: "from" | "to") {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    blurTimer.current = null;
    setFocused(field);
  }
  function blurField(field: "from" | "to") {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    blurTimer.current = setTimeout(() => {
      blurTimer.current = null;
      setFocused((current) => (current === field ? null : current));
    }, 160);
  }
  useEffect(() => () => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
  }, []);

  function focusFirst() {
    if (closing.current) return;
    if (!initialFrom.trim()) fromInput.current?.focus();
    else if (!initialTo.trim()) toInput.current?.focus();
  }

  function dismiss() {
    if (closing.current) return;
    closing.current = true;
    Keyboard.dismiss();
    drag.set(withSpring(0, CLOSE));
    progress.set(withSpring(0, CLOSE, () => scheduleOnRN(onClosed)));
  }

  function leave(href: Href) {
    if (closing.current) return;
    closing.current = true;
    Keyboard.dismiss();
    haptic.commit();
    router.push(href);
    fade.set(
      withDelay(
        160,
        withTiming(0, { duration: 220 }, () => {
          progress.set(0);
          scheduleOnRN(onClosed);
        }),
      ),
    );
  }

  function submit() {
    if (!canSearch) {
      if (from.trim().length < 2) fromInput.current?.focus();
      else toInput.current?.focus();
      return;
    }
    leave({ pathname: "/search-results", params: { from: from.trim(), to: to.trim(), date, passengers: String(seats) } });
  }

  function swap() {
    haptic.tap();
    setFromEdited(true);
    setFrom(to);
    setTo(from);
    setSwaps((count) => count + 1);
    swapTurn.set(withSpring(swapTurn.get() + 180, SNAP));
  }

  function pick(option: PlaceOption) {
    haptic.select();
    if (option.suggestion) google.choose(option.suggestion);
    const place = option.title;
    if (focused === "from") {
      setFromEdited(true);
      setFrom(place);
      if (!to.trim()) toInput.current?.focus();
      else Keyboard.dismiss();
    } else {
      setTo(place);
      if (!from.trim()) fromInput.current?.focus();
      else Keyboard.dismiss();
    }
  }

  function leaveFromHere(city: string) {
    haptic.select();
    setFromEdited(true);
    setFrom(city);
    if (!to.trim()) toInput.current?.focus();
    else Keyboard.dismiss();
  }

  function chooseRoute(route: SuggestedRoute) {
    haptic.select();
    setFromEdited(true);
    setFrom(route.from);
    setTo(route.to);
  }

  // Grow out of the pill once the full-screen size is known, then put the cursor where it is needed.
  useEffect(() => {
    if (!size || opened.current) return;
    opened.current = true;
    haptic.tap();
    if (autoLocate) locateCity({ ask: true });
    progress.set(withSpring(1, OPEN, () => scheduleOnRN(focusFirst)));
  });

  // Lift the button above the keyboard. Comparing the keyboard's top with the sheet's own height
  // works whether or not the system has already resized the window for the keyboard.
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (event) =>
      setKeyboardTop(event.endCoordinates.screenY),
    );
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboardTop(null));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  useEffect(() => {
    const overlap = size && keyboardTop !== null ? Math.max(0, size.height - keyboardTop) : 0;
    lift.set(withTiming(overlap, { duration: 240, easing: Easing.out(Easing.cubic) }));
  }, [keyboardTop, lift, size]);

  // After a swap the cities start in each other's rows and glide past one another into place.
  useLayoutEffect(() => {
    if (!swaps) return;
    swapShift.set(withSequence(withTiming(1, { duration: 0 }), withSpring(0, SNAP)));
  }, [swapShift, swaps]);

  // Nudge the button the moment the search becomes possible.
  useEffect(() => {
    if (canSearch && !wasReady.current) {
      bump.set(withSequence(withTiming(1.04, { duration: 110 }), withSpring(1, SNAP)));
    }
    wasReady.current = canSearch;
  }, [bump, canSearch]);

  const threshold = haptic.threshold;
  const pan = usePanGesture({
    activeOffsetY: 6,
    failOffsetX: [-24, 24],
    onUpdate: (event) => {
      const distance = Math.max(0, event.translationY);
      drag.set(distance);
      const over = distance > DISMISS_AT;
      if (over !== crossed.get()) {
        crossed.set(over);
        if (over) scheduleOnRN(threshold);
      }
    },
    onDeactivate: (event) => {
      crossed.set(false);
      if (event.translationY > DISMISS_AT || event.velocityY > 1000) scheduleOnRN(dismiss);
      else drag.set(withSpring(0, SNAP));
    },
  });

  const width = size?.width ?? 0;
  const height = size?.height ?? 0;
  const bottomInset = insets.bottom;
  const sheetStyle = useAnimatedStyle(() => {
    const t = progress.get();
    const d = drag.get();
    return {
      left: interpolate(t, [0, 1], [origin.x, 0]),
      top: interpolate(t, [0, 1], [origin.y, 0]),
      width: interpolate(t, [0, 1], [origin.width, width]),
      height: interpolate(t, [0, 1], [origin.height, height]),
      borderRadius: interpolate(t, [0, 1], [originRadius, 0]) + interpolate(d, [0, 200], [0, 32], Extrapolation.CLAMP),
      backgroundColor: interpolateColor(t, [0, 0.5], [startColor, sheetColor]),
      opacity: fade.get(),
      transform: [{ translateY: d }, { scale: interpolate(d, [0, 500], [1, 0.88], Extrapolation.CLAMP) }],
    };
  });
  const backdropStyle = useAnimatedStyle(() => ({
    opacity:
      interpolate(progress.get(), [0, 1], [0, 0.32]) *
      fade.get() *
      interpolate(drag.get(), [0, 400], [1, 0.3], Extrapolation.CLAMP),
  }));
  const ghostStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0, 0.35], [1, 0], Extrapolation.CLAMP),
  }));
  const contentStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0.15, 0.6], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(progress.get(), [0, 1], [24, 0]) }],
  }));
  const footerStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.max(0, lift.get() - bottomInset) }, { scale: bump.get() }],
  }));
  const swapIconStyle = useAnimatedStyle(() => ({ transform: [{ rotate: swapTurn.get() + "deg" }] }));
  const fromShift = useAnimatedStyle(() => ({ transform: [{ translateY: swapShift.get() * (ROW + 1) }] }));
  const toShift = useAnimatedStyle(() => ({ transform: [{ translateY: -swapShift.get() * (ROW + 1) }] }));

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={dismiss}>
      <GestureHandlerRootView style={styles.flex}>
        <View
          style={styles.flex}
          onLayout={(event) => {
            const layout = event.nativeEvent.layout;
            setSize((current) =>
              current && current.width === layout.width && current.height === layout.height
                ? current
                : { width: layout.width, height: layout.height },
            );
          }}
        >
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
          {size ? (
            <Animated.View style={[styles.sheet, sheetStyle]}>
              <Animated.View pointerEvents="none" style={[styles.ghost, { width: origin.width, height: origin.height }, ghostStyle]}>
                {ghost}
              </Animated.View>
              <Animated.View style={[styles.content, { width: size.width, height: size.height }, contentStyle]}>
                <GestureDetector gesture={pan}>
                  <View style={[styles.grab, { paddingTop: insets.top + 8 }]}>
                    <View style={styles.handle} />
                    <View style={styles.titleRow}>
                      <Text style={styles.title} accessibilityRole="header">
                        Plan your trip
                      </Text>
                      <PressableScale accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={dismiss} style={styles.close}>
                        <AppIcon name="close" size={17} color={p.text} />
                      </PressableScale>
                    </View>
                  </View>
                </GestureDetector>

                <ScrollView
                  style={styles.flex}
                  contentContainerStyle={[styles.body, { paddingBottom: 132 + insets.bottom }]}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="on-drag"
                  showsVerticalScrollIndicator={false}
                >
                  <View style={styles.routeCard}>
                    <View style={styles.field}>
                      <View style={styles.marker}>
                        <RouteDot kind="origin" onInk={p.dark} />
                      </View>
                      <View style={styles.fieldCopy}>
                        <Text style={[styles.fieldLabel, focused === "from" && styles.fieldLabelOn]}>
                          From
                          {atHere ? <Text style={styles.fieldHint}>{"  ·  Current location"}</Text> : null}
                        </Text>
                        <Animated.View style={fromShift}>
                          <TextInput
                            ref={fromInput}
                            accessibilityLabel="Leaving from"
                            value={from}
                            onChangeText={(value) => {
                              setFromEdited(true);
                              setFrom(value);
                            }}
                            placeholder="Leaving from"
                            placeholderTextColor={p.faint}
                            autoCapitalize="words"
                            autoCorrect={false}
                            returnKeyType="next"
                            onSubmitEditing={() => toInput.current?.focus()}
                            onFocus={() => focusField("from")}
                            onBlur={() => blurField("from")}
                            style={styles.input}
                          />
                        </Animated.View>
                      </View>
                    </View>
                    <View style={styles.fieldDivider} />
                    <View style={styles.field}>
                      <View style={styles.marker}>
                        <RouteDot kind="destination" onInk={p.dark} />
                      </View>
                      <View style={styles.fieldCopy}>
                        <Text style={[styles.fieldLabel, focused === "to" && styles.fieldLabelOn]}>To</Text>
                        <Animated.View style={toShift}>
                          <TextInput
                            ref={toInput}
                            accessibilityLabel="Going to"
                            value={to}
                            onChangeText={setTo}
                            placeholder="Going to"
                            placeholderTextColor={p.faint}
                            autoCapitalize="words"
                            autoCorrect={false}
                            returnKeyType="search"
                            onSubmitEditing={submit}
                            onFocus={() => focusField("to")}
                            onBlur={() => blurField("to")}
                            style={styles.input}
                          />
                        </Animated.View>
                      </View>
                    </View>
                    <View pointerEvents="none" style={styles.rail} />
                    <PressableScale
                      accessibilityRole="button"
                      accessibilityLabel="Swap departure and destination"
                      onPress={swap}
                      style={styles.swap}
                    >
                      <Animated.View style={swapIconStyle}>
                        <AppIcon name="swap" size={18} color={p.text} />
                      </Animated.View>
                    </PressableScale>
                  </View>

                  {sameCity ? (
                    <Animated.Text entering={FadeIn.duration(180)} accessibilityLiveRegion="polite" style={styles.error}>
                      Choose a destination different from where you are leaving.
                    </Animated.Text>
                  ) : null}

                  {focused ? (
                    <Animated.View key={"places-" + focused} entering={FadeIn.duration(180)} exiting={FadeOut.duration(100)}>
                      <Text style={styles.sectionLabel}>
                        {query.trim() ? "Places" : focused === "from" ? "Leaving from" : "Popular destinations"}
                      </Text>
                      <View style={styles.card}>
                        {focused === "from" && !query.trim() ? <HereRow onUse={leaveFromHere} /> : null}
                        {suggestions.length ? (
                          suggestions
                            .filter((option) => !(focused === "from" && !query.trim() && option.title === here.city))
                            .map((option, index) => (
                              <PlaceRow
                                key={option.key}
                                place={option.title}
                                subtitle={option.subtitle}
                                query={query}
                                home={!option.suggestion && option.title === homeCity && focused === "from" && option.title !== here.city}
                                first={index === 0 && !(focused === "from" && !query.trim())}
                                onPress={() => pick(option)}
                              />
                            ))
                        ) : (
                          <Text style={styles.noMatch}>No suggestions. You can still search for any town.</Text>
                        )}
                      </View>
                      {fromGoogle ? (
                        <Text style={styles.attribution} accessibilityLabel="Place suggestions from Google Maps">
                          Google Maps
                        </Text>
                      ) : null}
                    </Animated.View>
                  ) : (
                    <Animated.View key="plan" entering={FadeIn.duration(220)} exiting={FadeOut.duration(100)}>
                      <Text style={styles.sectionLabel}>When</Text>
                      <DateStrip
                        value={date}
                        onChange={setDate}
                        onMore={() =>
                          leave({ pathname: "/search", params: { from: from.trim(), to: to.trim(), passengers: String(seats) } })
                        }
                      />
                      <Text style={styles.sectionLabel}>Passengers</Text>
                      <SeatStepper value={seats} onChange={setSeats} />
                      <Text style={styles.sectionLabel}>Popular routes</Text>
                      <View style={styles.card}>
                        {popular.map((route, index) => (
                          <PressableScale
                            key={route.from + route.to}
                            scaleTo={0.98}
                            accessibilityRole="button"
                            accessibilityLabel={route.from + " to " + route.to + (route.fare ? ", from " + route.fare : "")}
                            onPress={() => chooseRoute(route)}
                            style={[styles.row, index > 0 && styles.rowDivider]}
                          >
                            <View style={styles.rowIcon}>
                              <AppIcon name="road" size={16} color={p.text} />
                            </View>
                            <Text style={styles.rowText} numberOfLines={1}>
                              {route.from}
                              <Text style={styles.rowArrow}>{"  →  "}</Text>
                              {route.to}
                            </Text>
                            {route.fare ? <Text style={styles.rowMeta}>from {route.fare}</Text> : <AppIcon name="chevron" size={14} color={p.muted} />}
                          </PressableScale>
                        ))}
                      </View>
                    </Animated.View>
                  )}
                </ScrollView>

                <Animated.View style={[styles.footer, { paddingBottom: insets.bottom + 12 }, footerStyle]}>
                  <Button label="Show rides" arrow disabled={!canSearch} onPress={submit} />
                </Animated.View>
              </Animated.View>
            </Animated.View>
          ) : null}
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** "Leave from where I am": the detected town, or the way to find it. */
function HereRow({ onUse }: { onUse: (city: string) => void }) {
  const { p, styles } = useSheetTheme();
  const here = useCurrentCity();
  const blocked = here.status === "denied" && !here.canAsk;
  const detail = hereDetail(here);
  const title = here.city ?? (here.status === "locating" ? "Finding you…" : blocked ? "Location is off" : "Use my current location");
  const note = here.city
    ? "Current location" + (detail ? " · " + detail : "")
    : blocked
      ? "Turn it on in Settings to start from where you are"
      : "Start from where you are";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={here.city ? "Leave from your current location, " + here.city : title + ". " + note}
      onPress={() => {
        if (here.city) {
          onUse(here.city);
          return;
        }
        if (blocked) {
          openLocationSettings();
          return;
        }
        haptic.tap();
        locateCity({ ask: true, force: true }).then((found) => {
          if (found.city) onUse(found.city);
        });
      }}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={[styles.rowIcon, styles.hereIcon]}>
        {here.status === "locating" ? <ActivityIndicator size="small" color={p.accentText} /> : <AppIcon name="locate" size={16} color={p.accentText} />}
      </View>
      <View style={styles.flex}>
        <Text style={styles.rowText} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {note}
        </Text>
      </View>
    </Pressable>
  );
}

function PlaceRow({
  place,
  subtitle,
  query,
  home,
  first,
  onPress,
}: {
  place: string;
  subtitle?: string;
  query: string;
  home: boolean;
  first: boolean;
  onPress: () => void;
}) {
  const { p, styles } = useSheetTheme();
  const q = query.trim().toLowerCase();
  const at = q ? place.toLowerCase().indexOf(q) : -1;
  const name = (
    <Text style={styles.placeText} numberOfLines={1}>
      {at >= 0 ? (
        <>
          {place.slice(0, at)}
          <Text style={styles.placeMatch}>{place.slice(at, at + q.length)}</Text>
          {place.slice(at + q.length)}
        </>
      ) : (
        place
      )}
    </Text>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={home ? place + ", your home city" : subtitle ? place + ", " + subtitle : place}
      onPress={onPress}
      style={({ pressed }) => [styles.row, !first && styles.rowDivider, pressed && styles.rowPressed]}
    >
      <View style={styles.rowIcon}>
        <AppIcon name={home ? "home" : "pin"} size={16} color={home ? p.accentText : p.text} />
      </View>
      {subtitle ? (
        <View style={styles.flex}>
          {name}
          <Text style={styles.placeSub} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      ) : (
        name
      )}
      {home ? <Text style={styles.rowMeta}>Home</Text> : null}
    </Pressable>
  );
}

type Day = { key: string; top: string; bottom: string; label: string; marker: boolean };

/** Horizontal day picker; a lime highlight springs to the chosen day. */
function DateStrip({ value, onChange, onMore }: { value: string; onChange: (value: string) => void; onMore: () => void }) {
  const { p, styles } = useSheetTheme();
  const days = useMemo(() => buildDays(21), []);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const layouts = useRef(new Map<string, { x: number; width: number }>());
  const viewport = useRef(0);
  const x = useSharedValue(0);
  const w = useSharedValue(0);
  const shown = useSharedValue(0);
  const indicator = useAnimatedStyle(() => ({ width: w.get(), opacity: shown.get(), transform: [{ translateX: x.get() }] }));

  function place(key: string, animate: boolean) {
    const layout = layouts.current.get(key);
    if (!layout) return;
    x.set(animate ? withSpring(layout.x, SNAP) : layout.x);
    w.set(animate ? withSpring(layout.width, SNAP) : layout.width);
    shown.set(1);
  }

  function select(key: string) {
    if (key === value) return;
    haptic.select();
    onChange(key);
    place(key, true);
    const layout = layouts.current.get(key);
    if (layout) scroller.current?.scrollTo({ x: Math.max(0, layout.x + layout.width / 2 - viewport.current / 2), animated: true });
  }

  return (
    <View style={styles.card}>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        onLayout={(event) => {
          viewport.current = event.nativeEvent.layout.width;
        }}
        contentContainerStyle={styles.strip}
      >
        <Animated.View pointerEvents="none" style={[styles.indicator, indicator]} />
        {days.map((day) => {
          const active = day.key === value;
          return (
            <Pressable
              key={day.key || "any"}
              accessibilityRole="button"
              accessibilityLabel={day.label}
              accessibilityState={{ selected: active }}
              onPress={() => select(day.key)}
              onLayout={(event) => {
                const { x: left, width } = event.nativeEvent.layout;
                layouts.current.set(day.key, { x: left, width });
                if (day.key === value) place(day.key, false);
              }}
              style={[styles.day, !day.key && styles.dayAny]}
            >
              <Text style={[styles.dayTop, day.marker && styles.dayMarker, active && styles.dayTopActive]}>{day.top}</Text>
              <Text style={[styles.dayBottom, !day.key && styles.dayWord, active && styles.dayTopActive]}>{day.bottom}</Text>
            </Pressable>
          );
        })}
        <Pressable accessibilityRole="button" accessibilityLabel="Choose a later date" onPress={onMore} style={({ pressed }) => [styles.day, pressed && styles.rowPressed]}>
          <Text style={styles.dayTop}>Later</Text>
          <View style={styles.dayIcon}>
            <AppIcon name="calendar" size={17} color={p.text} />
          </View>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function SeatStepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const { p, styles } = useSheetTheme();
  function step(delta: number) {
    const next = Math.max(1, Math.min(MAX_SEATS, value + delta));
    if (next === value) return;
    haptic.select();
    onChange(next);
  }
  return (
    <View style={[styles.card, styles.seats]}>
      <View style={styles.flex}>
        <Text style={styles.seatTitle}>{value === 1 ? "Just me" : value + " people"}</Text>
        <Text style={styles.seatNote}>Seats to book, including yours</Text>
      </View>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Remove a seat"
        accessibilityState={{ disabled: value <= 1 }}
        disabled={value <= 1}
        onPress={() => step(-1)}
        style={[styles.stepButton, value <= 1 && styles.stepDisabled]}
      >
        <AppIcon name="minus" size={18} color={p.text} />
      </PressableScale>
      <View style={styles.seatValue}>
        <Odometer value={String(value)} height={30} style={styles.seatNumber} accessibilityLabel={value + (value === 1 ? " seat" : " seats")} />
      </View>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Add a seat"
        accessibilityState={{ disabled: value >= MAX_SEATS }}
        disabled={value >= MAX_SEATS}
        onPress={() => step(1)}
        style={[styles.stepButton, value >= MAX_SEATS && styles.stepDisabled]}
      >
        <AppIcon name="plus" size={18} color={p.text} />
      </PressableScale>
    </View>
  );
}

function unique(values: string[]) {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function isoDate(value: Date) {
  return [value.getFullYear(), String(value.getMonth() + 1).padStart(2, "0"), String(value.getDate()).padStart(2, "0")].join("-");
}

function buildDays(count: number): Day[] {
  const today = new Date();
  const weekday = new Intl.DateTimeFormat("en-ZA", { weekday: "short" });
  const month = new Intl.DateTimeFormat("en-ZA", { month: "short" });
  const full = new Intl.DateTimeFormat("en-ZA", { weekday: "long", day: "numeric", month: "long" });
  const days: Day[] = [{ key: "", top: "Any", bottom: "day", label: "Any date", marker: false }];
  for (let index = 0; index < count; index += 1) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + index);
    const firstOfMonth = index > 0 && day.getDate() === 1;
    days.push({
      key: isoDate(day),
      top: index === 0 ? "Today" : firstOfMonth ? month.format(day) : weekday.format(day),
      bottom: String(day.getDate()),
      label: index === 0 ? "Today" : index === 1 ? "Tomorrow" : full.format(day),
      marker: firstOfMonth,
    });
  }
  return days;
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
  flex: { flex: 1 },
  pill: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 18, paddingRight: 8 },
  pillTitle: { flex: 1, color: p.text, fontSize: 16.5, fontWeight: "600", letterSpacing: -0.2 },
  pillGo: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: p.accent,
    backgroundImage: "linear-gradient(135deg, #E4FF6B 0%, #D4FF3A 50%, #BDF01C 100%)",
    boxShadow: p.glow,
  },
  backdrop: { backgroundColor: "#000000" },
  sheet: { position: "absolute", overflow: "hidden" },
  ghost: { position: "absolute", left: 0, top: 0 },
  content: { position: "absolute", left: 0, top: 0 },
  grab: { paddingHorizontal: 20, paddingBottom: 6 },
  handle: { alignSelf: "center", width: 38, height: 5, borderRadius: 3, backgroundColor: p.lineStrong },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 14 },
  title: { color: p.text, fontSize: 28, fontWeight: "700", letterSpacing: -0.8 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: p.raised },
  body: { paddingHorizontal: 20, paddingTop: 12 },
  routeCard: { borderRadius: 22, backgroundColor: p.card, borderWidth: 1, borderColor: p.line, overflow: "hidden" },
  field: { height: ROW, flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 64 },
  marker: { width: 28, alignItems: "center" },
  fieldCopy: { flex: 1, marginLeft: 8 },
  fieldLabel: { color: p.muted, fontSize: 12, fontWeight: "600" },
  fieldLabelOn: { color: p.accentText },
  fieldHint: { color: p.accentText, fontWeight: "700" },
  hereIcon: { backgroundColor: p.accentSoft },
  input: { color: p.text, fontSize: 17, fontWeight: "600", paddingVertical: 2, paddingHorizontal: 0, ...Platform.select({ web: { outlineStyle: "none" } as object }) },
  fieldDivider: { height: 1, marginLeft: 60, backgroundColor: p.line },
  rail: { position: "absolute", left: 29, top: ROW / 2 + 10, height: ROW - 19, width: 0, borderWidth: 1, borderStyle: "dashed", borderColor: p.lineStrong },
  swap: {
    position: "absolute",
    right: 14,
    top: ROW - 19,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: p.raised,
    borderWidth: 1,
    borderColor: p.line,
  },
  error: { color: p.danger, fontSize: 13, fontWeight: "600", marginTop: 10, marginLeft: 4 },
  sectionLabel: { color: p.muted, fontSize: 13, fontWeight: "600", marginTop: 24, marginBottom: 10, marginLeft: 4 },
  card: { borderRadius: 22, backgroundColor: p.card, borderWidth: 1, borderColor: p.line, overflow: "hidden" },
  row: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14 },
  rowDivider: { borderTopWidth: 1, borderTopColor: p.line },
  rowPressed: { backgroundColor: p.raised },
  rowIcon: { width: 32, height: 32, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: p.raised },
  rowText: { flex: 1, color: p.text, fontSize: 15, fontWeight: "600" },
  rowArrow: { color: p.muted, fontWeight: "400" },
  rowMeta: { color: p.muted, fontSize: 13 },
  placeText: { flex: 1, color: p.muted, fontSize: 16 },
  placeMatch: { color: p.text, fontWeight: "700" },
  placeSub: { color: p.faint, fontSize: 13, marginTop: 1 },
  noMatch: { color: p.muted, fontSize: 14, lineHeight: 20, padding: 16 },
  attribution: { alignSelf: "flex-end", color: p.faint, fontSize: 12, fontWeight: "500", marginTop: 8, marginRight: 6 },
  strip: { padding: 6, gap: 2 },
  indicator: { position: "absolute", left: 0, top: 6, bottom: 6, borderRadius: 16, backgroundColor: p.accent, boxShadow: p.glow },
  day: { width: 52, height: 64, borderRadius: 16, alignItems: "center", justifyContent: "center", gap: 2 },
  dayAny: { width: 58 },
  dayTop: { color: p.muted, fontSize: 12, fontWeight: "600" },
  dayTopActive: { color: p.onAccent },
  dayMarker: { color: p.accentText, fontWeight: "800" },
  dayBottom: { color: p.text, fontSize: 18, fontWeight: "700", fontVariant: ["tabular-nums"] },
  dayWord: { fontSize: 15 },
  dayIcon: { height: 24, justifyContent: "center" },
  seats: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  seatTitle: { color: p.text, fontSize: 16, fontWeight: "700" },
  seatNote: { color: p.muted, fontSize: 13, marginTop: 2 },
  stepButton: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: p.raised },
  stepDisabled: { opacity: 0.35 },
  seatValue: { minWidth: 26, alignItems: "center" },
  seatNumber: { color: p.text, fontSize: 24, fontWeight: "700" },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, backgroundColor: p.page },
  });
}

const sheets = { light: makeStyles(Palettes.light), dark: makeStyles(Palettes.dark) };

/** The palette and the matching styles for the phone's appearance. */
function useSheetTheme() {
  const p = usePalette();
  return { p, styles: sheets[p.dark ? "dark" : "light"] };
}
