import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Image, type ImageProps } from "expo-image";
import { useFocusEffect } from "expo-router";
import { setStatusBarStyle } from "expo-status-bar";
import { ActivityIndicator, Dimensions, Platform, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import Animated, {
  Extrapolation,
  ReduceMotion,
  interpolate,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PassengerTrip } from "@/lib/auth";
import { API_URL, type PublicTrip, type RoutePreview } from "@/lib/api";
import { useHomeStyles } from "@/constants/home-styles";
import { TiltSensor, useTiltValues, type Tilt } from "@/hooks/use-tilt";
import { distanceToTown, locateCity, openLocationSettings, useCurrentCity } from "@/lib/location";
import { usePalette } from "@/hooks/use-palette";
import { haptic } from "@/lib/haptics";
import { fareValue, formatDuration, formatRand, routeKey, type RouteSummary } from "@/lib/routes";
import { describeBooking } from "@/lib/trip-state";
import { formatTime, initials, liveStatus, relativeDay, shortName, splitRoute, timeLeft, useNow } from "@/lib/trip-format";
import { AppIcon } from "./app-icon";
import { DriverAvatar } from "./journey-card";
import { HowItWorks, TrustCarousel, WeekGlance, type TrustDestination } from "./home-sections";
import { PILL_RADIUS, SearchSheet, WherePillContent, type Rect } from "./search-sheet";
import { PressableScale, PulseRing, Skeleton, enter } from "./ui/motion";
import { Odometer } from "./ui/odometer";
import { RouteShape } from "./ui/route-shape";
import { TickRing } from "./ui/tick-ring";

const BAR = 56;
const MINI_HEIGHT = 42;
const GAP = 12;
const DAY_GAP = 6;
const SHARE_SEATS = 3;
/** The web tab bar floats over the bottom of the screen; native tab bars are already in the safe area. */
const WEB_TAB_BAR = Platform.OS === "web" ? 90 : 0;
const SNAP = { damping: 22, stiffness: 260, mass: 0.9, reduceMotion: ReduceMotion.System };
const HERO_TRACK = "rgba(11, 11, 12, 0.2)";

type Destination = "/notifications" | "/profile" | "/auth" | "/trips" | "/messages" | "/explore" | "/rank-marshal" | "/ranks" | TrustDestination;
type ContentState = "loading" | "error" | "empty" | "ready";
type SheetRequest = { origin: Rect; radius: number; mini: boolean; from?: string; to?: string };
type Day = { key: string; top: string; bottom: string; label: string; count: number };

/**
 * Passenger home. A greeting, the search capsule (the trip planner grows out of it), quick
 * destinations, the next trip as the one bright card, a week of departures (dots per day;
 * picking a day filters the rides), ride tickets, the week at a glance, suggested routes,
 * how Vaya works (until the first booking), what keeps a ride safe and an invitation to
 * drive. Follows the chosen light or dark appearance.
 */
export function PassengerHome({
  signedIn,
  authLoading,
  name,
  departureCity,
  avatarSource,
  nextTrip,
  tripState,
  rides,
  departures,
  rideState,
  routePreviews,
  ideas,
  topRoute,
  onOpenRide,
  onOpenRoute,
  onOpenBooking,
  onNavigate,
  onRetryRides,
  marshal = null,
}: {
  /** Set when this account loads taxis at a rank: shows the way into the marshal screens. */
  marshal?: { association: string } | null;
  signedIn: boolean;
  authLoading: boolean;
  name: string;
  departureCity: string;
  avatarSource: ImageProps["source"];
  nextTrip: PassengerTrip | null;
  tripState: ContentState;
  /** One ride per route, local departures first. */
  rides: PublicTrip[];
  /** Every listed ride, for the week view. */
  departures: PublicTrip[];
  rideState: ContentState;
  /** Route previews keyed by `routeKey(from, to)`. */
  routePreviews: Record<string, RoutePreview>;
  /** Suggested routes (nearby and busy first), shown as rows, quick destinations and in the trip planner. */
  ideas: RouteSummary[];
  topRoute: RouteSummary | null;
  onOpenRide: (id: string) => void;
  onOpenRoute: (from: string, to: string) => void;
  onOpenBooking: (trip: PassengerTrip) => void;
  onNavigate: (destination: Destination) => void;
  onRetryRides: () => void;
}) {
  const styles = useHomeStyles();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const now = useNow(60_000);
  const [width, setWidth] = useState(() => Dimensions.get("window").width);
  const [day, setDay] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetRequest | null>(null);
  const [miniShown, setMiniShown] = useState(false);
  const [pulled, setPulled] = useState(false);
  const [focused, setFocused] = useState(true);
  const here = useCurrentCity();
  const tilt = useTiltValues();
  const scrollY = useSharedValue(0);
  const pillEnd = useSharedValue(400);
  const ticketsX = useSharedValue(0);
  const sheetProgress = useSharedValue(0);
  const pill = useRef<ComponentRef<typeof Pressable>>(null);
  const mini = useRef<ComponentRef<typeof Pressable>>(null);
  const carousel = useRef<ComponentRef<typeof Animated.ScrollView>>(null);

  const top = insets.top + BAR;
  const contentWidth = Math.min(width, 560) - 32;
  const ticketWidth = Math.min(300, Math.round(contentWidth * 0.86));
  const ticketStep = ticketWidth + GAP;

  const firstName = name.trim().split(/\s+/)[0] ?? "";
  const week = useMemo(() => buildWeek(departures, now), [departures, now]);
  const upcoming = departures.filter((ride) => new Date(ride.departureAt).getTime() > now);
  const weekCount = week.reduce((total, item) => total + item.count, 0);
  const weekKeys = new Set(week.map((item) => item.key));
  const weekRides = upcoming.filter((ride) => weekKeys.has(dayKey(ride.departureAt)));
  const showSteps = !authLoading && !nextTrip && tripState !== "loading";
  const lowestFare = upcoming.reduce<number | null>((low, ride) => {
    const value = fareValue(ride);
    return value > 0 && (low === null || value < low) ? value : low;
  }, null);
  const shown = day ? upcoming.filter((ride) => dayKey(ride.departureAt) === day).slice(0, 10) : rides;
  const destinations = quickDestinations(rides, ideas, departureCity);
  const suggested = ideas.slice(0, 5);
  const sheetRoutes = [
    ...rides.map((ride) => ({ from: ride.from, to: ride.to, fare: ride.fare })),
    ...ideas.map((idea) => ({ from: idea.from, to: idea.to, fare: idea.fare })),
  ];
  const nextRoute = nextTrip ? splitRoute(nextTrip.route) : null;
  const nextPreview = nextRoute?.[1] ? routePreviews[routeKey(nextRoute[0], nextRoute[1])] : undefined;

  // Keep the status bar readable on the page while home is shown, and only read the motion
  // sensor while it is on screen.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(p.dark ? "light" : "dark", true);
      setFocused(true);
      return () => {
        setStatusBarStyle("auto", true);
        setFocused(false);
      };
    }, [p.dark]),
  );
  // Quietly find the person's town if they already allowed location (no prompt here).
  useEffect(() => {
    locateCity();
  }, []);

  // A pull-to-refresh ends when the rides request it started settles.
  if (pulled && rideState !== "loading") setPulled(false);

  function openSheet(fromMini: boolean, to?: string, from?: string) {
    if (sheet) return;
    const target = fromMini ? mini.current : pill.current;
    if (!target) return;
    haptic.tap();
    target.measureInWindow((x, y, w, h) =>
      setSheet({ origin: { x, y, width: w, height: h }, radius: fromMini ? MINI_HEIGHT / 2 : PILL_RADIUS, mini: fromMini, from, to }),
    );
  }

  function chooseDay(key: string | null) {
    haptic.select();
    setDay(key);
    carousel.current?.scrollTo({ x: 0, animated: false });
  }

  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  const onTickets = useAnimatedScrollHandler((event) => {
    ticketsX.set(event.contentOffset.x);
  });
  useAnimatedReaction(
    () => scrollY.get() > pillEnd.get() - top,
    (visible, previous) => {
      if (visible !== previous) scheduleOnRN(setMiniShown, visible);
    },
  );
  // A light tick as each ticket settles in front.
  useAnimatedReaction(
    () => Math.round(ticketsX.get() / ticketStep),
    (current, previous) => {
      if (previous !== null && current !== previous) scheduleOnRN(haptic.select);
    },
  );

  const recede = useAnimatedStyle(() => ({
    borderRadius: interpolate(sheetProgress.get(), [0, 1], [0, 32]),
    transform: [{ scale: interpolate(sheetProgress.get(), [0, 1], [1, 0.94]) }],
  }));
  const barStyle = useAnimatedStyle(() => {
    const reveal = interpolate(scrollY.get(), [pillEnd.get() - top - 40, pillEnd.get() - top], [0, 1], Extrapolation.CLAMP);
    return { opacity: reveal, transform: [{ translateY: (1 - reveal) * -10 }] };
  });
  const headStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.get(), [0, 70], [1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(scrollY.get(), [-120, 0, 100], [24, 0, -12], Extrapolation.CLAMP) }],
  }));

  return (
    <View style={styles.root} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <Animated.View style={[styles.stage, recede]}>
        <Animated.ScrollView
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + WEB_TAB_BAR + 36 }]}
          refreshControl={
            <RefreshControl
              refreshing={pulled}
              onRefresh={() => {
                haptic.tap();
                setPulled(true);
                onRetryRides();
              }}
              tintColor={p.accent}
              colors={[p.accent]}
              progressBackgroundColor={p.card}
              progressViewOffset={insets.top}
            />
          }
        >
          <Animated.View style={[styles.head, headStyle]}>
            <PressableScale
              scaleTo={0.97}
              accessibilityRole="button"
              accessibilityLabel={signedIn ? "Your profile" : "Sign in"}
              onPress={() => onNavigate(signedIn ? "/profile" : "/auth")}
              style={styles.who}
            >
              <View style={styles.ring}>
                <View style={styles.avatar}>
                  {authLoading ? (
                    <ActivityIndicator color={p.accentText} size="small" />
                  ) : avatarSource ? (
                    <Image source={avatarSource} style={styles.avatarImage} contentFit="cover" />
                  ) : signedIn ? (
                    <Text style={styles.avatarText}>{initials(name)}</Text>
                  ) : (
                    <AppIcon name="seat" size={18} color={p.accentText} />
                  )}
                </View>
              </View>
              <View style={styles.flex}>
                <Text style={styles.hello} numberOfLines={1}>
                  {signedIn && firstName ? "Hi, " + firstName + " 👋" : "Welcome 👋"}
                </Text>
                <Text style={styles.helloSub} numberOfLines={1}>
                  {here.city ? "Taxis and rides near " + here.city : signedIn ? "Where are we going today?" : "Sign in to book your seat"}
                </Text>
              </View>
            </PressableScale>
            <PressableScale accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => onNavigate("/notifications")} style={styles.round}>
              <AppIcon name="bell" size={19} color={p.text} />
            </PressableScale>
          </Animated.View>

          <Animated.View entering={enter(0)} onLayout={(event) => pillEnd.set(event.nativeEvent.layout.y + event.nativeEvent.layout.height)}>
            <PressableScale
              ref={pill}
              collapsable={false}
              scaleTo={0.98}
              accessibilityRole="search"
              accessibilityLabel="Where to? Search taxis and rides"
              onPress={() => openSheet(false)}
              style={[styles.pill, sheet && !sheet.mini && styles.hidden]}
            >
              <WherePillContent />
            </PressableScale>
          </Animated.View>

          <Animated.View entering={enter(1)} style={styles.bleed}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick}>
              <PressableScale
                scaleTo={0.95}
                accessibilityRole="button"
                accessibilityLabel="Taxi ranks: see every rank and where its taxis go"
                onPress={() => onNavigate("/ranks")}
                style={styles.quickChip}
              >
                <AppIcon name="taxi" size={14} color={p.accentText} />
                <Text style={styles.quickText}>Taxi ranks</Text>
              </PressableScale>
              <HereChip onPlan={(city) => openSheet(false, undefined, city)} />
                {destinations.map((destination) => (
                  <PressableScale
                    key={destination.from + destination.to}
                    scaleTo={0.95}
                    accessibilityRole="button"
                    accessibilityLabel={"Plan a trip from " + destination.from + " to " + destination.to}
                    onPress={() => openSheet(false, destination.to, destination.from)}
                    style={styles.quickChip}
                  >
                    <AppIcon name="pin" size={14} color={p.accentText} />
                    <Text style={styles.quickText}>{destination.to}</Text>
                  </PressableScale>
                ))}
              </ScrollView>
            </Animated.View>

          {marshal ? (
            <Animated.View entering={enter(1)} style={styles.block}>
              <Notice
                text={"You load taxis for " + marshal.association + "."}
                action="Open my rank"
                onPress={() => onNavigate("/rank-marshal")}
              />
            </Animated.View>
          ) : null}

          <View style={styles.block}>
            {authLoading || (signedIn && tripState === "loading") ? (
              <Skeleton onInk={p.dark} style={styles.heroSkeleton} />
            ) : signedIn && nextTrip ? (
              <Animated.View entering={enter(2)}>
                <TiltCard tilt={tilt}>
                  <TripHero trip={nextTrip} preview={nextPreview} now={now} tilt={tilt} onPress={() => onOpenBooking(nextTrip)} />
                </TiltCard>
              </Animated.View>
            ) : signedIn && tripState === "error" ? (
              <Notice text="We couldn't load your trips." action="Open My trips" onPress={() => onNavigate("/trips")} />
            ) : (
              <Animated.View entering={enter(2)}>
                <TiltCard tilt={tilt}>
                  <InviteHero
                    signedIn={signedIn}
                    firstName={firstName}
                    count={weekCount}
                    lowest={lowestFare}
                    tilt={tilt}
                    onPress={signedIn ? () => openSheet(false) : () => onNavigate("/auth")}
                  />
                </TiltCard>
              </Animated.View>
            )}
          </View>

          <Animated.View entering={enter(3)} style={styles.section}>
            <SectionTitle
              title="Leaving soon"
              action={day ? "Show all" : rideState === "ready" ? "Search" : undefined}
              onAction={day ? () => chooseDay(null) : () => openSheet(false)}
            />
            {rideState !== "loading" && upcoming.length ? <WeekStrip days={week} value={day} onChange={chooseDay} /> : null}
            {rideState === "loading" && !pulled ? (
              <ScrollView horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.rides}>
                <TicketSkeleton width={ticketWidth} />
                <TicketSkeleton width={ticketWidth} />
              </ScrollView>
            ) : shown.length ? (
              <Animated.ScrollView
                key={day ?? "all"}
                ref={carousel}
                horizontal
                onScroll={onTickets}
                scrollEventThrottle={16}
                snapToInterval={ticketStep}
                decelerationRate="fast"
                disableIntervalMomentum
                showsHorizontalScrollIndicator={false}
                style={styles.bleed}
                contentContainerStyle={styles.rides}
              >
                {shown.map((ride, slot) => (
                  <RideTicket
                    key={ride.id}
                    ride={ride}
                    preview={routePreviews[routeKey(ride.from, ride.to)]}
                    width={ticketWidth}
                    step={ticketStep}
                    slot={slot}
                    scrollX={ticketsX}
                    now={now}
                    onPress={() => onOpenRide(ride.id)}
                  />
                ))}
              </Animated.ScrollView>
            ) : rideState === "error" ? (
              <Notice text="Departures didn't load. Check your connection." action="Try again" onPress={onRetryRides} />
            ) : (
              <Notice
                text={day ? "Nothing leaves on this day yet." : "No departures listed yet. Search a route to see what's coming up."}
                action={day ? "Show all" : "Search"}
                onPress={day ? () => chooseDay(null) : () => openSheet(false)}
              />
            )}
          </Animated.View>

          {rideState === "ready" && weekRides.length ? (
            <Animated.View entering={enter(4)} style={styles.section}>
              <SectionTitle title="This week on Vaya" />
              <WeekGlance rides={weekRides} days={week} coords={here.coords} step={5} />
            </Animated.View>
          ) : null}

          {suggested.length ? (
            <Animated.View entering={enter(5)} style={styles.section}>
              <SectionTitle title="Suggested routes" action="Plan a trip" onAction={() => openSheet(false)} />
              <View style={styles.routeList}>
                {suggested.map((route, index) => (
                  <SuggestedRouteRow
                    key={routeKey(route.from, route.to)}
                    route={route}
                    index={index}
                    preview={routePreviews[routeKey(route.from, route.to)]}
                    nearKm={distanceToTown(route.from, here.coords)}
                    busiest={index === 0 && route.rides > 1}
                    onPress={() => onOpenRoute(route.from, route.to)}
                  />
                ))}
              </View>
            </Animated.View>
          ) : null}

          {showSteps ? (
            <Animated.View entering={enter(6)} style={styles.section}>
              <SectionTitle title="How Vaya works" action="Start" onAction={() => openSheet(false)} />
              <HowItWorks step={7} />
            </Animated.View>
          ) : null}

          <Animated.View entering={enter(7)} style={styles.section}>
            <SectionTitle title="Ride with confidence" />
            <TrustCarousel signedIn={signedIn} step={8} onNavigate={onNavigate} />
          </Animated.View>

          <Animated.View entering={enter(8)} style={styles.section}>
            <DriveCard route={topRoute} tilt={tilt} onPress={() => onNavigate("/explore")} />
          </Animated.View>
        </Animated.ScrollView>

        <Animated.View style={[styles.bar, { height: top, paddingTop: insets.top }, barStyle]} pointerEvents={miniShown ? "box-none" : "none"}>
          <View pointerEvents="none" style={styles.barFill} />
          <View style={styles.barSlot}>
            <PressableScale
              ref={mini}
              collapsable={false}
              scaleTo={0.97}
              accessibilityRole="search"
              accessibilityLabel="Where to?"
              accessibilityElementsHidden={!miniShown}
              importantForAccessibility={miniShown ? "auto" : "no-hide-descendants"}
              onPress={() => openSheet(true)}
              style={[styles.mini, sheet?.mini && styles.hidden]}
            >
              <MiniPillContent />
            </PressableScale>
          </View>
          <PressableScale accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => onNavigate("/notifications")} style={styles.round}>
            <AppIcon name="bell" size={19} color={p.text} />
          </PressableScale>
        </Animated.View>
      </Animated.View>

      {focused && !sheet ? <TiltSensor tilt={tilt} /> : null}
      {sheet ? (
        <SearchSheet
          origin={sheet.origin}
          originRadius={sheet.radius}
          originColor={p.card}
          ghost={sheet.mini ? <MiniPillContent /> : <WherePillContent />}
          progress={sheetProgress}
          initialFrom={sheet.from ?? departureCity}
          initialTo={sheet.to}
          homeCity={departureCity}
          autoLocate={!sheet.from}
          routes={sheetRoutes}
          onClosed={() => setSheet(null)}
        />
      ) : null}
    </View>
  );
}

