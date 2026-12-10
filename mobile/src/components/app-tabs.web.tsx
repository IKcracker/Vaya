import { useTravelMode } from "@/providers/travel-mode-provider";
import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  type TabTriggerSlotProps,
} from "expo-router/ui";
import {
  Pressable,
  StyleSheet,
  Text,
  ActivityIndicator,
  View,
} from "react-native";
import { Design } from "@/constants/design";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { AppIcon, type AppIconName } from "./app-icon";

const C = Design.color;

export default function AppTabs() {
  const { mode, loading } = useTravelMode();
  const scheme = useColorScheme();
  if (loading)
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.background }}>
        <ActivityIndicator color={C.primary} />
      </View>
    );
  const driving = mode === "driver";
  const dark = scheme === "dark" || driving;
  return (
    <Tabs style={styles.root}>
      <TabSlot style={styles.content} />
      <TabList style={[styles.list, dark && styles.listDark]}>
        <TabTrigger name="home" href="/" asChild>
          <TabButton icon={driving ? "car" : "home"}>{driving ? "Dashboard" : "Home"}</TabButton>
        </TabTrigger>
        <TabTrigger name="trips" href="/trips" asChild>
          <TabButton icon="ticket">{driving ? "My rides" : "My trips"}</TabButton>
        </TabTrigger>
        <TabTrigger name="messages" href="/messages" asChild>
          <TabButton icon="messages">Messages</TabButton>
        </TabTrigger>
        <TabTrigger name="profile" href="/profile" asChild>
          <TabButton icon="profile">{driving ? "Driver" : "Profile"}</TabButton>
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, "ref"> & {
  icon: AppIconName;
};

function TabButton({
  children,
  isFocused,
  icon,
  onPress,
  ...props
}: TabButtonProps) {
  const { mode } = useTravelMode();
  const dark = useColorScheme() === "dark" || mode === "driver";
  // White bar in light mode, ink bar in dark mode and for drivers; the selected tab is a sunset-orange pill with ink content.
  const iconColor = isFocused ? C.ink : dark ? C.onInkMuted : C.muted;
  return (
    <Pressable
      {...props}
      onPress={onPress ?? undefined}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      style={({ pressed }) => [
        styles.tab,
        isFocused && styles.active,
        pressed && styles.pressed,
      ]}
    >
      <AppIcon name={icon} size={20} color={iconColor} />
      <Text
        style={[
          styles.label,
          dark && styles.labelDark,
          isFocused && styles.activeLabel,
        ]}
        numberOfLines={1}
      >
        {children}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.background },
  content: { flex: 1 },
  list: {
    position: "absolute",
    bottom: 14,
    alignSelf: "center",
    width: "92%",
    maxWidth: 560,
    minHeight: 70,
    padding: 7,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: Design.radius.pill,
    boxShadow: Design.shadow.float,
    backgroundColor: C.surface,
    flexDirection: "row",
    justifyContent: "center",
    gap: 4,
  },
  listDark: { backgroundColor: C.ink, borderColor: C.inkLine, boxShadow: "0px 14px 40px rgba(0, 0, 0, 0.35)" },
  tab: {
    flex: 1,
    maxWidth: 140,
    minHeight: 56,
    borderRadius: Design.radius.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    gap: 4,
  },
  active: { backgroundColor: C.lime },
  label: { fontSize: 12, fontWeight: "600", color: C.muted },
  labelDark: { color: C.onInkMuted },
  activeLabel: { color: C.ink, fontWeight: "700" },
  pressed: { opacity: 0.7 },
});
