import { Pressable, Text } from "react-native";
import { themedStyles } from "@/hooks/use-design";
export function RetryButton({ onPress, center = false }: { onPress: () => void; center?: boolean }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.button, center && styles.center, pressed && styles.pressed]}
    >
      <Text style={styles.text}>Try again</Text>
    </Pressable>
  );
}
const useStyles = themedStyles((C) => ({
  button: {
    alignSelf: "flex-start",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
    marginTop: 12,
  },
  center: { alignSelf: "center" },
  text: { color: C.primary, fontSize: 14, fontWeight: "600" },
  pressed: { opacity: 0.65 },
}));
