import { useEffect } from "react";
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from "react-native-reanimated";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
const ROLL = { damping: 24, stiffness: 160, mass: 1, reduceMotion: ReduceMotion.System };

/**
 * Text whose digits roll into place like a departure board. Digits roll up from
 * zero when they first appear and roll to the new figure whenever the value
 * changes; any other character is drawn as-is. Columns are keyed from the right,
 * so "9:59" becoming "10:00" keeps the minutes in place.
 *
 * `height` is the line height of one row and must match the text style.
 */
export function Odometer({
  value,
  style,
  height,
  delay = 0,
  stagger = 40,
  accessibilityLabel,
}: {
  value: string;
  style: StyleProp<TextStyle>;
  height: number;
  delay?: number;
  stagger?: number;
  accessibilityLabel?: string;
}) {
  const chars = value.split("");
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={accessibilityLabel ?? value} style={styles.row}>
      <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {chars.map((char, index) => {
          const slot = chars.length - index;
          return /\d/.test(char) ? (
            <Digit key={"d" + slot} digit={Number(char)} style={style} height={height} delay={delay + index * stagger} />
          ) : (
            <Text key={"s" + slot + char} style={[style, styles.tabular, { height, lineHeight: height }]}>
              {char}
            </Text>
          );
        })}
      </View>
    </View>
  );
}

function Digit({ digit, style, height, delay }: { digit: number; style: StyleProp<TextStyle>; height: number; delay: number }) {
  const reduced = useReducedMotion();
  const offset = useSharedValue(reduced ? -digit * height : 0);
  useEffect(() => {
    const target = -digit * height;
    offset.set(reduced ? target : withDelay(delay, withSpring(target, ROLL)));
  }, [delay, digit, height, offset, reduced]);
  const rolled = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  return (
    <View style={{ height, overflow: "hidden" }}>
      <Animated.View style={rolled}>
        {DIGITS.map((item) => (
          <Text key={item} style={[style, styles.tabular, { height, lineHeight: height }]}>
            {item}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start" },
  tabular: { fontVariant: ["tabular-nums"], includeFontPadding: false },
});
