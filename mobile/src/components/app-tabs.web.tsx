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
  // Docked bar: white in light mode, ink in dark mode and for drivers. On ink the selected tab
  // turns lime; on white its icon sits on a soft lime pill (lime text is unreadable on white).
  const iconColor = isFocused ? (dark ? C.lime : C.ink) : dark ? C.onInkMuted : C.muted;
  return (
    <Pressable
      {...props}
      onPress={onPress ?? undefined}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      style={({ pressed }) => [
        styles.tab,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.iconWrap, isFocused && !dark && styles.iconWrapActive]}>
        <AppIcon name={icon} size={21} color={iconColor} />
      </View>
      <Text
        style={[
          styles.label,
          dark && styles.labelDark,
          isFocused && (dark ? styles.activeLabelDark : styles.activeLabel),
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
    bottom: 0,
    left: 0,
    right: 0,
    minHeight: 72,
    paddingTop: 8,
    paddingBottom: 10,
    paddingHorizontal: 8,
    borderTopWidth: 1,
    borderTopColor: C.border,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    boxShadow: "0px -8px 30px rgba(12, 13, 11, 0.06)",
    backgroundColor: C.surface,
    flexDirection: "row",
    justifyContent: "center",
  },
  listDark: { backgroundColor: C.ink, borderTopColor: C.inkLine, boxShadow: "0px -10px 30px rgba(0, 0, 0, 0.4)" },
  tab: {
    flex: 1,
    maxWidth: 140,
    minHeight: 54,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    gap: 3,
  },
  iconWrap: { width: 56, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  iconWrapActive: { backgroundColor: C.limeSoft },
  label: { fontSize: 12, fontWeight: "600", color: C.muted },
  labelDark: { color: C.onInkMuted },
  activeLabel: { color: C.ink, fontWeight: "700" },
  activeLabelDark: { color: C.lime, fontWeight: "700" },
  pressed: { opacity: 0.7 },
});
