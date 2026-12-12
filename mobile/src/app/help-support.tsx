import { useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppIcon } from "@/components/app-icon";
import { Button, ScreenHeader } from "@/components/ui/kit";
import { enter } from "@/components/ui/motion";
import { themedStyles, useColors } from "@/hooks/use-design";
import { submitSupportRequest } from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

const REVEAL = FadeIn.duration(220).reduceMotion(ReduceMotion.System);

const topics = [
  {
    title: "Booking a Taxi Seat",
    body: "Search your route and pick a taxi time. Taxis leave when full, so the time shown is a guide; the marshal updates it as the taxi fills. You pay online when you book (a small booking fee applies), and the seat is yours once the payment goes through. You have 15 minutes to pay before the seat goes back on sale.",
  },
  {
    title: "At the Rank",
    body: "Open your ticket from My Trips and show the booking code to the marshal. The ticket shows the rank, the drop-off point and your taxi's number plate once it is assigned. Arrive before the leaving time shown on your ticket. If you missed the taxi, contact support to be rebooked or refunded.",
  },
  {
    title: "Booking a Private Ride",
    body: "Search a route, choose a verified driver, select seats and complete payment. Your booking appears in My Trips after confirmation.",
  },
  {
    title: "Becoming a Driver",
    body: "Create a driver profile, add at least one vehicle and complete driver and vehicle verification before publishing rides.",
  },
  {
    title: "Vehicle Verification",
    body: "Each vehicle is verified separately. Upload the required registration and roadworthy documents from My Vehicles.",
  },
  {
    title: "Payments & Earnings",
    body: "Passenger payments are processed securely by PayFast. A booking is confirmed once PayFast confirms the payment, usually within a minute. Driver earnings are calculated from settled payments on completed bookings.",
  },
  {
    title: "Safety & Reporting",
    body: "Use Report an Issue for safety-related concerns. Include the trip where possible so Vaya Operations can investigate quickly.",
  },
  {
    title: "Account Settings",
    body: "Profile, privacy, notifications, vehicle and payment activity settings are available from Settings.",
  },
];

