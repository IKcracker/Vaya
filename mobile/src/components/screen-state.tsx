import { ScrollView, Text, View } from "react-native";
import { themedStyles, useColors } from "@/hooks/use-design";
import { AppIcon, type AppIconName } from "./app-icon";
import { BrandMark } from "./brand-mark";
import { Button } from "./ui/kit";

export function ScreenState({ icon, eyebrow, title, description, action, onPress }: {
  icon: AppIconName; eyebrow: string; title: string; description: string;
  action?: string; onPress?: () => void;
}) {
  const styles = useStyles();
  const C = useColors();
  return <ScrollView style={styles.scroll} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
    <BrandMark />
    <View style={styles.art}>
      <View style={styles.orbit} /><View style={styles.orbitInner} />
      <View style={styles.icon}><AppIcon name={icon} size={40} color={C.lime} /></View>
      <View style={styles.pin}><AppIcon name="pin" size={18} color={C.onLime} /></View>
      <View style={styles.dot} />
    </View>
    <Text style={styles.eyebrow}>{eyebrow}</Text>
    <Text style={styles.title}>{title}</Text>
    <Text style={styles.description}>{description}</Text>
    {action && onPress ? <Button label={action} onPress={onPress} arrow style={styles.button} /> : null}
    <Text style={styles.footer}>Your next journey, with Vaya.</Text>
  </ScrollView>;
}
const useStyles = themedStyles((C, t) => ({
  scroll: { flex: 1 },
  page: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 28, paddingTop: 35, paddingBottom: 110, width: "100%", maxWidth: 500, alignSelf: "center" },
  art: { width: 210, height: 190, alignItems: "center", justifyContent: "center", marginTop: 30, marginBottom: 20 },
  orbit: { position: "absolute", width: 190, height: 190, borderRadius: 95, borderWidth: 1, borderColor: C.border },
  orbitInner: { position: "absolute", width: 150, height: 150, borderRadius: 75, backgroundColor: C.limeSoft },
  icon: { width: 88, height: 88, backgroundColor: C.ink, borderRadius: 28, alignItems: "center", justifyContent: "center", transform: [{ rotate: "-8deg" }], boxShadow: t.shadow.float },
  pin: { position: "absolute", width: 40, height: 40, borderRadius: 20, backgroundColor: C.lime, right: 8, top: 28, alignItems: "center", justifyContent: "center", boxShadow: t.shadow.card },
  dot: { position: "absolute", width: 13, height: 13, borderRadius: 7, backgroundColor: t.dark ? C.lime : C.ink, left: 21, bottom: 26 },
  eyebrow: { fontSize: 12, fontWeight: "800", letterSpacing: 1.2, color: C.primary, marginBottom: 12 },
  title: { fontSize: 30, lineHeight: 36, fontWeight: "800", letterSpacing: -0.9, color: C.text, textAlign: "center" },
  description: { color: C.muted, fontSize: 14, lineHeight: 22, textAlign: "center", marginTop: 14, maxWidth: 310 },
  button: { marginTop: 28, width: "100%" },
  footer: { marginTop: 24, color: C.muted, fontSize: 12 },
}));