function MiniPillContent() {
  const styles = useHomeStyles();
  const p = usePalette();
  return (
    <View style={styles.miniInner}>
      <AppIcon name="search" size={16} color={p.muted} />
      <Text style={styles.miniText}>Where to?</Text>
    </View>
  );
}

function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const styles = useHomeStyles();
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {action && onAction ? (
        <Pressable accessibilityRole="button" hitSlop={10} onPress={onAction}>
          <Text style={styles.link}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Notice({ text, action, onPress }: { text: string; action: string; onPress: () => void }) {
  const styles = useHomeStyles();
  return (
    <View style={styles.notice}>
      <Text style={styles.noticeText}>{text}</Text>
      <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress}>
        <Text style={styles.link}>{action}</Text>
      </Pressable>
    </View>
  );
}

/**
 * The next booking as the one bright card: route, departure and (estimated) arrival
 * rolling in like a departure board, and a ring that fills as the departure gets close.
 */
function TripHero({ trip, preview, now, tilt, onPress }: { trip: PassengerTrip; preview?: RoutePreview; now: number; tilt: Tilt; onPress: () => void }) {
  const styles = useHomeStyles();
  const p = usePalette();
  const state = describeBooking(trip);
  const due = state.tone === "warning";
  const live = liveStatus(trip, now);
  const left = live ? null : timeLeft(trip, now);
  const [from, to] = splitRoute(trip.route);
  const departs = new Date(trip.departureAt).getTime();
  const arrives = preview ? departs + preview.durationMinutes * 60_000 : null;
  const minutes = Math.max(0, Math.round((departs - now) / 60_000));
  const ring =
    minutes < 60
      ? { value: String(minutes), unit: "MIN" }
      : minutes < 2880
        ? { value: String(Math.floor(minutes / 60)), unit: "HRS" }
        : { value: String(Math.floor(minutes / 1440)), unit: "DAYS" };
  return (
    <PressableScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={
        state.action +
        ". " +
        trip.route +
        ", " +
        relativeDay(trip.departureAt, now) +
        " at " +
        formatTime(departs) +
        (arrives ? ", arriving about " + formatTime(arrives) : "") +
        ". " +
        state.label +
        (left ? ", leaves in " + left.label : "")
      }
      onPress={onPress}
      style={styles.hero}
    >
      <HeroLights tilt={tilt} />
      <View style={styles.heroTop}>
        <View style={styles.flex}>
          <View style={styles.eyebrow}>
            {live ? (
              <PulseRing size={6} color={p.onAccent}>
                <View style={styles.eyebrowDot} />
              </PulseRing>
            ) : (
              <View style={styles.eyebrowDot} />
            )}
            <Text style={styles.eyebrowText}>{(live ?? "Next trip · " + relativeDay(trip.departureAt, now)).toUpperCase()}</Text>
          </View>
          <Text style={styles.heroTitle} numberOfLines={2}>
            {from}
            {to ? " → " + to : ""}
          </Text>
          <Text style={styles.heroMeta} numberOfLines={1}>
            {trip.seats} {trip.seats === 1 ? "seat" : "seats"} · {state.label}
            {trip.rank ? " · " + trip.rank.name : ""}
          </Text>
        </View>
        <TickRing size={78} value={live ? 1 : 1 - Math.min(1, minutes / 4320)} color={p.onAccent} track={HERO_TRACK} delay={300}>
          {live ? (
            <Text style={styles.ringValue}>Live</Text>
          ) : (
            <>
              <Odometer value={ring.value} height={26} style={styles.ringValue} delay={300} accessibilityLabel={left?.label} />
              <Text style={styles.ringUnit}>{ring.unit}</Text>
            </>
          )}
        </TickRing>
      </View>
      <View style={styles.legs}>
        <Odometer value={formatTime(departs)} height={26} style={styles.legTime} delay={200} />
        <View style={styles.legRule} />
        <View style={styles.legCar}>
          <AppIcon name={trip.rank ? "taxi" : "car"} size={14} color={p.accent} />
        </View>
        <View style={styles.legRule} />
        {arrives ? <Odometer value={formatTime(arrives)} height={26} style={styles.legTime} delay={320} /> : <Text style={styles.legTime}>--:--</Text>}
      </View>
      <View style={styles.heroFoot}>
        <View style={styles.heroButton}>
          <Text style={styles.heroButtonText}>{due ? "Pay now" : trip.rank ? "Show ticket" : "View ticket"}</Text>
          <View style={styles.heroButtonArrow}>
            <AppIcon name="arrow" size={14} color={p.onAccent} />
          </View>
        </View>
        <View style={styles.flex} />
        <DriverAvatar name={trip.driver} size={28} />
        <Text style={styles.heroDriver} numberOfLines={1}>
          {shortName(trip.driver)}
        </Text>
      </View>
    </PressableScale>
  );
}

/** When there is no trip yet: how many rides leave this week, and the way in. */
function InviteHero({
  signedIn,
  firstName,
  count,
  lowest,
  tilt,
  onPress,
}: {
  signedIn: boolean;
  firstName: string;
  count: number;
  lowest: number | null;
  tilt: Tilt;
  onPress: () => void;
}) {
  const styles = useHomeStyles();
  const p = usePalette();
  const title = signedIn ? "Where to next" + (firstName ? ", " + firstName : "") + "?" : "Book your taxi seat before you leave home";
  const meta = count
    ? count + (count === 1 ? " departure" : " departures") + " this week" + (lowest ? " · from " + formatRand(lowest) : "")
    : "Know when your taxi leaves and what it costs";
  return (
    <PressableScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={title + ". " + meta + ". " + (signedIn ? "Find a seat" : "Sign in")}
      onPress={onPress}
      style={styles.hero}
    >
      <HeroLights tilt={tilt} />
      <View style={styles.heroTop}>
        <View style={styles.flex}>
          <View style={styles.eyebrow}>
            <View style={styles.eyebrowDot} />
            <Text style={styles.eyebrowText}>{signedIn ? "THIS WEEK" : "LONG-DISTANCE TAXIS"}</Text>
          </View>
          <Text style={styles.heroTitle} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.heroMeta} numberOfLines={2}>
            {meta}
          </Text>
        </View>
        <TickRing size={78} value={Math.min(1, count / 24)} color={p.onAccent} track={HERO_TRACK} delay={300}>
          <Odometer value={String(count)} height={26} style={styles.ringValue} delay={300} accessibilityLabel={count + " departures"} />
          <Text style={styles.ringUnit}>TRIPS</Text>
        </TickRing>
      </View>
      <View style={styles.heroFoot}>
        <View style={styles.heroButton}>
          <Text style={styles.heroButtonText}>{signedIn ? "Find a ride" : "Sign in"}</Text>
          <View style={styles.heroButtonArrow}>
            <AppIcon name="arrow" size={14} color={p.onAccent} />
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

/** Seven days from today. Dots show how many rides leave each day; the chosen day springs into its outline. */
function WeekStrip({ days, value, onChange }: { days: Day[]; value: string | null; onChange: (key: string | null) => void }) {
  const styles = useHomeStyles();
  const [cell, setCell] = useState(0);
  const x = useSharedValue(0);
  const shown = useSharedValue(0);
  const chosen = days.findIndex((item) => item.key === value);
  const indicator = useAnimatedStyle(() => ({ width: cell, opacity: shown.get(), transform: [{ translateX: x.get() }] }));
  // Clearing the day from outside (for example "Show all") fades the outline away.
  useEffect(() => {
    if (chosen < 0) shown.set(withSpring(0, SNAP));
  }, [chosen, shown]);
  function select(slot: number) {
    const key = days[slot].key;
    if (key === value) {
      onChange(null);
      return;
    }
    const target = slot * (cell + DAY_GAP);
    x.set(shown.get() > 0.5 ? withSpring(target, SNAP) : target);
    shown.set(withSpring(1, SNAP));
    onChange(key);
  }
  return (
    <View
      style={styles.week}
      onLayout={(event) => {
        const next = (event.nativeEvent.layout.width - DAY_GAP * 6) / 7;
        if (Math.abs(next - cell) > 0.5) setCell(next);
      }}
    >
      <Animated.View pointerEvents="none" style={[styles.weekIndicator, indicator]} />
      {days.map((item, slot) => (
        <Pressable
          key={item.key}
          accessibilityRole="button"
          accessibilityLabel={item.label + ", " + (item.count ? item.count + (item.count === 1 ? " ride" : " rides") : "no rides")}
          accessibilityState={{ selected: item.key === value, disabled: !item.count }}
          disabled={!item.count}
          onPress={() => select(slot)}
          style={[styles.day, item.key === value && styles.dayChosen, !item.count && styles.dayEmpty]}
        >
          <Text style={styles.dayTop}>{item.top}</Text>
          <Text style={styles.dayNumber}>{item.bottom}</Text>
          <View style={styles.dots}>
            {item.count ? (
              Array.from({ length: Math.min(3, item.count) }, (_, dot) => <View key={dot} style={styles.dot} />)
            ) : (
              <View style={styles.dotNone} />
            )}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** A ride on offer as a ticket: driver and fare, both times with the route's shape between them, seats left. */
function RideTicket({
  ride,
  preview,
  width,
  step,
  slot,
  scrollX,
  now,
  onPress,
}: {
  ride: PublicTrip;
  preview?: RoutePreview;
  width: number;
  step: number;
  slot: number;
  scrollX: SharedValue<number>;
  now: number;
  onPress: () => void;
}) {
  const styles = useHomeStyles();
  const p = usePalette();
  const depth = useAnimatedStyle(() => {
    const distance = Math.abs(scrollX.get() / step - slot);
    return {
      opacity: interpolate(distance, [0, 1], [1, 0.75], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(distance, [0, 1], [1, 0.94], Extrapolation.CLAMP) }],
    };
  });
  const rank = ride.rank ?? null;
  const departs = new Date(ride.departureAt).getTime();
  // A rank gives its own trip time; a private ride uses the road route's.
  const travelMinutes = rank?.durationMinutes ?? preview?.durationMinutes ?? null;
  const arrives = travelMinutes ? departs + travelMinutes * 60_000 : null;
  const capacity = Math.max(0, Math.min(ride.seatCapacity, 8));
  const free = Math.max(0, Math.min(ride.availableSeats, capacity));
  const driver = ride.driver?.name?.trim() || "Vaya driver";
  const photo = ride.driver?.profileImageUrl ? { uri: API_URL + ride.driver.profileImageUrl } : null;
  const when = relativeDay(ride.departureAt, now);
  return (
    <Animated.View style={depth}>
      <PressableScale
        scaleTo={0.97}
        accessibilityRole="button"
        accessibilityLabel={
          ride.from +
          " to " +
          ride.to +
          ", " +
          when +
          " at " +
          formatTime(departs) +
          (arrives ? ", arriving about " + formatTime(arrives) : "") +
          ". " +
          ride.fare +
          " per seat, " +
          (rank ? ride.seatsBooked : free) +
          " of " +
          (rank ? ride.seatCapacity : capacity) +
          (rank
            ? " seats taken. Taxi from " + rank.name + ", leaves when full"
            : " seats left. Driver " + driver + (ride.driver?.verified ? ", verified" : ""))
        }
        onPress={onPress}
        style={[styles.ticket, { width }]}
      >
        <View style={styles.ticketHead}>
          {rank ? (
            <View style={styles.ticketTaxi}>
              <AppIcon name="taxi" size={18} color={p.accentText} />
            </View>
          ) : (
            <DriverAvatar name={driver} photo={photo} size={36} />
          )}
          <View style={styles.flex}>
            <View style={styles.ticketDriverRow}>
              <Text style={styles.ticketDriver} numberOfLines={1}>
                {rank ? rank.name : shortName(driver)}
              </Text>
              {!rank && ride.driver?.verified ? <AppIcon name="verified" size={14} color={p.accentText} /> : null}
            </View>
            <Text style={styles.ticketVehicle} numberOfLines={1}>
              {rank
                ? rank.loading
                  ? "Taxi · loading now"
                  : "Taxi · leaves when full"
                : ride.driver?.vehicle || "Vehicle details on booking"}
            </Text>
          </View>
          <View style={styles.ticketPrice}>
            <Text style={styles.ticketFare}>{ride.fare}</Text>
            <Text style={styles.ticketPer}>per seat</Text>
          </View>
        </View>

        <View style={styles.ticketLegs}>
          <View style={styles.ticketLeg}>
            <Odometer value={formatTime(departs)} height={26} style={styles.ticketTime} delay={300 + slot * 120} stagger={30} />
            <Text style={styles.ticketCity} numberOfLines={1}>
              {ride.from}
            </Text>
          </View>
          <View style={styles.ticketShape}>
            <RouteShape
              key={preview ? "route" : "placeholder"}
              path={preview?.path}
              width={92}
              height={38}
              stroke={2.5}
              color={p.mark}
              glow={p.accentSoft}
              glowWidth={8}
              ends={false}
              delay={350 + slot * 140}
              maxPoints={20}
            />
            <Text style={styles.ticketDuration}>{travelMinutes ? formatDuration(travelMinutes) : " "}</Text>
          </View>
          <View style={[styles.ticketLeg, styles.ticketLegEnd]}>
            {arrives ? (
              <Odometer value={formatTime(arrives)} height={26} style={styles.ticketTime} delay={420 + slot * 120} stagger={30} />
            ) : (
              <Text style={[styles.ticketTime, styles.ticketUnknown]}>--:--</Text>
            )}
            <Text style={[styles.ticketCity, styles.ticketCityEnd]} numberOfLines={1}>
              {ride.to}
            </Text>
          </View>
        </View>

        <View style={styles.perforation} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.notch, styles.notchLeft]} />
          <View style={styles.perforationLine} />
          <View style={[styles.notch, styles.notchRight]} />
        </View>

        <View style={styles.ticketFoot}>
          <View style={styles.dayChip}>
            <Text style={styles.dayChipText}>{when}</Text>
          </View>
          {preview ? <Text style={styles.ticketMeta}>{Math.round(preview.distanceKm)} km</Text> : null}
          <View style={styles.flex} />
          {rank ? (
            <>
              <View style={styles.ticketFill}>
                <View
                  style={[
                    styles.ticketFillBar,
                    { width: `${Math.round((ride.seatCapacity ? Math.min(1, ride.seatsBooked / ride.seatCapacity) : 0) * 100)}%` },
                  ]}
                />
              </View>
              <Text style={styles.ticketSeats}>
                {ride.seatsBooked}/{ride.seatCapacity} taken
              </Text>
            </>
          ) : (
            <>
              <View style={styles.seatIcons}>
                {Array.from({ length: capacity }, (_, seat) => (
                  <AppIcon key={seat} name="seat" size={12} color={seat < free ? p.mark : p.lineStrong} />
                ))}
              </View>
              <Text style={styles.ticketSeats}>{free} left</Text>
            </>
          )}
        </View>
      </PressableScale>
    </Animated.View>
  );
}

/** Invitation to drive, sized with a real fare: what a few shared seats bring back on a busy route. */
function DriveCard({ route, tilt, onPress }: { route: RouteSummary | null; tilt: Tilt; onPress: () => void }) {
  const styles = useHomeStyles();
  const p = usePalette();
  const fare = route?.fareValue;
  const glow = useAnimatedStyle(() => ({
    transform: [{ translateX: tilt.x.get() * -36 }, { translateY: tilt.y.get() * 24 }, { scale: 1 + Math.abs(tilt.x.get()) * 0.12 }],
  }));
  return (
    <PressableScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={
        "Driving somewhere? Offer a ride." +
        (route && fare
          ? " " + SHARE_SEATS + " seats at " + route.fare + " on " + route.from + " to " + route.to + " come to " + formatRand(fare * SHARE_SEATS) + "."
          : "")
      }
      onPress={onPress}
      style={styles.drive}
    >
      <Animated.View pointerEvents="none" style={[styles.driveGlow, glow]} />
      <View style={styles.driveHead}>
        <View style={styles.flex}>
          <Text style={styles.driveKicker}>Driving somewhere?</Text>
          <Text style={styles.driveTitle}>Turn empty seats into fuel money</Text>
        </View>
        <View style={styles.driveIcon}>
          <AppIcon name="car" size={20} color={p.onAccent} />
        </View>
      </View>
      {route && fare ? (
        <View style={styles.driveFigure}>
          <Odometer value={formatRand(fare * SHARE_SEATS)} height={40} style={styles.driveAmount} delay={200} />
          <Text style={styles.driveNote} numberOfLines={2}>
            {SHARE_SEATS} seats at {route.fare} on {route.from} → {route.to}
          </Text>
        </View>
      ) : null}
      <View style={styles.driveCta}>
        <Text style={styles.driveCtaText}>Offer a ride</Text>
        <View style={styles.driveCtaArrow}>
          <AppIcon name="arrow" size={14} color={p.accent} />
        </View>
      </View>
    </PressableScale>
  );
}

/** Leans the card with the phone's tilt, like holding a glossy ticket up to the light. */
function TiltCard({ tilt, children }: { tilt: Tilt; children: ReactNode }) {
  const lean = useAnimatedStyle(() => ({
    transform: [{ perspective: 900 }, { rotateY: tilt.x.get() * 5 + "deg" }, { rotateX: tilt.y.get() * -4 + "deg" }],
  }));
  return <Animated.View style={lean}>{children}</Animated.View>;
}

/**
 * Colour that moves with the tilt: leaning right brightens the card towards yellow, leaning left
 * cools it towards mint, while a soft sun and a sheen of light slide across it.
 */
function HeroLights({ tilt }: { tilt: Tilt }) {
  const styles = useHomeStyles();
  const warm = useAnimatedStyle(() => ({ opacity: interpolate(tilt.x.get(), [0, 1], [0, 0.9], Extrapolation.CLAMP) }));
  const rose = useAnimatedStyle(() => ({ opacity: interpolate(tilt.x.get(), [-1, 0], [0.75, 0], Extrapolation.CLAMP) }));
  const sun = useAnimatedStyle(() => ({ transform: [{ translateX: tilt.x.get() * -80 }, { translateY: tilt.y.get() * 60 }] }));
  const sheen = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(tilt.x.get()) + Math.abs(tilt.y.get()) * 0.5, [0, 1], [0.12, 0.7], Extrapolation.CLAMP),
    transform: [{ translateX: tilt.x.get() * 190 }, { rotate: "18deg" }],
  }));
  return (
    <View pointerEvents="none" style={styles.lights}>
      <Animated.View style={[styles.lightWarm, warm]} />
      <Animated.View style={[styles.lightRose, rose]} />
      <Animated.View style={[styles.lightSun, sun]} />
      <Animated.View style={[styles.lightSheen, sheen]} />
    </View>
  );
}

