import { RetryButton } from "@/components/retry-button";
import { AppIcon } from "@/components/app-icon";
import { IconButton } from "@/components/ui/kit";
import { PressableScale, Skeleton } from "@/components/ui/motion";
import { themedStyles, useColors } from "@/hooks/use-design";
import { haptic } from "@/lib/haptics";
import { useState, useCallback, useRef, type ComponentRef } from "react";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, { Easing, FadeInDown, ReduceMotion } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  fetchMobileConversation,
  MobileMessage,
  sendMobileMessage,
} from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

const BUBBLE_IN = FadeInDown.duration(280).easing(Easing.out(Easing.quad)).reduceMotion(ReduceMotion.System);
const SKELETON_BUBBLES = [
  { mine: false, width: "62%" },
  { mine: true, width: "48%" },
  { mine: false, width: "40%" },
  { mine: true, width: "70%" },
] as const;

function timeLabel(value: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function ConversationScreen() {
  const styles = useStyles();
  const C = useColors();
  const [retryVersion, setRetryVersion] = useState(0);
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { session, user } = usePassengerAuth();
  const recipientEmail = typeof params.email === "string" ? params.email : "";
  const [name, setName] = useState(recipientEmail);
  const [route, setRoute] = useState("");
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const nearBottom = useRef(true);
  const [messages, setMessages] = useState<MobileMessage[]>([]);
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(Boolean(session && recipientEmail));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const myEmail = (user?.email ?? "").toLowerCase();
  const canSend =
    Boolean(session && recipientEmail) &&
    body.trim().length > 0 &&
    body.trim().length <= 2000 &&
    !sending &&
    !loading;

  useFocusEffect(
    useCallback(
      () => {
        if (!session || !recipientEmail) return;
        setLoading(true);
        setError(null);
        let active = true;
        let inFlight = false;
        const load = () => {
          if (inFlight) return;
          inFlight = true;
          fetchMobileConversation(session, recipientEmail)
            .then((response) => {
              if (!active) return;
              setName(response.conversation.participant.name);
              setRoute(response.conversation.participant.route);
              setError(null);
              setMessages((current) =>
                Array.from(
                  new Map(
                    [...current, ...response.conversation.messages].map(
                      (message) => [message.id, message],
                    ),
                  ).values(),
                ).sort(
                  (a, b) =>
                    new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime(),
                ),
              );
            })
            .catch((reason: unknown) => {
              if (active)
                setError(
                  reason instanceof Error
                    ? reason.message
                    : "Unable to load conversation",
                );
            })
            .finally(() => {
              inFlight = false;
              if (active) setLoading(false);
            });
        };
        load();
        const timer = setInterval(load, 8000);
        return () => {
          clearInterval(timer);
          active = false;
        };
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps -- Retry and refresh counters intentionally reload this request.
      [recipientEmail, session, retryVersion],
    ),
  );

  const ordered = messages;

  async function submit() {
    if (!session || !canSend) return;
    setSending(true);
    setError(null);
    try {
      const response = await sendMobileMessage(session, {
        recipientEmail,
        body: body.trim(),
      });
      setMessages((current) =>
        current.some((message) => message.id === response.message.id)
          ? current
          : [...current, response.message],
      );
      nearBottom.current = true;
      setBody("");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to send message",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.page}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.header}>
          <IconButton icon="back" accessibilityLabel="Go back" onPress={() => router.back()} />
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(name)}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.title} numberOfLines={1}>
              {name}
            </Text>
            {route ? (
              <Text style={styles.route} numberOfLines={1}>
                {route}
              </Text>
            ) : null}
          </View>
        </View>

        {loading ? (
          <View style={styles.loading} accessibilityLabel="Loading conversation">
            {SKELETON_BUBBLES.map((bubble, slot) => (
              <View key={slot} style={[styles.bubbleRow, bubble.mine && styles.bubbleRowMine]}>
                <Skeleton
                  style={[
                    styles.skeletonBubble,
                    { width: bubble.width },
                    bubble.mine ? styles.skeletonMine : styles.skeletonOther,
                  ]}
                />
              </View>
            ))}
          </View>
        ) : (
          <ScrollView
            ref={list}
            keyboardShouldPersistTaps="handled"
            onScroll={({ nativeEvent }) => {
              nearBottom.current =
                nativeEvent.contentSize.height -
                  nativeEvent.layoutMeasurement.height -
                  nativeEvent.contentOffset.y <
                100;
            }}
            scrollEventThrottle={100}
            onContentSizeChange={() => {
              if (nearBottom.current)
                list.current?.scrollToEnd({ animated: true });
            }}
            style={styles.flex}
            contentContainerStyle={styles.messages}
            showsVerticalScrollIndicator={false}
          >
            {ordered.length ? (
              ordered.map((message) => {
                const mine = message.senderEmail.toLowerCase() === myEmail;
                return (
                  <Animated.View
                    key={message.id}
                    entering={BUBBLE_IN}
                    style={[styles.bubbleRow, mine && styles.bubbleRowMine]}
                  >
                    <View
                      style={[
                        styles.bubble,
                        mine ? styles.bubbleMine : styles.bubbleOther,
                      ]}
                    >
                      <Text style={[styles.body, mine && styles.bodyMine]}>
                        {message.body}
                      </Text>
                      <Text style={[styles.time, mine && styles.timeMine]}>
                        {timeLabel(message.sentAt)}
                      </Text>
                    </View>
                  </Animated.View>
                );
              })
            ) : (
              <View style={styles.empty}>
                <View style={styles.emptyIcon}>
                  <AppIcon name="chat" size={26} color={C.primary} />
                </View>
                <Text style={styles.emptyTitle}>Start the conversation</Text>
                <Text style={styles.emptyText}>
                  You are connected because of a shared Vaya trip.
                </Text>
              </View>
            )}
          </ScrollView>
        )}

        {error ? (
          <View style={styles.error}>
            <>
              <View style={styles.errorHead}>
                <AppIcon name="alert" size={18} color={C.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
              <RetryButton onPress={() => setRetryVersion((v) => v + 1)} />
            </>
          </View>
        ) : null}

        <View style={styles.composer}>
          <TextInput
            accessibilityLabel="Write a message..."
            value={body}
            onChangeText={setBody}
            placeholder="Write a message..."
            placeholderTextColor={C.placeholder}
            selectionColor={C.primary}
            style={styles.input}
            multiline
            maxLength={2000}
            editable={!sending}
          />
          <PressableScale
            scaleTo={0.9}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            accessibilityState={{ disabled: !canSend, busy: sending }}
            disabled={!canSend}
            onPress={() => {
              haptic.tap();
              void submit();
            }}
            style={[styles.send, !canSend && styles.disabled]}
          >
            {sending ? (
              <ActivityIndicator color={C.onLime} />
            ) : (
              <AppIcon name="send" size={18} color={C.onLime} />
            )}
          </PressableScale>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  page: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.divider,
    minHeight: 56,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: C.primaryDark, fontSize: 15, fontWeight: "800" },
  title: { color: C.text, fontSize: 17, fontWeight: "800", letterSpacing: -0.3 },
  route: {
    color: C.primary,
    fontSize: 13,
    marginTop: 2,
    fontWeight: "600",
  },
  loading: { flex: 1, paddingVertical: 16, gap: 10 },
  skeletonBubble: { height: 46, borderRadius: 20 },
  skeletonMine: { borderBottomRightRadius: 6 },
  skeletonOther: { borderBottomLeftRadius: 6 },
  messages: { paddingVertical: 16, gap: 8 },
  bubbleRow: { alignItems: "flex-start" },
  bubbleRowMine: { alignItems: "flex-end" },
  bubble: {
    maxWidth: "80%",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleMine: { backgroundColor: C.lime, borderBottomRightRadius: 6 },
  bubbleOther: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderBottomLeftRadius: 6,
  },
  body: { color: C.text, fontSize: 15, lineHeight: 21 },
  bodyMine: { color: C.onLime },
  time: {
    color: C.muted,
    fontSize: 11,
    fontWeight: "600",
    marginTop: 4,
    alignSelf: "flex-end",
  },
  timeMine: { color: C.onLime, opacity: 0.7 },
  empty: {
    minHeight: 220,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: { color: C.text, fontSize: 18, fontWeight: "800", letterSpacing: -0.4 },
  emptyText: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 6,
    textAlign: "center",
  },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: C.divider,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: C.field,
    paddingHorizontal: 18,
    paddingTop: 13,
    paddingBottom: 13,
    color: C.text,
    fontSize: 15,
  },
  send: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: C.lime,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: t.shadow.button,
  },
  disabled: { opacity: 0.45, boxShadow: [] },
  error: {
    marginBottom: 10,
    borderRadius: 20,
    backgroundColor: C.dangerSoft,
    padding: 16,
  },
  errorHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  errorText: { flex: 1, color: C.danger, fontSize: 14, lineHeight: 20 },
}));
