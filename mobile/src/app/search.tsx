import { useLocalSearchParams, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  Easing,
  FadeIn,
  ReduceMotion,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppIcon } from "@/components/app-icon";
import {
  Button,
  Chip,
  IconButton,
  RouteDot,
  ScreenHeader,
} from "@/components/ui/kit";
import { PressableScale, enter } from "@/components/ui/motion";
import { Odometer } from "@/components/ui/odometer";
import { Design } from "@/constants/design";
import { PLACES, matchPlaces } from "@/constants/places";
import { themedStyles, useColors } from "@/hooks/use-design";
import { haptic } from "@/lib/haptics";
import {
  hereDetail,
  locateCity,
  openLocationSettings,
  useCurrentCity,
} from "@/lib/location";
import { usePlaceSuggestions, type PlaceSuggestion } from "@/lib/places";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

/** Height of each From / To row in the route card. */
const ROW = 64;
const MAX_SEATS = 8;
const SNAP = { damping: 20, stiffness: 260, mass: 0.9, reduceMotion: ReduceMotion.System };
const SHEET_IN = SlideInDown.duration(320)
  .easing(Easing.out(Easing.cubic))
  .reduceMotion(ReduceMotion.System);

function isoDate(value: Date) {
  return [
    value.getFullYear(),
    String(value.getMonth() + 1).padStart(2, "0"),
    String(value.getDate()).padStart(2, "0"),
  ].join("-");
}
function label(value: string) {
  if (!value) return "Any date";
  return new Intl.DateTimeFormat("en-ZA", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(value + "T12:00:00"));
}
function sameText(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Round 44pt button that, unlike the kit IconButton, can be disabled. */
function RoundButton({
  accessibilityLabel,
  disabled = false,
  onPress,
  children,
}: {
  accessibilityLabel: string;
  disabled?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.round, disabled && styles.disabled]}
    >
      {children}
    </PressableScale>
  );
}

