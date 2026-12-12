import { useEffect } from "react";
import { ScrollView, Text, View } from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  ReduceMotion,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import type { PublicTrip } from "@/lib/api";
import { useHomeStyles } from "@/constants/home-styles";
import { usePalette } from "@/hooks/use-palette";
import { haptic } from "@/lib/haptics";
import { distanceToTown } from "@/lib/location";
import { fareValue, formatRand } from "@/lib/routes";
import { AppIcon, type AppIconName } from "./app-icon";
import { PressableScale, enter } from "./ui/motion";
import { Odometer } from "./ui/odometer";

/** A day in the coming week and how many rides leave on it. */
export type WeekDay = { key: string; top: string; label: string; count: number };

/** Rides that leave within this distance of the person count as near them. */
const NEAR_KM = 60;

/**
 * The coming week at a glance: rides per day as bars (the busiest day lit), then seats
 * open, the cheapest seat and how many rides leave near the person (or how many places
 * the rides go to when their position isn't known).
 */
export function WeekGlance({
  rides,
  days,
  coords,
  step,
}: {
  /** Upcoming rides that leave within the seven days shown. */
  rides: PublicTrip[];
  days: WeekDay[];
  coords: { latitude: number; longitude: number } | null;
  /** Where this section sits in the page's entrance order. */
  step: number;
}) {
  const styles = useHomeStyles();
  const p = usePalette();
  const seats = rides.reduce((total, ride) => total + Math.max(0, ride.availableSeats), 0);
  const cheapest = rides.reduce<{ fare: number; from: string; to: string } | null>((low, ride) => {
    const fare = fareValue(ride);
    return fare > 0 && (!low || fare < low.fare) ? { fare, from: ride.from, to: ride.to } : low;
  }, null);
  const near = coords
    ? rides.filter((ride) => {
        const km = distanceToTown(ride.from, coords);
        return km !== null && km <= NEAR_KM;
      }).length
    : null;
  const places = new Set(rides.map((ride) => ride.to.trim().toLowerCase())).size;
  const busiest = days.reduce((best, day, index) => (day.count > days[best].count ? index : best), 0);
  const peak = days[busiest];

  return (
    <View style={styles.glance}>
      <Animated.View entering={enter(step)} style={styles.glanceCard}>
        <View style={styles.glanceHead}>
          <View style={styles.flex}>
            <Text style={styles.glanceLabel}>Departures</Text>
            <Odometer
              value={String(rides.length)}
              height={40}
              style={styles.glanceCount}
              delay={250}
              accessibilityLabel={rides.length + (rides.length === 1 ? " ride" : " rides") + " leaving in the next seven days"}
            />
          </View>
          {peak?.count ? (
            <View style={styles.glancePeak}>
              <AppIcon name="flame" size={12} color={p.accentText} />
              <Text style={styles.glancePeakText} numberOfLines={1}>
                Busiest {peak.label.split(",")[0]}
              </Text>
            </View>
          ) : null}
        </View>
        <GlanceBars days={days} busiest={busiest} />
      </Animated.View>
      <View style={styles.glanceTiles}>
        <GlanceTile
          icon="seat"
          value={String(seats)}
          label="Seats open"
          note={"on " + rides.length + (rides.length === 1 ? " ride" : " rides")}
          step={step + 1}
        />
        <GlanceTile
          icon="cash"
          value={cheapest ? formatRand(cheapest.fare) : "-"}
          label="Cheapest seat"
          note={cheapest ? cheapest.from + " → " + cheapest.to : "No fares yet"}
          step={step + 2}
          divider
        />
        {near !== null ? (
          <GlanceTile icon="locate" value={String(near)} label="Near you" note={"within " + NEAR_KM + " km"} step={step + 3} divider />
        ) : (
          <GlanceTile icon="pin" value={String(places)} label="Destinations" note="towns to go to" step={step + 3} divider />
        )}
      </View>
    </View>
  );
}

/** Seven bars that grow in one after another; the busiest day is the bright one. */
function GlanceBars({ days, busiest }: { days: WeekDay[]; busiest: number }) {
  const styles = useHomeStyles();
  const grow = useSharedValue(0);
  const max = Math.max(1, ...days.map((day) => day.count));
  useEffect(() => {
    grow.set(withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System }));
  }, [grow]);
  return (
    <View
      style={styles.glanceBars}
      accessible
      accessibilityLabel={days.map((day) => day.label.split(",")[0] + " " + day.count).join(", ")}
    >
      {days.map((day, index) => (
        <GlanceBar key={day.key} day={day} index={index} ratio={day.count / max} peak={index === busiest && day.count > 0} grow={grow} />
      ))}
    </View>
  );
}

function GlanceBar({
  day,
  index,
  ratio,
  peak,
  grow,
}: {
  day: WeekDay;
  index: number;
  ratio: number;
  peak: boolean;
  grow: SharedValue<number>;
}) {
  const styles = useHomeStyles();
  const start = 0.08 + index * 0.06;
  const rise = useAnimatedStyle(() => ({
    transform: [{ scaleY: interpolate(grow.get(), [start, start + 0.5], [0, 1], Extrapolation.CLAMP) }],
  }));
  const count = useAnimatedStyle(() => ({
    opacity: interpolate(grow.get(), [start + 0.3, start + 0.5], [0, 1], Extrapolation.CLAMP),
  }));
  return (
    <View style={styles.glanceColumn}>
      <View style={styles.glanceTrack}>
        {day.count ? (
          <Animated.Text style={[styles.glanceBarCount, peak && styles.glanceBarCountPeak, count]}>{day.count}</Animated.Text>
        ) : null}
        <Animated.View
          style={[
            styles.glanceBar,
            { height: day.count ? (`${Math.max(12, ratio * 80)}%` as const) : 4 },
            peak ? styles.glanceBarPeak : day.count ? null : styles.glanceBarEmpty,
            rise,
          ]}
        />
      </View>
      <Text style={[styles.glanceDay, peak && styles.glanceDayPeak]} numberOfLines={1}>
        {day.top}
      </Text>
    </View>
  );
}

