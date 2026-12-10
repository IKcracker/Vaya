import { RetryButton } from "@/components/retry-button";
import { ScreenState } from "@/components/screen-state";
import { AppIcon } from "@/components/app-icon";
import { IconButton } from "@/components/ui/kit";
import { Skeleton, enter } from "@/components/ui/motion";
import { themedStyles, useColors } from "@/hooks/use-design";
import { useState, useCallback } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  View,
  ActivityIndicator,
} from "react-native";
import Animated from "react-native-reanimated";
import { useRouter, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { fetchMobileMessageThreads, MobileMessageThread } from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function relativeTime(value: string) {
  if (!value) return "";
  const diff = Math.max(0, Date.now() - new Date(value).getTime());
  const minutes = Math.floor(diff / 60000);
  if (minutes < 60) return minutes <= 1 ? "now" : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export default function MessagesScreen() {
  const styles = useStyles();
  const C = useColors();
  const [retryVersion, setRetryVersion] = useState(0);
  const router = useRouter();
  const { session, loading: authLoading } = usePassengerAuth();
  const [threads, setThreads] = useState<MobileMessageThread[]>([]);
  const [loading, setLoading] = useState(Boolean(session));
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(
      () => {
        if (!session) return;
        setLoading(true);
        setError(null);
        let active = true;
        fetchMobileMessageThreads(session)
          .then((response) => {
            if (active) setThreads(response.threads);
          })
          .catch((reason: unknown) => {
            if (active)
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to load messages",
              );
          })
          .finally(() => {
            if (active) setLoading(false);
          });
        return () => {
          active = false;
        };
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps -- Retry and refresh counters intentionally reload this request.
      [session, retryVersion],
    ),
  );

  const openHelp = () => router.push("/help-support");

  if (authLoading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.page}>
          <Header onHelp={openHelp} />
          <View style={styles.list} accessibilityLabel="Loading messages">
            {[0, 1, 2, 3].map((slot) => (
              <View key={slot}>
                <View style={styles.row}>
                  <Skeleton style={styles.skeletonAvatar} />
                  <View style={styles.flex}>
                    <Skeleton style={styles.skeletonName} />
                    <Skeleton style={styles.skeletonRoute} />
                    <Skeleton style={styles.skeletonPreview} />
                  </View>
                </View>
                {slot < 3 ? <View style={styles.divider} /> : null}
              </View>
            ))}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (!session) return (
    <SafeAreaView style={styles.safe}>
      <ScreenState icon="messages" eyebrow="GOOD COMPANY" title={"Good journeys\nstart with hello."} description={"Coordinate your pickup and stay in touch with your driver, right here in Vaya."} action="Sign in" onPress={() => router.push({ pathname: "/auth", params: { next: "/messages" } })} />
    </SafeAreaView>
  );

  const unread = threads.filter((thread) => thread.unread).length;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
      >
        <Header unread={unread} onHelp={openHelp} />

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

        {threads.length ? (
          <Animated.View entering={enter(0)} style={styles.list}>
            {threads.map((thread, index) => (
              <View key={thread.id}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({
                      pathname: "/conversation/[email]",
                      params: { email: thread.participant.email },
                    })
                  }
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                >
                  <View style={[styles.avatar, thread.unread && styles.avatarUnread]}>
                    <Text style={[styles.avatarText, thread.unread && styles.avatarTextUnread]}>
                      {initials(thread.participant.name)}
                    </Text>
                  </View>
                  <View style={styles.flex}>
                    <View style={styles.nameRow}>
                      <Text style={styles.name} numberOfLines={1}>
                        {thread.participant.name}
                      </Text>
                      <Text style={[styles.time, thread.unread && styles.timeUnread]}>
                        {relativeTime(thread.lastAt)}
                      </Text>
                    </View>
                    {thread.route ? (
                      <View style={styles.routeRow}>
                        <AppIcon name="road" size={12} color={C.primary} />
                        <Text style={styles.route} numberOfLines={1}>
                          {thread.route}
                        </Text>
                      </View>
                    ) : null}
                    <View style={styles.previewRow}>
                      <Text
                        style={[
                          styles.preview,
                          thread.unread && styles.previewUnread,
                        ]}
                        numberOfLines={1}
                      >
                        {thread.lastMessage}
                      </Text>
                      {thread.unread ? <View style={styles.unreadDot} /> : null}
                    </View>
                  </View>
                </Pressable>
                {index < threads.length - 1 ? <View style={styles.divider} /> : null}
              </View>
            ))}
          </Animated.View>
        ) : (
          <Animated.View entering={enter(0)} style={styles.empty}>
            <View style={styles.emptyIcon}>
              <AppIcon name="chat" size={28} color={C.primary} />
            </View>
            <Text style={styles.emptyTitle}>No conversations yet</Text>
            <Text style={styles.emptyText}>
              After you book or drive a trip, the people connected to that trip
              will appear here.
            </Text>
          </Animated.View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Header({ unread = 0, onHelp }: { unread?: number; onHelp: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.header}>
      <View style={styles.flex}>
        <Text style={styles.title} accessibilityRole="header">
          Messages
        </Text>
        <Text style={styles.subtitle}>
          {unread ? `${unread} unread ${unread === 1 ? "conversation" : "conversations"}` : "Chats from your trips"}
        </Text>
      </View>
      <IconButton icon="help" accessibilityLabel="Help & Support" onPress={onHelp} />
    </View>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  page: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 120,
    minHeight: "100%",
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 20,
    minHeight: 52,
  },
  title: {
    color: C.text,
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -0.9,
  },
  subtitle: { color: C.muted, fontSize: 13.5, marginTop: 2 },
  list: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 24,
    overflow: "hidden",
    boxShadow: t.shadow.card,
  },
  row: {
    minHeight: 88,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  rowPressed: { backgroundColor: C.field },
  divider: { height: 1, marginLeft: 82, backgroundColor: C.divider },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarUnread: { backgroundColor: C.lime, boxShadow: t.shadow.button },
  avatarText: {
    color: C.primaryDark,
    fontSize: 16,
    fontWeight: "800",
  },
  avatarTextUnread: { color: C.onLime },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  name: { flex: 1, color: C.text, fontSize: 16, fontWeight: "700", letterSpacing: -0.2 },
  time: { color: C.placeholder, fontSize: 12, fontWeight: "600" },
  timeUnread: { color: C.primary, fontWeight: "800" },
  routeRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 3 },
  route: {
    flexShrink: 1,
    color: C.primary,
    fontSize: 12.5,
    fontWeight: "600",
  },
  previewRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 5 },
  preview: { flex: 1, color: C.muted, fontSize: 14 },
  previewUnread: { color: C.text, fontWeight: "600" },
  unreadDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.mark },
  skeletonAvatar: { width: 52, height: 52, borderRadius: 26 },
  skeletonName: { width: "45%", height: 14, borderRadius: 7 },
  skeletonRoute: { width: "30%", height: 10, borderRadius: 5, marginTop: 8 },
  skeletonPreview: { width: "75%", height: 12, borderRadius: 6, marginTop: 8 },
  empty: {
    minHeight: 240,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 24,
    backgroundColor: C.surface,
    boxShadow: t.shadow.card,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    marginTop: 8,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: { color: C.text, fontSize: 19, fontWeight: "800", letterSpacing: -0.4 },
  emptyText: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 22,
    textAlign: "center",
    marginTop: 8,
    maxWidth: 320,
  },
  error: {
    marginBottom: 12,
    borderRadius: 20,
    backgroundColor: C.dangerSoft,
    padding: 16,
  },
  errorHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  errorText: { flex: 1, color: C.danger, fontSize: 14, lineHeight: 20 },
}));