export default function SearchScreen() {
  const router = useRouter();
  const styles = useStyles();
  const C = useColors();
  const params = useLocalSearchParams<{
    from?: string;
    to?: string;
    date?: string;
    passengers?: string;
  }>();
  const { passenger } = usePassengerAuth();
  const location = useCurrentCity();
  const destination = useRef<ComponentRef<typeof TextInput>>(null);
  const [from, setFrom] = useState(
    typeof params.from === "string" ? params.from : (passenger?.city ?? ""),
  );
  // Whether the departure was chosen by the person (typed, picked, swapped or passed in
  // from a previous search). A found location only fills a departure nobody chose.
  const [fromChosen, setFromChosen] = useState(
    typeof params.from === "string" && params.from.trim().length > 0,
  );
  // The last town the location lookup reported, so each new find is applied once.
  const [placedCity, setPlacedCity] = useState<string | null>(null);
  const [to, setTo] = useState(typeof params.to === "string" ? params.to : "");
  const [date, setDate] = useState(
    typeof params.date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(params.date) &&
      params.date >= isoDate(new Date())
      ? params.date
      : "",
  );
  const [seats, setSeats] = useState(
    Math.max(1, Math.min(MAX_SEATS, Math.floor(Number(params.passengers)) || 1)),
  );
  const [focused, setFocused] = useState<"from" | "to" | null>(null);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [calendar, setCalendar] = useState(false);
  const swapTurn = useSharedValue(0);
  const swapIcon = useAnimatedStyle(() => ({
    transform: [{ rotate: swapTurn.get() + "deg" }],
  }));
  const today = new Date();
  const todayISO = isoDate(today);
  const tomorrow = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + 1,
  );
  const [month, setMonth] = useState(
    new Date(today.getFullYear(), today.getMonth(), 1),
  );

  // Start from where the person is: when their town is found, it fills a departure that is
  // still empty or untouched. Applied while rendering (once per town), never over typed text.
  const here = location.city;
  if (here && here !== placedCity) {
    setPlacedCity(here);
    if (!fromChosen || !from.trim()) setFrom(here);
  }

  // Check the person's area as the screen opens (shows the system prompt once if unanswered).
  useEffect(() => {
    locateCity({ ask: true }).catch(() => {});
  }, []);
  useEffect(
    () => () => {
      if (blurTimer.current) clearTimeout(blurTimer.current);
    },
    [],
  );

  // Places matching what is typed in the focused field: Google's towns and suburbs (nearest first)
  // once they arrive, the built-in town list until then or when Google is not set up.
  const typed = focused === "from" ? from : focused === "to" ? to : "";
  const google = usePlaceSuggestions(typed, location.coords);
  const typedKey = typed.trim().toLowerCase();
  const otherKey = (focused === "from" ? to : from).trim().toLowerCase();
  const placeOptions: { key: string; title: string; subtitle?: string; suggestion?: PlaceSuggestion }[] =
    typedKey.length < 2
      ? []
      : (google.suggestions
          ? google.suggestions.map((place) => ({
              key: place.id,
              title: place.title,
              subtitle: place.subtitle || undefined,
              suggestion: place,
            }))
          : matchPlaces(PLACES, typed).map((title) => ({ key: "local:" + title, title }))
        )
          .filter((option) => {
            const title = option.title.toLowerCase();
            return title !== typedKey && title !== otherKey;
          })
          .slice(0, 5);
  const placesFromGoogle = placeOptions.some((option) => option.suggestion);

  // Leaving a field hides its suggestions a beat later, so a tap on one (which blurs the field
  // first on the web) still lands.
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
  function pickPlace(option: (typeof placeOptions)[number]) {
    haptic.select();
    if (option.suggestion) google.choose(option.suggestion);
    if (focused === "to") {
      setTo(option.title);
      Keyboard.dismiss();
      return;
    }
    changeFrom(option.title);
    if (!to.trim()) destination.current?.focus();
    else Keyboard.dismiss();
  }

  const sameCity =
    from.trim().length > 1 &&
    to.trim().length > 1 &&
    from.trim().toLowerCase() === to.trim().toLowerCase();
  const canSearch = from.trim().length > 1 && to.trim().length > 1 && !sameCity;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const offset = (month.getDay() + 6) % 7;
  const previousDisabled =
    month.getFullYear() === today.getFullYear() &&
    month.getMonth() === today.getMonth();

  const fromIsHere = !!here && sameText(from, here);
  const homeCity = passenger?.city?.trim() ?? "";
  const showHome =
    !!homeCity && !sameText(from, homeCity) && !(here && sameText(homeCity, here));
  const locating = location.status === "locating";
  const blocked = location.status === "denied" && !location.canAsk;
  const locate = locating
    ? { title: "Finding you…", note: "Checking your area", label: "Finding your location" }
    : location.status === "ready" && here
      ? {
          title: "Use my current location",
          note: hereDetail(location) ? here + " · " + hereDetail(location) : here,
          label: "Use my current location, " + here,
        }
      : blocked
        ? {
            title: "Turn on location in Settings",
            note: "Location is off for Vaya",
            label: "Turn on location in Settings",
          }
        : {
            title: "Use my current location",
            note:
              location.status === "unavailable"
                ? "We couldn't find you. Tap to try again"
                : location.status === "denied"
                  ? "Allow location access to start nearby"
                  : "Start from where you are",
            label: "Use my current location",
          };

  function changeFrom(value: string) {
    setFrom(value);
    setFromChosen(true);
  }
  function chooseCurrentLocation() {
    if (locating) return;
    if (location.status === "ready" && here) {
      haptic.select();
      changeFrom(here);
      return;
    }
    haptic.tap();
    if (blocked) {
      openLocationSettings();
      return;
    }
    locateCity({ ask: true, force: true })
      .then((found) => {
        if (found.status === "ready" && found.city) changeFrom(found.city);
      })
      .catch(() => {});
  }
  function swap() {
    haptic.tap();
    setFrom(to);
    setTo(from);
    setFromChosen(true);
    swapTurn.set(withSpring(swapTurn.get() + 180, SNAP));
  }
  function changeSeats(delta: number) {
    const next = Math.max(1, Math.min(MAX_SEATS, seats + delta));
    if (next === seats) return;
    haptic.select();
    setSeats(next);
  }
  function submit() {
    if (!canSearch) return;
    Keyboard.dismiss();
    haptic.commit();
    router.push({
      pathname: "/search-results",
      params: {
        from: from.trim(),
        to: to.trim(),
        date,
        passengers: String(seats),
      },
    });
  }
  function openCalendar() {
    Keyboard.dismiss();
    haptic.tap();
    const selected = date ? new Date(date + "T12:00:00") : today;
    setMonth(new Date(selected.getFullYear(), selected.getMonth(), 1));
    setCalendar(true);
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.header}>
          <ScreenHeader title="Find a taxi or ride" />
        </View>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={enter(0)}>
            <Text style={styles.eyebrow}>YOUR NEXT JOURNEY</Text>
            <Text style={styles.heading} accessibilityRole="header">
              Where to?
            </Text>
            <Text style={styles.description}>
              Book your seat before you leave home.
            </Text>
          </Animated.View>

          <Animated.View entering={enter(1)} style={styles.routeCard}>
            <View style={styles.routeRow}>
              <View style={styles.routeMarker}>
                <RouteDot kind="origin" />
              </View>
              <View style={styles.routeCopy}>
                <View style={styles.routeLabelRow}>
                  <Text
                    style={[
                      styles.routeLabel,
                      focused === "from" && styles.routeLabelFocused,
                    ]}
                  >
                    From
                  </Text>
                  {fromIsHere ? (
                    <Animated.View
                      entering={FadeIn.duration(200)}
                      style={styles.hereTag}
                    >
                      <AppIcon name="locate" size={10} color={C.primaryDark} />
                      <Text style={styles.hereText}>Current location</Text>
                    </Animated.View>
                  ) : null}
                </View>
                <TextInput
                  accessibilityLabel="Departure city or town"
                  value={from}
                  onChangeText={changeFrom}
                  placeholder="Departure city"
                  placeholderTextColor={C.placeholder}
                  selectionColor={C.primary}
                  cursorColor={C.primary}
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="next"
                  onSubmitEditing={() => destination.current?.focus()}
                  onFocus={() => focusField("from")}
                  onBlur={() => blurField("from")}
                  style={styles.input}
                />
              </View>
            </View>
            <View style={styles.routeDivider} />
            <View style={styles.routeRow}>
              <View style={styles.routeMarker}>
                <RouteDot kind="destination" />
              </View>
              <View style={styles.routeCopy}>
                <View style={styles.routeLabelRow}>
                  <Text
                    style={[
                      styles.routeLabel,
                      focused === "to" && styles.routeLabelFocused,
                    ]}
                  >
                    To
                  </Text>
                </View>
                <TextInput
                  ref={destination}
                  accessibilityLabel="Destination city or town"
                  value={to}
                  onChangeText={setTo}
                  placeholder="Destination city"
                  placeholderTextColor={C.placeholder}
                  selectionColor={C.primary}
                  cursorColor={C.primary}
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="search"
                  onSubmitEditing={submit}
                  onFocus={() => focusField("to")}
                  onBlur={() => blurField("to")}
                  style={styles.input}
                />
              </View>
            </View>
            <View style={styles.rail} />
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Swap departure and destination"
              style={styles.swap}
              onPress={swap}
            >
              <Animated.View style={swapIcon}>
                <AppIcon name="swap" size={18} color={C.text} />
              </Animated.View>
            </PressableScale>
          </Animated.View>

          {sameCity ? (
            <Animated.View entering={FadeIn.duration(180)} style={styles.errorBox}>
              <AppIcon name="alert" size={18} color={C.danger} />
              <Text accessibilityLiveRegion="polite" style={styles.error}>
                Choose a destination different from your departure.
              </Text>
            </Animated.View>
          ) : null}

          {placeOptions.length ? (
            <Animated.View entering={FadeIn.duration(160)}>
              <View style={[styles.card, styles.places]}>
                {placeOptions.map((option, index) => (
                  <Fragment key={option.key}>
                    {index > 0 ? <View style={styles.placeDivider} /> : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        (focused === "to" ? "Go to " : "Leave from ") +
                        option.title +
                        (option.subtitle ? ", " + option.subtitle : "")
                      }
                      style={({ pressed }) => [styles.placeRow, pressed && styles.rowPressed]}
                      onPress={() => pickPlace(option)}
                    >
                      <View style={[styles.placeIcon, styles.placeIconNeutral]}>
                        <AppIcon name="pin" size={17} color={C.text} />
                      </View>
                      <View style={styles.flex}>
                        <Text style={styles.placeTitle} numberOfLines={1}>
                          {option.title}
                        </Text>
                        {option.subtitle ? (
                          <Text style={styles.placeNote} numberOfLines={1}>
                            {option.subtitle}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  </Fragment>
                ))}
              </View>
              {placesFromGoogle ? (
                <Text style={styles.attribution} accessibilityLabel="Place suggestions from Google Maps">
                  Google Maps
                </Text>
              ) : null}
            </Animated.View>
          ) : null}

          {!fromIsHere || showHome ? (
            <Animated.View entering={enter(2)} style={[styles.card, styles.places]}>
              {!fromIsHere ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={locate.label}
                  accessibilityState={{ busy: locating }}
                  style={({ pressed }) => [
                    styles.placeRow,
                    pressed && !locating && styles.rowPressed,
                  ]}
                  onPress={chooseCurrentLocation}
                >
                  <View style={styles.placeIcon}>
                    <AppIcon name="locate" size={17} color={C.primary} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.placeTitle} numberOfLines={1}>
                      {locate.title}
                    </Text>
                    <Text style={styles.placeNote} numberOfLines={1}>
                      {locate.note}
                    </Text>
                  </View>
                  {locating ? (
                    <ActivityIndicator size="small" color={C.primary} />
                  ) : (
                    <AppIcon
                      name={blocked ? "onward" : "chevron"}
                      size={14}
                      color={C.placeholder}
                    />
                  )}
                </Pressable>
              ) : null}
              {!fromIsHere && showHome ? (
                <View style={styles.placeDivider} />
              ) : null}
              {showHome ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={"Use " + homeCity + " as departure"}
                  style={({ pressed }) => [
                    styles.placeRow,
                    pressed && styles.rowPressed,
                  ]}
                  onPress={() => {
                    haptic.select();
                    changeFrom(homeCity);
                  }}
                >
                  <View style={[styles.placeIcon, styles.placeIconNeutral]}>
                    <AppIcon name="home" size={17} color={C.text} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.placeTitle} numberOfLines={1}>
                      {"Use " + homeCity}
                    </Text>
                    <Text style={styles.placeNote} numberOfLines={1}>
                      Your home city
                    </Text>
                  </View>
                  <AppIcon name="chevron" size={14} color={C.placeholder} />
                </Pressable>
              ) : null}
            </Animated.View>
          ) : null}

          <Animated.View entering={enter(3)}>
            <Text style={styles.sectionLabel} accessibilityRole="header">
              Travel date
            </Text>
            <View style={styles.chips}>
              {[
                { title: "Any date", value: "" },
                { title: "Today", value: todayISO },
                { title: "Tomorrow", value: isoDate(tomorrow) },
              ].map((option) => (
                <Chip
                  key={option.title}
                  label={option.title}
                  selected={date === option.value}
                  onPress={() => {
                    if (date !== option.value) haptic.select();
                    setDate(option.value);
                  }}
                />
              ))}
            </View>
            <PressableScale
              scaleTo={0.98}
              accessibilityRole="button"
              accessibilityLabel={"Choose travel date, " + label(date)}
              style={styles.dateRow}
              onPress={openCalendar}
            >
              <View style={[styles.rowIcon, !!date && styles.rowIconActive]}>
                <AppIcon
                  name="calendar"
                  size={19}
                  color={date ? C.primary : C.text}
                />
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>
                  {date ? label(date) : "Choose a date"}
                </Text>
                <Text style={styles.rowNote}>
                  {date
                    ? "Tap to change your travel date"
                    : "Or keep your plans flexible"}
                </Text>
              </View>
              <AppIcon name="chevron" size={14} color={C.placeholder} />
            </PressableScale>
          </Animated.View>

          <Animated.View entering={enter(4)}>
            <Text style={styles.sectionLabel} accessibilityRole="header">
              Seats
            </Text>
            <View style={[styles.card, styles.seats]}>
              <View style={styles.flex}>
                <Text style={styles.seatTitle}>
                  {seats === 1 ? "Just me" : seats + " people"}
                </Text>
                <Text style={styles.seatNote}>
                  For you and your travel companions
                </Text>
              </View>
              <RoundButton
                accessibilityLabel="Remove seat"
                disabled={seats === 1}
                onPress={() => changeSeats(-1)}
              >
                <AppIcon name="minus" size={18} color={C.text} />
              </RoundButton>
              <View style={styles.seatValue}>
                <Odometer
                  value={String(seats)}
                  height={30}
                  style={styles.seatNumber}
                  accessibilityLabel={seats + (seats === 1 ? " seat" : " seats")}
                />
              </View>
              <RoundButton
                accessibilityLabel="Add seat"
                disabled={seats === MAX_SEATS}
                onPress={() => changeSeats(1)}
              >
                <AppIcon name="plus" size={18} color={C.text} />
              </RoundButton>
            </View>
          </Animated.View>
        </ScrollView>
        <SafeAreaView style={styles.footer} edges={["bottom"]}>
          <View style={styles.footerInner}>
            <Button
              label="Find rides"
              icon="search"
              arrow
              disabled={!canSearch}
              onPress={submit}
            />
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>

      <Modal
        visible={calendar}
        transparent
        animationType="fade"
        onRequestClose={() => setCalendar(false)}
      >
        <View style={styles.overlay}>
          <Pressable
            style={styles.backdrop}
            accessibilityRole="button"
            accessibilityLabel="Close calendar"
            onPress={() => setCalendar(false)}
          />
          <Animated.View entering={SHEET_IN} style={styles.sheetWrap}>
            <SafeAreaView style={styles.sheet} edges={["bottom"]}>
              <ScrollView
                contentContainerStyle={styles.calendar}
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.handle} />
                <View style={styles.calendarHeading}>
                  <Text style={styles.sheetTitle} accessibilityRole="header">
                    Choose your travel date
                  </Text>
                  <IconButton
                    tone="field"
                    icon="close"
                    accessibilityLabel="Close calendar"
                    onPress={() => setCalendar(false)}
                  />
                </View>
                <View style={styles.monthRow}>
                  <RoundButton
                    accessibilityLabel="Previous month"
                    disabled={previousDisabled}
                    onPress={() => {
                      haptic.select();
                      setMonth(
                        (value) =>
                          new Date(value.getFullYear(), value.getMonth() - 1, 1),
                      );
                    }}
                  >
                    <SymbolView
                      name={{ ios: "chevron.left", android: "chevron_left", web: "chevron_left" }}
                      tintColor={C.text}
                      size={18}
                    />
                  </RoundButton>
                  <Text style={styles.monthTitle}>
                    {new Intl.DateTimeFormat("en-ZA", {
                      month: "long",
                      year: "numeric",
                    }).format(month)}
                  </Text>
                  <RoundButton
                    accessibilityLabel="Next month"
                    onPress={() => {
                      haptic.select();
                      setMonth(
                        (value) =>
                          new Date(value.getFullYear(), value.getMonth() + 1, 1),
                      );
                    }}
                  >
                    <AppIcon name="chevron" size={18} color={C.text} />
                  </RoundButton>
                </View>
                <View style={styles.days}>
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                    (day) => (
                      <View key={day} style={styles.dayCell}>
                        <Text style={styles.weekday}>{day}</Text>
                      </View>
                    ),
                  )}
                  {Array.from({ length: offset }, (_, index) => (
                    <View key={"blank-" + index} style={styles.dayCell} />
                  ))}
                  {Array.from({ length: days }, (_, index) => {
                    const value = isoDate(
                      new Date(month.getFullYear(), month.getMonth(), index + 1),
                    );
                    const disabled = value < todayISO;
                    const selected = date === value;
                    const isToday = value === todayISO;
                    return (
                      <View key={value} style={styles.dayCell}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={label(value)}
                          accessibilityState={{ disabled, selected }}
                          disabled={disabled}
                          style={({ pressed }) => [
                            styles.day,
                            isToday && styles.dayToday,
                            selected && styles.daySelected,
                            pressed && !disabled && !selected && styles.dayPressed,
                            disabled && styles.disabled,
                          ]}
                          onPress={() => {
                            haptic.select();
                            setDate(value);
                            setCalendar(false);
                          }}
                        >
                          <Text
                            style={[
                              styles.dayText,
                              isToday && styles.dayTextToday,
                              selected && styles.dayTextSelected,
                            ]}
                          >
                            {index + 1}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
                <Pressable
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.flexible, pressed && styles.pressed]}
                  onPress={() => {
                    setDate("");
                    setCalendar(false);
                  }}
                >
                  <Text style={styles.link}>
                    I&apos;m flexible · search any date
                  </Text>
                </Pressable>
              </ScrollView>
            </SafeAreaView>
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.35, boxShadow: [] },
  header: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 4,
  },
  content: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
  },
  eyebrow: {
    color: C.primary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  heading: {
    color: C.text,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: "800",
    letterSpacing: -1.2,
    marginTop: 8,
  },
  description: {
    color: C.muted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 6,
  },

  // From / to card, matching the home trip planner
  routeCard: {
    marginTop: 22,
    borderRadius: 24,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  routeRow: {
    height: ROW,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 16,
    paddingRight: 68,
  },
  routeMarker: { width: 28, alignItems: "center" },
  routeCopy: { flex: 1, marginLeft: 8 },
  routeLabelRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 18 },
  routeLabel: { color: C.muted, fontSize: 12, fontWeight: "600" },
  routeLabelFocused: { color: C.primary },
  hereTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 18,
    paddingHorizontal: 7,
    borderRadius: 9,
    backgroundColor: C.limeSoft,
  },
  hereText: { color: C.primaryDark, fontSize: 11, fontWeight: "700" },
  input: {
    color: C.text,
    fontSize: 17,
    fontWeight: "600",
    minHeight: 28,
    padding: 0,
    marginTop: 2,
    ...Platform.select({ web: { outlineStyle: "none" } as object }),
  },
  routeDivider: { height: 1, marginLeft: 60, backgroundColor: C.divider },
  rail: {
    position: "absolute",
    left: 29,
    top: ROW / 2 + 10,
    height: ROW - 19,
    width: 0,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: C.border,
    pointerEvents: "none",
  },
  swap: {
    position: "absolute",
    right: 14,
    top: ROW - 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.field,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },

  // Shared card for the place shortcuts and the seat stepper
  card: {
    borderRadius: 22,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    overflow: "hidden",
  },

  // Current location and home city shortcuts
  places: { marginTop: 12 },
  placeRow: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rowPressed: { backgroundColor: C.field },
  placeDivider: { height: 1, marginLeft: 62, backgroundColor: C.divider },
  placeIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  placeIconNeutral: { backgroundColor: C.field },
  placeTitle: { color: C.text, fontSize: 15, fontWeight: "600" },
  placeNote: { color: C.muted, fontSize: 13, marginTop: 2 },
  attribution: {
    alignSelf: "flex-end",
    color: C.placeholder,
    fontSize: 12,
    fontWeight: "500",
    marginTop: 6,
    marginRight: 6,
  },
  errorBox: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Design.radius.control,
    backgroundColor: C.dangerSoft,
  },
  error: { flex: 1, color: C.danger, fontSize: 13, lineHeight: 19, fontWeight: "600" },

  // Date
  sectionLabel: {
    color: C.muted,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 28,
    marginBottom: 10,
    marginLeft: 4,
  },
  chips: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  dateRow: {
    marginTop: 12,
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  rowIconActive: { backgroundColor: C.limeSoft },
  rowTitle: { color: C.text, fontSize: 16, fontWeight: "700" },
  rowNote: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },

  // Seats
  seats: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  seatTitle: { color: C.text, fontSize: 16, fontWeight: "700" },
  seatNote: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  seatValue: { minWidth: 26, alignItems: "center" },
  seatNumber: { color: C.text, fontSize: 24, fontWeight: "800", letterSpacing: -0.5 },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.field,
  },

  // Sticky footer
  footer: {
    backgroundColor: C.background,
    borderTopWidth: 1,
    borderTopColor: C.divider,
  },
  footerInner: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
  },

  // Calendar sheet
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: t.dark ? "rgba(0, 0, 0, 0.6)" : "rgba(12, 13, 11, 0.45)",
  },
  backdrop: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0 },
  sheetWrap: {
    width: "100%",
    maxWidth: 600,
    maxHeight: "90%" as const,
    alignSelf: "center",
  },
  sheet: {
    flexShrink: 1,
    backgroundColor: C.surface,
    borderTopLeftRadius: Design.radius.sheet,
    borderTopRightRadius: Design.radius.sheet,
    borderWidth: t.dark ? 1 : 0,
    borderBottomWidth: 0,
    borderColor: C.border,
    boxShadow: t.shadow.float,
  },
  calendar: { paddingHorizontal: 20, paddingBottom: 12 },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: C.border,
    marginTop: 10,
    marginBottom: 14,
  },
  calendarHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  sheetTitle: {
    flex: 1,
    color: C.text,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  monthRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 18,
    marginBottom: 10,
  },
  monthTitle: {
    color: C.text,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  days: { flexDirection: "row", flexWrap: "wrap" },
  dayCell: {
    width: "14.285714%",
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  weekday: { color: C.muted, fontSize: 12, fontWeight: "700" },
  day: {
    width: "100%",
    maxWidth: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  dayToday: { borderWidth: 1.5, borderColor: C.mark },
  dayPressed: { backgroundColor: C.field },
  daySelected: { backgroundColor: C.lime, borderColor: C.lime, boxShadow: t.shadow.button },
  dayText: { color: C.text, fontSize: 15, fontWeight: "600", fontVariant: ["tabular-nums"] },
  dayTextToday: { color: C.primary, fontWeight: "800" },
  dayTextSelected: { color: C.onLime, fontWeight: "800" },
  flexible: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  link: { color: C.primary, fontSize: 14, fontWeight: "700" },
}));