/** One column of the stats card: icon, label, the number, and what it counts. */
function GlanceTile({ icon, value, label, note, step, divider = false }: { icon: AppIconName; value: string; label: string; note: string; step: number; divider?: boolean }) {
  const styles = useHomeStyles();
  const p = usePalette();
  return (
    <Animated.View entering={enter(step)} style={[styles.glanceTile, divider && styles.glanceTileDivider]} accessible accessibilityLabel={label + ": " + value + ", " + note}>
      <AppIcon name={icon} size={20} color={p.accentText} />
      <Text style={styles.glanceTileLabel} numberOfLines={1}>
        {label}
      </Text>
      <Odometer value={value} height={26} style={styles.glanceValue} delay={350 + step * 40} stagger={30} />
      <Text style={styles.glanceNote} numberOfLines={1}>
        {note}
      </Text>
    </Animated.View>
  );
}

const STEPS: { icon: AppIconName; title: string; text: string }[] = [
  {
    icon: "search",
    title: "Search your route",
    text: "Say where you're leaving from and where you're going. Taxis and rides near you come first.",
  },
  {
    icon: "ticket",
    title: "Book your seat",
    text: "See the fare and when the taxi should leave. Pay online, or reserve and pay cash at the rank.",
  },
  {
    icon: "taxi",
    title: "Show your code and board",
    text: "At the rank, show the marshal your booking code. Your seat is held until the taxi is ready to leave.",
  },
];

/** Three steps from search to seat, for people who haven't booked a trip yet. */
export function HowItWorks({ step }: { step: number }) {
  const styles = useHomeStyles();
  const p = usePalette();
  return (
    <View style={styles.steps}>
      {STEPS.map((item, index) => (
        <Animated.View key={item.title} entering={enter(step + index)} style={styles.stepRow}>
          <View style={styles.stepRail}>
            <View style={styles.stepNumber}>
              <Text style={styles.stepNumberText}>{index + 1}</Text>
            </View>
            {index < STEPS.length - 1 ? <View style={styles.stepLine} /> : null}
          </View>
          <View style={[styles.flex, index < STEPS.length - 1 && styles.stepGap]}>
            <View style={styles.stepTitleRow}>
              <Text style={styles.stepTitle}>{item.title}</Text>
              <AppIcon name={item.icon} size={15} color={p.accentText} />
            </View>
            <Text style={styles.stepText}>{item.text}</Text>
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

export type TrustDestination = "/help-support" | "/payment-methods" | "/profile-safety" | "/auth";

/** What keeps a shared ride safe, each with the page that explains or acts on it. */
export function TrustCarousel({
  signedIn,
  step,
  onNavigate,
}: {
  signedIn: boolean;
  step: number;
  onNavigate: (destination: TrustDestination) => void;
}) {
  const styles = useHomeStyles();
  const p = usePalette();
  const cards: { icon: AppIconName; title: string; text: string; action: string; to: TrustDestination }[] = [
    {
      icon: "clock",
      title: "Know before you go",
      text: "See how full a taxi is and when it should leave, so you arrive at the rank at the right time.",
      action: "How it works",
      to: "/help-support",
    },
    {
      icon: "verified",
      title: "Verified drivers",
      text: "Drivers upload their ID, licence, registration, roadworthy and insurance. Look for the badge.",
      action: "How checks work",
      to: "/help-support",
    },
    {
      icon: "card",
      title: "Pay securely",
      text: "Pay with card or Instant EFT on PayFast. Vaya never stores your card details.",
      action: "Payment methods",
      to: "/payment-methods",
    },
    {
      icon: "shield",
      title: "Report a concern",
      text: "Something not right on a trip? Tell the Vaya team and they'll follow up.",
      action: signedIn ? "Report" : "Sign in to report",
      to: signedIn ? "/profile-safety" : "/auth",
    },
    {
      icon: "help",
      title: "Help when you need it",
      text: "Answers about booking, payments and safety, and a way to reach us.",
      action: "Get help",
      to: "/help-support",
    },
  ];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={232}
      decelerationRate="fast"
      style={styles.bleed}
      contentContainerStyle={styles.trustRow}
    >
      {cards.map((card, index) => (
        <Animated.View key={card.title} entering={enter(step + index)}>
          <PressableScale
            scaleTo={0.97}
            accessibilityRole="button"
            accessibilityLabel={card.title + ". " + card.text + " " + card.action}
            onPress={() => {
              haptic.tap();
              onNavigate(card.to);
            }}
            style={styles.trustCard}
          >
            <View style={styles.trustIcon}>
              <AppIcon name={card.icon} size={18} color={p.accentText} />
            </View>
            <Text style={styles.trustTitle}>{card.title}</Text>
            <Text style={styles.trustText} numberOfLines={3}>
              {card.text}
            </Text>
            <View style={styles.flex} />
            <View style={styles.trustAction}>
              <Text style={styles.trustActionText}>{card.action}</Text>
              <AppIcon name="arrow" size={12} color={p.accentText} />
            </View>
          </PressableScale>
        </Animated.View>
      ))}
    </ScrollView>
  );
}
