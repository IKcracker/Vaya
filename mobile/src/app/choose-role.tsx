import { useTravelMode } from "@/providers/travel-mode-provider";
import { useRouter } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppIcon, type AppIconName } from "@/components/app-icon";
import { ScreenHeader } from "@/components/ui/kit";
import { PressableScale, enter } from "@/components/ui/motion";
import { themedStyles, useColors } from "@/hooks/use-design";
import { haptic } from "@/lib/haptics";

export default function ChooseRoleScreen() {
  const router = useRouter();
  const { setMode } = useTravelMode();
  const styles = useStyles();
  const C = useColors();
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.page}>
        <ScreenHeader onBack={() => router.back()} />
        <Animated.View entering={enter(0)}>
          <Text style={styles.eyebrow}>WELCOME TO VAYA</Text>
          <Text style={styles.title} accessibilityRole="header">
            How will you travel?
          </Text>
          <Text style={styles.subtitle}>Choose how you want to use Vaya</Text>
        </Animated.View>

        <View style={styles.cards}>
          <Animated.View entering={enter(1)}>
            <RoleCard
              icon="seat"
              title="Passenger"
              text="Book taxi seats and rides"
              onPress={() => {
                haptic.select();
                setMode("passenger");
                router.replace("/");
              }}
            />
          </Animated.View>
          <Animated.View entering={enter(2)}>
            <RoleCard
              icon="car"
              title="Driver"
              text="Offer rides and earn"
              onPress={() => {
                haptic.select();
                setMode("driver");
                router.replace("/");
              }}
            />
          </Animated.View>
        </View>

        <Animated.View entering={enter(3)} style={styles.note}>
          <AppIcon name="info" size={18} color={C.muted} />
          <Text style={styles.noteText}>
            You can switch roles anytime from your profile.
          </Text>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

function RoleCard({
  icon,
  title,
  text,
  onPress,
}: {
  icon: AppIconName;
  title: string;
  text: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <PressableScale
      scaleTo={0.98}
      accessibilityRole="button"
      onPress={onPress}
      style={styles.card}
    >
      <View style={styles.iconWrap}>
        <AppIcon name={icon} size={24} color={C.primary} />
      </View>
      <View style={styles.cardCopy}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.cardText}>{text}</Text>
      </View>
      <View style={styles.go}>
        <AppIcon name="arrow" size={16} color={C.text} />
      </View>
    </PressableScale>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  page: {
    flex: 0,
    paddingHorizontal: 20,
    paddingTop: 8,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    flexGrow: 1,
    paddingBottom: 24,
  },
  eyebrow: {
    color: C.primary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginTop: 28,
  },
  title: {
    color: C.text,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "800",
    letterSpacing: -0.9,
    marginTop: 8,
    flexShrink: 1,
  },
  subtitle: {
    color: C.muted,
    fontSize: 15,
    marginTop: 6,
    flexShrink: 1,
    lineHeight: 22,
  },
  cards: { gap: 14, marginTop: 28 },
  card: {
    minHeight: 104,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 24,
    backgroundColor: C.surface,
    boxShadow: t.shadow.card,
    paddingHorizontal: 18,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  cardCopy: { flex: 1 },
  cardTitle: { color: C.text, fontSize: 18, fontWeight: "800", letterSpacing: -0.3, flexShrink: 1 },
  cardText: { color: C.muted, fontSize: 14, marginTop: 3, flexShrink: 1 },
  go: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  note: {
    marginTop: 28,
    marginBottom: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: C.field,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  noteText: { flex: 1, color: C.muted, fontSize: 14, lineHeight: 20, flexShrink: 1 },
}));
