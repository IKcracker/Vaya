import { Pressable, StyleSheet, Text } from "react-native";
import { Design } from "@/constants/design";
export function RetryButton({ onPress, center = false }: { onPress: () => void; center?: boolean }) {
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
const styles = StyleSheet.create({
  button: {
    alignSelf: "flex-start",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Design.color.border,
    backgroundColor: Design.color.background,
    marginTop: 12,
  },
  center: { alignSelf: "center" },
  text: { color: Design.color.primary, fontSize: 14, fontWeight: "600" },
  pressed: { opacity: 0.65 },
});
