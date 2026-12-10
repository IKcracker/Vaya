import { Text, View } from "react-native";
import { VOLT } from "@/constants/design";
import { themedStyles } from "@/hooks/use-design";
import type { DriverEarnings } from "@/lib/auth";
import { formatRand } from "@/lib/routes";

/**
 * Monthly earnings as bars, oldest first. Highlighted months are lime; the rest are quiet.
 * By default only the latest month is highlighted and labelled with its amount.
 */
export function EarningsBars({
  chart,
  height = 120,
  highlight = (index, count) => index === count - 1,
  values = "latest",
  compact = false,
}: {
  chart: DriverEarnings["chart"];
  /** Height of the tallest bar. */
  height?: number;
  highlight?: (index: number, count: number) => boolean;
  /** Which bars show their amount above them. */
  values?: "latest" | "highlighted" | "none";
  /** Smaller labels and bars, for cards. */
  compact?: boolean;
}) {
  const styles = useStyles();
  const max = Math.max(1, ...chart.map((item) => item.amountCents));
  return (
    <View
      style={[styles.chart, compact && styles.chartCompact]}
      accessible
      accessibilityLabel={"Monthly earnings: " + chart.map((item) => `${item.label} ${formatRand(item.amountCents / 100)}`).join(", ")}
    >
      {chart.map((item, index) => {
        const lit = highlight(index, chart.length);
        const latest = index === chart.length - 1;
        const labelled = values === "highlighted" ? lit && item.amountCents > 0 : values === "latest" ? latest : false;
        return (
          <View key={item.label + index} style={styles.column}>
            <View style={[styles.track, { height: height + (values === "none" ? 0 : 20) }]}>
              {labelled ? (
                <Text style={[styles.value, compact && styles.valueCompact]} numberOfLines={1}>
                  {formatRand(item.amountCents / 100)}
                </Text>
              ) : null}
              <View
                style={[
                  styles.bar,
                  compact && styles.barCompact,
                  lit ? styles.barLit : styles.barQuiet,
                  { height: Math.max(compact ? 4 : 6, (height * item.amountCents) / max) },
                ]}
              />
            </View>
            <Text style={[styles.month, compact && styles.monthCompact, latest && styles.monthLatest]} numberOfLines={1}>
              {compact ? item.label.slice(0, 1) : item.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = themedStyles((C, t) => ({
  chart: { flexDirection: "row", gap: 8 },
  chartCompact: { gap: 6 },
  column: { flex: 1, alignItems: "center", gap: 6 },
  track: { alignSelf: "stretch", alignItems: "center", justifyContent: "flex-end", borderBottomWidth: 1, borderBottomColor: C.divider },
  value: { color: C.text, fontSize: 11, fontWeight: "800", marginBottom: 5, fontVariant: ["tabular-nums"] },
  valueCompact: { fontSize: 10 },
  bar: { width: "72%", maxWidth: 30, borderTopLeftRadius: 9, borderTopRightRadius: 9, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
  barCompact: { maxWidth: 22, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  barLit: { backgroundColor: C.lime, backgroundImage: VOLT, borderWidth: t.dark ? 0 : 1, borderColor: C.mark },
  barQuiet: { backgroundColor: t.dark ? C.inkLine : C.border },
  month: { color: C.muted, fontSize: 12, fontWeight: "600" },
  monthCompact: { fontSize: 10.5 },
  monthLatest: { color: C.text, fontWeight: "800" },
}));