export default function HelpSupportScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const { session } = usePassengerAuth();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const filtered = useMemo(
    () =>
      topics.filter((t) =>
        t.title.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [query],
  );
  const incomplete = subject.trim().length < 3 || message.trim().length < 10;

  async function submit() {
    if (!session || saving) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const r = await submitSupportRequest(session, { subject, message });
      setSuccess(`Support request ${r.supportRequest.reference} was created.`);
      setSubject("");
      setMessage("");
      setFormOpen(false);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to contact support",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title="Help & Support" fallback="/settings" />

        <Animated.View entering={enter(0)} style={styles.search}>
          <AppIcon name="search" size={18} color={C.muted} />
          <TextInput
            accessibilityLabel="Search for help..."
            value={query}
            onChangeText={setQuery}
            placeholder="Search for help..."
            placeholderTextColor={C.placeholder}
            selectionColor={C.primary}
            style={styles.input}
          />
        </Animated.View>

        <Animated.View entering={enter(1)}>
          <Text style={styles.section}>TOPICS</Text>
          <View style={styles.list}>
            {filtered.length ? (
              filtered.map((topic, index) => {
                const open = selected === topic.title;
                return (
                  <View key={topic.title}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: open }}
                      onPress={() => setSelected(open ? null : topic.title)}
                      style={({ pressed }) => [styles.topic, pressed && styles.rowPressed]}
                    >
                      <View style={[styles.tile, open && styles.tileOpen]}>
                        <AppIcon name="help" size={18} color={open ? C.onLime : C.primary} />
                      </View>
                      <View style={styles.flex}>
                        <Text style={styles.rowTitle}>{topic.title}</Text>
                        {open ? (
                          <Animated.Text entering={REVEAL} style={styles.answer}>
                            {topic.body}
                          </Animated.Text>
                        ) : null}
                      </View>
                      <View style={[styles.chevron, open && styles.chevronOpen]}>
                        <AppIcon name="chevron" size={16} color={C.placeholder} />
                      </View>
                    </Pressable>
                    {index < filtered.length - 1 ? <View style={styles.divider} /> : null}
                  </View>
                );
              })
            ) : (
              <Text style={styles.noResults}>No help topics match your search.</Text>
            )}
          </View>
        </Animated.View>

        <Animated.View entering={enter(2)}>
          {formOpen ? (
            <Animated.View entering={REVEAL} style={styles.form}>
              <View style={styles.formHead}>
                <View style={styles.tile}>
                  <AppIcon name="mail" size={18} color={C.primary} />
                </View>
                <Text style={styles.formTitle}>Contact Vaya Support</Text>
              </View>
              <TextInput
                accessibilityLabel="Subject"
                value={subject}
                onChangeText={setSubject}
                placeholder="Subject"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
                style={styles.field}
                maxLength={160}
              />
              <TextInput
                accessibilityLabel="Tell us what you need help with..."
                value={message}
                onChangeText={setMessage}
                placeholder="Tell us what you need help with..."
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
                style={[styles.field, styles.message]}
                multiline
                maxLength={3000}
              />
              <Button
                label="Send Support Request"
                icon="send"
                loading={saving}
                disabled={incomplete}
                onPress={() => void submit()}
                style={styles.send}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => setFormOpen(false)}
                style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            </Animated.View>
          ) : (
            <Button
              label="Contact Support"
              icon="mail"
              onPress={() => setFormOpen(true)}
              style={styles.contact}
            />
          )}

          <Button
            label="Report a Safety Issue"
            variant="outline"
            icon="shield"
            onPress={() => router.push("/profile-safety")}
            style={styles.secondary}
          />
        </Animated.View>

        {success ? (
          <Animated.View entering={REVEAL} style={styles.success}>
            <AppIcon name="check" size={18} color={C.success} />
            <Text style={styles.successText}>{success}</Text>
          </Animated.View>
        ) : null}
        {error ? (
          <Animated.View entering={REVEAL} style={styles.error}>
            <AppIcon name="alert" size={18} color={C.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </Animated.View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  page: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 40,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  search: {
    marginTop: 16,
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: C.field,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 16,
  },
  input: {
    flex: 1,
    minHeight: 54,
    color: C.text,
    fontSize: 15,
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  section: {
    color: C.muted,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.6,
    marginTop: 24,
    marginBottom: 10,
    marginLeft: 4,
  },
  list: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 24,
    boxShadow: t.shadow.card,
    overflow: "hidden",
  },
  topic: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowPressed: { backgroundColor: C.field },
  divider: { height: 1, marginLeft: 62, backgroundColor: C.divider },
  tile: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  tileOpen: { backgroundColor: C.lime },
  rowTitle: {
    color: C.text,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "600",
    marginTop: 8,
  },
  answer: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 6,
    paddingBottom: 4,
  },
  chevron: { marginTop: 10 },
  chevronOpen: { transform: [{ rotate: "90deg" }] },
  noResults: { color: C.muted, fontSize: 14, textAlign: "center", padding: 20 },
  form: {
    marginTop: 20,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 24,
    boxShadow: t.shadow.card,
    padding: 16,
  },
  formHead: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  formTitle: {
    flex: 1,
    color: C.text,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  field: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: C.field,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: C.text,
    fontSize: 15,
    marginBottom: 10,
  },
  message: {
    minHeight: 120,
    textAlignVertical: "top",
  },
  send: { marginTop: 6 },
  cancel: {
    minHeight: 48,
    marginTop: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: { color: C.muted, fontSize: 14, fontWeight: "700" },
  contact: { marginTop: 22 },
  secondary: { marginTop: 10 },
  success: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 20,
    backgroundColor: C.successSoft,
    padding: 16,
  },
  successText: { flex: 1, color: C.success, fontSize: 14, lineHeight: 20, fontWeight: "600" },
  error: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 20,
    backgroundColor: C.dangerSoft,
    padding: 16,
  },
  errorText: { flex: 1, color: C.danger, fontSize: 14, lineHeight: 20 },
}));
