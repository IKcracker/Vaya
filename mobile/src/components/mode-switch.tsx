import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import { useTravelMode } from "@/providers/travel-mode-provider";
import { themedStyles, useColors } from "@/hooks/use-design";
import { haptic } from "@/lib/haptics";
import { AppIcon } from "./app-icon";
import { PressableScale } from "./ui/motion";

/** Pill that flips between passenger and driver mode and returns to home. */
export function ModeSwitch() {
  const styles = useStyles();
  const C = useColors();
  const { mode, setMode } = useTravelMode();
  const router = useRouter();
  const target = mode === "driver" ? "passenger" : "driver";
  return (
    <PressableScale
      scaleTo={0.96}
      accessibilityRole="button"
      accessibilityLabel={`Switch to ${target} mode`}
      onPress={() => {
        haptic.select();
        setMode(target);
        router.replace("/");
      }}
      style={styles.button}
    >
      <View style={styles.icon}>
        <AppIcon name="swap" size={14} color={C.primary} />
      </View>
      <Text style={styles.label}>Switch to {target}</Text>
      <AppIcon name="onward" size={14} color={C.placeholder} />
    </PressableScale>
  );
}

const useStyles = themedStyles((C) => ({
  button: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    paddingLeft: 6,
    paddingRight: 14,
    borderRadius: 22,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    marginVertical: 8,
  },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: C.limeSoft },
  label: { color: C.text, fontSize: 13.5, fontWeight: "700" },
}));