/** The person's area as the first quick destination, or the way to turn location on. */
function HereChip({ onPlan }: { onPlan: (city: string) => void }) {
  const styles = useHomeStyles();
  const p = usePalette();
  const here = useCurrentCity();
  if (here.status === "unavailable" && !here.city) return null;
  const blocked = here.status === "denied" && !here.canAsk;
  const label = here.city ?? (here.status === "locating" ? "Finding you…" : blocked ? "Turn on location" : "Use my location");
  return (
    <PressableScale
      scaleTo={0.95}
      accessibilityRole="button"
      accessibilityLabel={here.city ? "Plan a trip from " + here.city + ", where you are now" : label}
      accessibilityHint={here.city ? undefined : "Finds rides leaving near you"}
      onPress={() => {
        if (here.city) {
          onPlan(here.city);
          return;
        }
        if (blocked) {
          openLocationSettings();
          return;
        }
        haptic.tap();
        locateCity({ ask: true, force: true });
      }}
      style={styles.hereChip}
    >
      {here.status === "locating" ? <ActivityIndicator size="small" color={p.accentText} /> : <AppIcon name="locate" size={14} color={p.accentText} />}
      <Text style={styles.hereText}>{label}</Text>
    </PressableScale>
  );
}

/** A route worth taking: its real shape, travel time and distance, rides listed and the lowest fare. */
function SuggestedRouteRow({
  route,
  index,
  preview,
  nearKm,
  busiest,
  onPress,
}: {
  route: RouteSummary;
  index: number;
  preview?: RoutePreview;
  nearKm: number | null;
  busiest: boolean;
  onPress: () => void;
}) {
  const styles = useHomeStyles();
  const p = usePalette();
  const near = nearKm !== null && nearKm <= 40;
  const meta = [
    preview ? formatDuration(preview.durationMinutes) : null,
    preview ? Math.round(preview.distanceKm) + " km" : null,
    route.rides ? route.rides + (route.rides === 1 ? " ride" : " rides") : "No rides yet",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Animated.View entering={enter(5 + index)}>
      <PressableScale
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={route.from + " to " + route.to + ". " + meta + (route.fare ? ". From " + route.fare + " a seat" : "") + (near ? ". Leaves near you" : "")}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        style={styles.routeRow}
      >
        {index > 0 ? <View style={styles.routeDivider} /> : null}
        <View style={styles.routeTile}>
          <RouteShape
            key={preview ? "route" : "placeholder"}
            path={preview?.path}
            width={56}
            height={56}
            stroke={2.5}
            color={p.mark}
            glow={p.accentSoft}
            glowWidth={7}
            ends={false}
            delay={250 + index * 120}
            maxPoints={18}
          />
        </View>
        <View style={styles.flex}>
          <Text style={styles.routeCity} numberOfLines={1}>
            {route.from}
            <Text style={styles.routeArrow}>{"  →  "}</Text>
            {route.to}
          </Text>
          <Text style={styles.routeMeta} numberOfLines={1}>
            {meta}
          </Text>
          {near || busiest ? (
            <View style={styles.routeTags}>
              {near ? (
                <View style={styles.routeTag}>
                  <AppIcon name="locate" size={10} color={p.accentText} />
                  <Text style={styles.routeTagText}>Near you</Text>
                </View>
              ) : null}
              {busiest ? (
                <View style={styles.routeTag}>
                  <AppIcon name="flame" size={10} color={p.accentText} />
                  <Text style={styles.routeTagText}>Busiest</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
        {route.fare ? (
          <View style={styles.routePrice}>
            <Text style={styles.routeFrom}>from</Text>
            <Odometer value={route.fare} height={22} style={styles.routeFare} delay={300 + index * 100} stagger={30} />
          </View>
        ) : null}
      </PressableScale>
    </Animated.View>
  );
}

function TicketSkeleton({ width }: { width: number }) {
  const styles = useHomeStyles();
  const p = usePalette();
  return (
    <View style={[styles.ticket, { width }]} accessibilityLabel="Loading rides">
      <View style={styles.ticketHead}>
        <Skeleton onInk={p.dark} style={{ width: 36, height: 36, borderRadius: 18 }} />
        <View style={styles.flex}>
          <Skeleton onInk={p.dark} style={{ width: "60%", height: 14 }} />
          <Skeleton onInk={p.dark} style={{ width: "40%", height: 10, marginTop: 6 }} />
        </View>
      </View>
      <Skeleton onInk={p.dark} style={{ width: "100%", height: 44, marginTop: 16 }} />
      <Skeleton onInk={p.dark} style={{ width: "100%", height: 20, marginTop: 30 }} />
    </View>
  );
}

function dayKey(value: string | number) {
  const date = new Date(value);
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
}

/** Today and the six days after it, with how many upcoming rides leave on each. */
function buildWeek(departures: PublicTrip[], now: number): Day[] {
  const today = new Date(now);
  const weekday = new Intl.DateTimeFormat("en-ZA", { weekday: "short" });
  const full = new Intl.DateTimeFormat("en-ZA", { weekday: "long", day: "numeric", month: "long" });
  const counts = new Map<string, number>();
  for (const ride of departures) {
    if (new Date(ride.departureAt).getTime() <= now) continue;
    const key = dayKey(ride.departureAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const key = dayKey(date.getTime());
    return {
      key,
      top: offset === 0 ? "Today" : weekday.format(date),
      bottom: String(date.getDate()),
      label: offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : full.format(date),
      count: counts.get(key) ?? 0,
    };
  });
}

/** Up to six one-tap destinations: live rides first, then popular routes. */
function quickDestinations(rides: PublicTrip[], ideas: RouteSummary[], departureCity: string) {
  const home = departureCity.trim().toLowerCase();
  const seen = new Set<string>();
  return [...rides.map((ride) => ({ from: ride.from, to: ride.to })), ...ideas.map((idea) => ({ from: idea.from, to: idea.to }))]
    .filter((route) => {
      const key = route.to.trim().toLowerCase();
      if (!key || key === home || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 6);
}
