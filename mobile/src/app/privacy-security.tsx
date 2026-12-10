import { stopBackgroundDriverTracking } from "@/lib/background-driver-location";
import { RetryButton } from "@/components/retry-button";
import { AppIcon, type AppIconName } from "@/components/app-icon";
import { Badge, ScreenHeader } from "@/components/ui/kit";
import { PressableScale, Skeleton, enter } from "@/components/ui/motion";
import { themedStyles, useColors, useDesign } from "@/hooks/use-design";
import { haptic } from "@/lib/haptics";
import { useState, useCallback } from "react";
import { useRouter, useFocusEffect } from "expo-router";
import { Platform, ScrollView, Switch, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  fetchMobilePrivacyPreferences,
  MobilePrivacyPreferences,
  updateMobilePrivacyPreferences,
} from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

/** Switch knob: white in both appearances, like the system switch. */
const KNOB = "#FFFFFF";
// React Native Web colours the "on" knob separately (teal by default).
const WEB_KNOB: object = Platform.OS === "web" ? { activeThumbColor: KNOB } : {};

export default function PrivacySecurityScreen() {
  const styles = useStyles();
  const C = useColors();
  const [retryVersion, setRetryVersion] = useState(0);
  const router = useRouter();
  const { session } = usePassengerAuth();
  const [prefs, setPrefs] = useState<MobilePrivacyPreferences | null>(null);
  const [loading, setLoading] = useState(Boolean(session));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(
      () => {
        if (!session) return;
        setLoading(true);
        setError(null);
        let active = true;
        fetchMobilePrivacyPreferences(session)
          .then((r) => {
            if (active) setPrefs(r.preferences);
          })
          .catch((reason: unknown) => {
            if (active)
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to load privacy settings",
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

  async function update(key: keyof MobilePrivacyPreferences, value: boolean) {
    if (!session || !prefs || saving) return;
    const previous = prefs;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    setSaving(true);
    setError(null);
    try {
      const response = await updateMobilePrivacyPreferences(session, {
        [key]: value,
      });
      setPrefs(response.preferences);
      if (key === "locationSharing" && !value) {
        await stopBackgroundDriverTracking().catch(() => {
          setError(
            "Location sharing is off. Restart the app if this device still shows the location indicator.",
          );
        });
      }
    } catch (reason) {
      setPrefs(previous);
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to save privacy settings",
      );
    } finally {
      setSaving(false);
    }
  }

  function toggle(key: keyof MobilePrivacyPreferences, value: boolean) {
    haptic.select();
    void update(key, value);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Privacy & Security" fallback="/settings" />
        {loading ? (
          <View style={[styles.group, styles.loading]} accessibilityLabel="Loading privacy settings">
            {[0, 1, 2].map((slot) => (
              <View key={slot}>
                <View style={styles.row}>
                  <Skeleton style={styles.skeletonTile} />
                  <View style={styles.flex}>
                    <Skeleton style={styles.skeletonTitle} />
                    <Skeleton style={styles.skeletonNote} />
                  </View>
                  <Skeleton style={styles.skeletonSwitch} />
                </View>
                {slot < 2 ? <View style={styles.divider} /> : null}
              </View>
            ))}
          </View>
        ) : prefs ? (
          <>
            <Animated.View entering={enter(0)}>
              <Text style={styles.section}>PRIVACY</Text>
              <View style={styles.group}>
                <ToggleRow
                  icon="eye"
                  title="Profile photo visibility"
                  note="Display your profile photo to other travellers"
                  disabled={saving}
                  value={prefs.profileVisible}
                  onValueChange={(v) => toggle("profileVisible", v)}
                />
                <ToggleRow
                  icon="phone"
                  disabled={saving}
                  title="Share driver phone number"
                  note="Let confirmed passengers call you about their trip"
                  value={prefs.sharePhone}
                  onValueChange={(v) => toggle("sharePhone", v)}
                />
                <ToggleRow
                  icon="locate"
                  disabled={saving}
                  title="Location Sharing"
                  note="Allow trip location sharing during active journeys"
                  value={prefs.locationSharing}
                  onValueChange={(v) => toggle("locationSharing", v)}
                  last
                />
              </View>
            </Animated.View>
            <Animated.View entering={enter(1)}>
              <Text style={styles.section}>SECURITY</Text>
              <View style={styles.group}>
                <View style={styles.row}>
                  <RowIcon icon="lock" />
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle}>Authentication</Text>
                    <Text style={styles.rowNote}>Secure Vaya session active on this device</Text>
                  </View>
                  <View>
                    <Badge label="Active" tone="success" />
                  </View>
                </View>
              </View>
            </Animated.View>
            <Animated.View entering={enter(2)} style={styles.notice}>
              <View style={styles.noticeHead}>
                <AppIcon name="shield" size={18} color={C.primary} />
                <Text style={styles.noticeTitle}>Security controls</Text>
              </View>
              <Text style={styles.noticeText}>
                Use Forgot password on the sign-in screen to receive a secure
                password reset link.
              </Text>
              <PressableScale
                scaleTo={0.97}
                accessibilityRole="button"
                onPress={() => router.push("/auth")}
                style={styles.noticeLink}
              >
                <Text style={styles.noticeLinkText}>Manage password</Text>
                <AppIcon name="arrow" size={15} color={C.primary} />
              </PressableScale>
            </Animated.View>
          </>
        ) : null}
        {saving ? <Text style={styles.saving}>Saving…</Text> : null}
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
      </ScrollView>
    </SafeAreaView>
  );
}

function RowIcon({ icon }: { icon: AppIconName }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={styles.tile}>
      <AppIcon name={icon} size={18} color={C.text} />
    </View>
  );
}

function ToggleRow({
  icon,
  title,
  note,
  value,
  onValueChange,
  last,
  disabled,
}: {
  icon: AppIconName;
  title: string;
  note: string;
  disabled?: boolean;
  value: boolean;
  onValueChange: (value: boolean) => void;
  last?: boolean;
}) {
  const styles = useStyles();
  const { dark, color: C } = useDesign();
  return (
    <>
      <View style={styles.row}>
        <RowIcon icon={icon} />
        <View style={styles.flex}>
          <Text style={styles.rowTitle}>{title}</Text>
          <Text style={styles.rowNote}>{note}</Text>
        </View>
        <Switch
          accessibilityLabel={title}
          disabled={disabled}
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: dark ? C.inkLine : C.border, true: C.lime }}
          ios_backgroundColor={dark ? C.inkLine : C.border}
          thumbColor={KNOB}
          {...WEB_KNOB}
        />
      </View>
      {last ? null : <View style={styles.divider} />}
    </>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  page: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 40,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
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
  group: {
    backgroundColor: C.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
    overflow: "hidden",
  },
  row: {
    minHeight: 68,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  loading: { marginTop: 47 },
  divider: { height: 1, marginLeft: 62, backgroundColor: C.divider },
  tile: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { color: C.text, fontSize: 15, fontWeight: "600" },
  rowNote: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },

  skeletonTile: { width: 36, height: 36, borderRadius: 12 },
  skeletonTitle: { width: "55%", height: 14, borderRadius: 7 },
  skeletonNote: { width: "85%", height: 10, borderRadius: 5, marginTop: 8 },
  skeletonSwitch: { width: 51, height: 31, borderRadius: 16 },

  notice: {
    marginTop: 20,
    borderRadius: 24,
    backgroundColor: C.limeSoft,
    padding: 18,
  },
  noticeHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  noticeTitle: { color: C.primaryDark, fontSize: 16, fontWeight: "800", letterSpacing: -0.2 },
  noticeText: { color: C.primaryDark, fontSize: 14, lineHeight: 21, marginTop: 6 },
  noticeLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    minHeight: 40,
    marginTop: 12,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: C.surface,
  },
  noticeLinkText: { color: C.primary, fontSize: 14, fontWeight: "700" },

  saving: {
    color: C.muted,
    fontSize: 13,
    textAlign: "center",
    marginTop: 14,
  },
  error: {
    marginTop: 16,
    borderRadius: 20,
    backgroundColor: C.dangerSoft,
    padding: 16,
  },
  errorHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  errorText: { flex: 1, color: C.danger, fontSize: 14, lineHeight: 20 },
}));
