import { useTravelMode } from "@/providers/travel-mode-provider";
import { ActivityIndicator, Platform, View } from "react-native";
import { NativeTabs } from "expo-router/native-tabs";
import { Design } from "@/constants/design";
import { useColorScheme } from "@/hooks/use-color-scheme";

const C = Design.color;
// iOS 26+ draws its own glass tab bar and ignores backgroundColor, so the bar
// can only be ink (with lime accents) on older iOS and on Android. It is
// ink for drivers and in dark mode, and white for passengers in light mode.
const systemGlass =
  Platform.OS === "ios" && parseInt(String(Platform.Version), 10) >= 26;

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
  const dark = !systemGlass && (driving || scheme === "dark");
  // On the ink bar the selected tab is simply lime; on the white bar (Android) it sits on a soft lime pill.
  const selectedIcon = dark ? C.lime : C.ink;
  return (
    <NativeTabs
      backgroundColor={dark ? C.ink : C.surface}
      indicatorColor={dark ? "transparent" : C.limeSoft}
      rippleColor="rgba(212, 255, 58, 0.28)"
      tintColor={dark ? C.lime : C.ink}
      iconColor={{ default: dark ? C.onInkMuted : C.muted, selected: selectedIcon }}
      labelStyle={{
        default: { color: dark ? C.onInkMuted : C.muted },
        selected: { color: dark ? C.lime : C.ink, fontWeight: "700" },
      }}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>
          {driving ? "Dashboard" : "Home"}
        </NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: driving ? "car" : "house", selected: driving ? "car.fill" : "house.fill" }}
          md={{ default: driving ? "directions_car" : "home", selected: driving ? "directions_car" : "home" }}
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="trips">
        <NativeTabs.Trigger.Label>
          {driving ? "My Rides" : "My Trips"}
        </NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "ticket", selected: "ticket.fill" }}
          md={{
            default: "confirmation_number",
            selected: "confirmation_number",
          }}
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="messages">
        <NativeTabs.Trigger.Label>Messages</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "message", selected: "message.fill" }}
          md={{ default: "chat_bubble_outline", selected: "chat_bubble" }}
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>
          {driving ? "Driver" : "Profile"}
        </NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "person", selected: "person.fill" }}
          md={{ default: "person", selected: "person" }}
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
