import { Text, View } from "react-native";
import { themedStyles } from "@/hooks/use-design";

/** Vaya logo: ink tile with a sunset-orange "v". `inverted` is for ink backgrounds. */
export function BrandMark({ inverted = false, compact = false }: { inverted?: boolean; compact?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.brand} accessibilityRole="header" accessibilityLabel="Vaya">
      <View style={[styles.mark, inverted && styles.markInverted]}>
        <Text style={[styles.letter, inverted && styles.letterInverted]}>v</Text>
        <View style={[styles.dot, inverted && styles.dotInverted]} />
      </View>
      {!compact ? (
        <Text style={[styles.name, inverted && styles.nameInverted]}>
          vaya<Text style={[styles.nameDot, inverted && styles.nameDotInverted]}>.</Text>
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = themedStyles((C, t) => ({
  brand: { flexDirection: "row", alignItems: "center", gap: 9 },
  mark: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: C.ink,
    borderWidth: t.dark ? 1 : 0,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  markInverted: { backgroundColor: C.lime, borderWidth: 0 },
  letter: { color: C.lime, fontSize: 30, fontWeight: "900", marginTop: -5, letterSpacing: -2 },
  letterInverted: { color: C.onLime },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.lime, position: "absolute", right: 6, bottom: 7 },
  dotInverted: { backgroundColor: C.onLime },
  name: { color: C.text, fontSize: 27, fontWeight: "900", letterSpacing: -1.2 },
  nameInverted: { color: C.onInk },
  nameDot: { color: C.primary },
  nameDotInverted: { color: C.lime },
}));
