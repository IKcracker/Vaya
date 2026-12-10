import { requestPasswordReset } from "@/lib/auth";
import { completeOnboarding } from "@/lib/onboarding-storage";
import { AppIcon } from "@/components/app-icon";
import { BrandMark } from "@/components/brand-mark";
import { JourneyHero } from "@/components/journey-hero";
import { Button, IconButton } from "@/components/ui/kit";
import { enter } from "@/components/ui/motion";
import { themedStyles, useColors } from "@/hooks/use-design";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { usePassengerAuth } from "@/providers/passenger-auth-provider";

type Field = "name" | "city" | "email" | "password" | "confirm";

export default function PassengerAuthScreen() {
  const router = useRouter();
  const styles = useStyles();
  const C = useColors();
  const params = useLocalSearchParams<{ next?: string }>();
  const { signIn, signUp } = usePassengerAuth();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [focused, setFocused] = useState<Field | null>(null);
  const next =
    typeof params.next === "string" &&
    params.next.startsWith("/") &&
    !params.next.startsWith("//") &&
    !/[\\\x00-\x1f]/.test(params.next) &&
    !params.next.startsWith("/auth")
      ? params.next
      : "/";
  const valid =
    /^\S+@\S+\.\S+$/.test(email.trim()) &&
    password.length >= 8 &&
    (mode === "sign-in" ||
      (name.trim().length >= 2 &&
        city.trim().length >= 2 &&
        password === confirmPassword));

  /** Focus tracking and the matching input style, so the active field gets the orange outline. */
  function field(key: Field) {
    return {
      onFocus: () => setFocused(key),
      onBlur: () => setFocused((current) => (current === key ? null : current)),
      placeholderTextColor: C.placeholder,
      selectionColor: C.primary,
      cursorColor: C.primary,
      style: [styles.input, focused === key && styles.inputFocused],
    };
  }

  async function submit() {
    if (!valid || submitting || resetting) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === "sign-in") {
        await signIn(email.trim(), password);
      } else {
        const message = await signUp({
          name: name.trim(),
          city: city.trim(),
          email: email.trim().toLowerCase(),
          password,
        });
        if (message) {
          setMode("sign-in");
          setPassword("");
          setConfirmPassword("");
          setNotice(message);
          return;
        }
      }
      await completeOnboarding();
      router.replace(
        (mode === "sign-up" && next === "/" ? "/choose-role" : next) as never,
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : mode === "sign-in"
            ? "Unable to sign in"
            : "Unable to create account",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function forgotPassword() {
    if (resetting || submitting) return;
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Enter your email address above first.");
      return;
    }
    setResetting(true);
    setError(null);
    setNotice(null);
    try {
      const response = await requestPasswordReset(email);
      setNotice(response.message);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to send reset email.",
      );
    } finally {
      setResetting(false);
    }
  }
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.authHeader}>
          <IconButton
            icon="back"
            accessibilityLabel="Go back"
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/")
            }
          />
          <BrandMark />
        </View>
        <Animated.View entering={enter(0)}>
          <JourneyHero compact title={"Your next ride\nstarts here."} eyebrow="GO TOGETHER" />
        </Animated.View>
        <Animated.View entering={enter(1)} style={styles.authPanel}>
          <Text style={styles.title} accessibilityRole="header">
            {mode === "sign-in" ? "Welcome back" : "Create your account"}
          </Text>
          <Text style={styles.subtitle}>
            {mode === "sign-in"
              ? "Sign in to continue to Vaya"
              : "Join Vaya and start sharing rides."}
          </Text>

          <View style={styles.form}>
            {mode === "sign-up" ? (
              <>
                <Text style={styles.label}>Full name</Text>
                <TextInput
                  accessibilityLabel="Full name"
                  editable={!submitting && !resetting}
                  maxLength={120}
                  autoComplete="name"
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                  placeholder="Full name"
                  {...field("name")}
                />
                <Text style={styles.label}>Home city</Text>
                <TextInput
                  accessibilityLabel="Home city"
                  editable={!submitting && !resetting}
                  maxLength={120}
                  value={city}
                  onChangeText={setCity}
                  autoCapitalize="words"
                  placeholder="Home city"
                  {...field("city")}
                />
              </>
            ) : null}
            <Text style={styles.label}>Email address</Text>
            <TextInput
              accessibilityLabel="Email address"
              editable={!submitting && !resetting}
              maxLength={254}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              placeholder="Email address"
              {...field("email")}
            />
            <Text style={styles.label}>Password</Text>
            <TextInput
              accessibilityLabel="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              editable={!submitting && !resetting}
              autoComplete={
                mode === "sign-in" ? "current-password" : "new-password"
              }
              placeholder="Password"
              {...field("password")}
            />
            {mode === "sign-up" ? (
              <>
                <Text style={styles.label}>Confirm password</Text>
                <TextInput
                  accessibilityLabel="Confirm password"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  editable={!submitting}
                  secureTextEntry={!showPassword}
                  autoComplete="new-password"
                  {...field("confirm")}
                />
                <Text style={styles.hint}>Use at least 8 characters.</Text>
              </>
            ) : null}
            <View style={styles.linkRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  showPassword ? "Hide password" : "Show password"
                }
                onPress={() => setShowPassword((v) => !v)}
                style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}
              >
                <AppIcon name="eye" size={16} color={C.primary} />
                <Text style={styles.footerLink}>
                  {showPassword ? "Hide password" : "Show password"}
                </Text>
              </Pressable>
              {mode === "sign-in" ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={resetting || submitting}
                  onPress={() => void forgotPassword()}
                  style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}
                >
                  <Text style={styles.footerLink}>
                    {resetting ? "Sending…" : "Forgot password?"}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            {notice ? (
              <View style={[styles.message, styles.notice]}>
                <AppIcon name="check" size={18} color={C.success} />
                <Text accessibilityLiveRegion="polite" style={[styles.messageText, styles.noticeText]}>
                  {notice}
                </Text>
              </View>
            ) : null}
            {error ? (
              <View style={[styles.message, styles.error]}>
                <AppIcon name="alert" size={18} color={C.danger} />
                <Text accessibilityLiveRegion="polite" style={[styles.messageText, styles.errorText]}>
                  {error}
                </Text>
              </View>
            ) : null}

            <Button
              label={mode === "sign-in" ? "Sign In" : "Create Account"}
              arrow
              loading={submitting}
              disabled={!valid || resetting}
              onPress={() => void submit()}
              style={styles.primary}
            />
          </View>
          <View style={styles.footerRow}>
            <Text style={styles.footerText}>
              {mode === "sign-in"
                ? "Don't have an account? "
                : "Already have an account? "}
            </Text>
            <Pressable
              disabled={submitting || resetting}
              accessibilityRole="button"
              onPress={() => {
                setMode(mode === "sign-in" ? "sign-up" : "sign-in");
                setError(null);
                setNotice(null);
                setPassword("");
                setConfirmPassword("");
              }}
            >
              <Text style={styles.footerLink}>
                {mode === "sign-in" ? "Sign up" : "Sign in"}
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  page: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  authHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  authPanel: {
    marginTop: 16,
    padding: 22,
    borderRadius: 24,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  title: {
    color: C.text,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "800",
    letterSpacing: -0.7,
    flexShrink: 1,
  },
  subtitle: {
    color: C.muted,
    fontSize: 14,
    marginTop: 6,
    flexShrink: 1,
    lineHeight: 21,
  },
  form: { marginTop: 22, gap: 8 },
  label: { color: C.muted, fontSize: 13, fontWeight: "600", marginTop: 8, marginLeft: 2 },
  input: {
    minHeight: 54,
    borderWidth: 1.5,
    borderColor: "transparent",
    borderRadius: 16,
    backgroundColor: C.field,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: C.text,
    fontSize: 16,
    flexShrink: 1,
    ...Platform.select({ web: { outlineStyle: "none" } as object }),
  },
  inputFocused: { borderColor: C.lime, backgroundColor: C.surface },
  hint: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 2, marginLeft: 2 },
  linkRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
  },
  linkButton: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 },
  pressed: { opacity: 0.7 },
  primary: { marginTop: 12 },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 20,
    flexWrap: "wrap",
    alignItems: "center",
  },
  footerText: { color: C.muted, fontSize: 14, flexShrink: 1 },
  footerLink: {
    color: C.primary,
    fontSize: 14,
    fontWeight: "700",
    flexShrink: 1,
    paddingVertical: 12,
  },
  message: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 4,
  },
  messageText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "600" },
  error: { backgroundColor: C.dangerSoft },
  errorText: { color: C.danger },
  notice: { backgroundColor: C.successSoft },
  noticeText: { color: C.success },
}));
