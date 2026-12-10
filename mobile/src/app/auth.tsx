import { requestPasswordReset } from "@/lib/auth";
import { completeOnboarding } from "@/lib/onboarding-storage";
import { AppIcon, type AppIconName } from "@/components/app-icon";
import { BrandMark } from "@/components/brand-mark";
import { Button, ScreenHeader } from "@/components/ui/kit";
import { RouteRibbon, enter } from "@/components/ui/motion";
import { VOLT } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { useDisplayFont } from "@/hooks/use-display-font";
import { haptic } from "@/lib/haptics";
import { locateCity, useCurrentCity } from "@/lib/location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { usePassengerAuth } from "@/providers/passenger-auth-provider";

type Mode = "sign-in" | "sign-up";
type Field = "name" | "city" | "email" | "password" | "confirm";
type Input = ComponentRef<typeof TextInput>;

const EMAIL = /^\S+@\S+\.\S+$/;
const MIN_PASSWORD = 8;
const SNAP = { damping: 22, stiffness: 260, mass: 0.9, reduceMotion: ReduceMotion.System };
const SEGMENT_PAD = 4;
// Fields grow in and slide the rest of the form down when switching modes.
const SLIDE = LinearTransition.duration(260).reduceMotion(ReduceMotion.System);
const APPEAR = FadeInDown.duration(280).reduceMotion(ReduceMotion.System);
const LEAVE = FadeOut.duration(140).reduceMotion(ReduceMotion.System);

const MODES: { value: Mode; label: string }[] = [
  { value: "sign-in", label: "Sign in" },
  { value: "sign-up", label: "Create account" },
];

const COPY: Record<Mode, { eyebrow: string; title: string; text: string; action: string }> = {
  "sign-in": {
    eyebrow: "GOOD TO SEE YOU",
    title: "WELCOME\nBACK",
    text: "Sign in to book seats, follow your trips and message drivers.",
    action: "Sign in",
  },
  "sign-up": {
    eyebrow: "JOIN VAYA",
    title: "YOUR NEXT RIDE\nSTARTS HERE",
    text: "Create your account in under a minute.",
    action: "Create account",
  },
};

const PERKS: { icon: AppIconName; label: string }[] = [
  { icon: "verified", label: "Verified drivers" },
  { icon: "lock", label: "Secure payments" },
  { icon: "shield", label: "Trip safety tools" },
];

export default function PassengerAuthScreen() {
  const router = useRouter();
  const styles = useStyles();
  const C = useColors();
  const display = useDisplayFont();
  const params = useLocalSearchParams<{ next?: string }>();
  const { signIn, signUp } = usePassengerAuth();
  const location = useCurrentCity();
  const [mode, setMode] = useState<Mode>("sign-in");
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
  const [cityNote, setCityNote] = useState<string | null>(null);
  const [focused, setFocused] = useState<Field | null>(null);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [tried, setTried] = useState(false);
  const nameRef = useRef<Input>(null);
  const cityRef = useRef<Input>(null);
  const emailRef = useRef<Input>(null);
  const passwordRef = useRef<Input>(null);
  const confirmRef = useRef<Input>(null);

  const busy = submitting || resetting;
  const signingUp = mode === "sign-up";
  const copy = COPY[mode];
  const next =
    typeof params.next === "string" &&
    params.next.startsWith("/") &&
    !params.next.startsWith("//") &&
    !/[\\\x00-\x1f]/.test(params.next) &&
    !params.next.startsWith("/auth")
      ? params.next
      : "/";

  // What still needs fixing, in the order the fields appear.
  const problems: Partial<Record<Field, string>> = {};
  if (signingUp && name.trim().length < 2) problems.name = "Enter your full name.";
  if (signingUp && city.trim().length < 2) problems.city = "Enter the town you usually travel from.";
  if (!EMAIL.test(email.trim()))
    problems.email = email.trim() ? "Check your email, for example name@example.com." : "Enter your email address.";
  if (password.length < MIN_PASSWORD)
    problems.password = !signingUp && !password ? "Enter your password." : `Passwords have at least ${MIN_PASSWORD} characters.`;
  if (signingUp && password !== confirmPassword) problems.confirm = "Passwords don't match.";
  const order: Field[] = signingUp ? ["name", "city", "email", "password", "confirm"] : ["email", "password"];
  const firstProblem = order.find((key) => problems[key]);
  const longEnough = password.length >= MIN_PASSWORD;
  const matches = confirmPassword.length > 0 && password === confirmPassword;

  /** A field's message, once the person has left it or tried to continue. */
  function problem(key: Field) {
    return tried || touched[key] ? problems[key] : undefined;
  }

  /** Focus tracking and shared input props, so the active field gets the lime outline. */
  function field(key: Field) {
    return {
      editable: !busy,
      onFocus: () => setFocused(key),
      onBlur: () => {
        setFocused((current) => (current === key ? null : current));
        setTouched((current) => (current[key] ? current : { ...current, [key]: true }));
      },
      placeholderTextColor: C.placeholder,
      selectionColor: C.primary,
      cursorColor: C.primary,
      style: styles.input,
    };
  }

  function focusField(key: Field) {
    const input = { name: nameRef, city: cityRef, email: emailRef, password: passwordRef, confirm: confirmRef }[key];
    input.current?.focus();
  }

  function switchMode(value: Mode) {
    if (value === mode || busy) return;
    haptic.select();
    setMode(value);
    setError(null);
    setNotice(null);
    setPassword("");
    setConfirmPassword("");
    setTouched({});
    setTried(false);
  }

  async function fillFromLocation() {
    if (busy || location.status === "locating") return;
    haptic.tap();
    setCityNote(null);
    const found = location.city ? location : await locateCity({ ask: true });
    if (found.city) {
      setCity(found.city);
      setTouched((current) => ({ ...current, city: true }));
    } else {
      setCityNote(
        found.status === "denied"
          ? "Location is off for Vaya. Type your town instead."
          : "We couldn't find your town. Type it instead.",
      );
    }
  }

  async function submit() {
    if (busy) return;
    if (firstProblem) {
      // Show every message at once and take the person to the first one.
      setTried(true);
      haptic.threshold();
      focusField(firstProblem);
      return;
    }
    haptic.commit();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      if (!signingUp) {
        await signIn(email.trim(), password);
      } else {
        const message = await signUp({
          name: name.trim(),
          city: city.trim(),
          email: email.trim().toLowerCase(),
          password,
        });
        if (message) {
          // The account needs confirming by email first: come back here to sign in.
          setMode("sign-in");
          setPassword("");
          setConfirmPassword("");
          setTouched({});
          setTried(false);
          setNotice(message);
          return;
        }
      }
      await completeOnboarding();
      router.replace((signingUp && next === "/" ? "/choose-role" : next) as never);
    } catch (reason) {
      haptic.threshold();
      setError(
        reason instanceof Error
          ? reason.message
          : signingUp
            ? "Unable to create your account."
            : "Unable to sign in.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function forgotPassword() {
    if (busy) return;
    setNotice(null);
    if (!EMAIL.test(email.trim())) {
      haptic.threshold();
      setTouched((current) => ({ ...current, email: true }));
      setError("Enter your email address first, then tap “Forgot password?” again.");
      focusField("email");
      return;
    }
    haptic.tap();
    setResetting(true);
    setError(null);
    try {
      const response = await requestPasswordReset(email);
      setNotice(response.message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to send the reset email.");
    } finally {
      setResetting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView
          contentContainerStyle={styles.page}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <ScreenHeader right={<BrandMark compact />} />

          <Animated.View entering={enter(0)} style={styles.hero}>
            <View style={styles.eyebrow}>
              <View style={styles.eyebrowDot} />
              <Text style={styles.eyebrowText}>{copy.eyebrow}</Text>
            </View>
            <Animated.Text key={mode} entering={FadeIn.duration(260)} style={[styles.heroTitle, display]} accessibilityRole="header">
              {copy.title}
            </Animated.Text>
            <Text style={styles.heroText}>{copy.text}</Text>
            <RouteRibbon onAccent style={styles.heroRoute} />
          </Animated.View>

          <Animated.View entering={enter(1)} layout={SLIDE} style={styles.card}>
            <ModeSwitch mode={mode} disabled={busy} onChange={switchMode} />

            {signingUp ? (
              <Animated.View key="details" entering={APPEAR} exiting={LEAVE} layout={SLIDE} style={styles.fields}>
                <FormField label="Full name" icon="profile" focused={focused === "name"} error={problem("name")}>
                  <TextInput
                    accessibilityLabel="Full name"
                    value={name}
                    onChangeText={setName}
                    maxLength={120}
                    autoCapitalize="words"
                    autoComplete="name"
                    textContentType="name"
                    placeholder="e.g. Lerato Dlamini"
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => focusField("city")}
                    ref={nameRef}
                    {...field("name")}
                  />
                </FormField>
                <FormField
                  label="Home town"
                  icon="pin"
                  focused={focused === "city"}
                  error={problem("city")}
                  hint={cityNote}
                  trailing={
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={location.city ? `Use ${location.city}` : "Use my location"}
                      disabled={busy}
                      hitSlop={6}
                      onPress={() => void fillFromLocation()}
                      style={({ pressed }) => [styles.locate, pressed && styles.pressed]}
                    >
                      {location.status === "locating" ? (
                        <ActivityIndicator size="small" color={C.primary} />
                      ) : (
                        <AppIcon name="locate" size={16} color={C.primary} />
                      )}
                    </Pressable>
                  }
                >
                  <TextInput
                    accessibilityLabel="Home town"
                    value={city}
                    onChangeText={(value) => {
                      setCity(value);
                      setCityNote(null);
                    }}
                    maxLength={120}
                    autoCapitalize="words"
                    autoComplete="postal-address-locality"
                    textContentType="addressCity"
                    placeholder={location.city ? `e.g. ${location.city}` : "e.g. Johannesburg"}
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => focusField("email")}
                    ref={cityRef}
                    {...field("city")}
                  />
                </FormField>
              </Animated.View>
            ) : null}

            <Animated.View layout={SLIDE} style={styles.fields}>
              <FormField label="Email address" icon="mail" focused={focused === "email"} error={problem("email")}>
                <TextInput
                  accessibilityLabel="Email address"
                  value={email}
                  onChangeText={setEmail}
                  maxLength={254}
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  keyboardType="email-address"
                  autoComplete="email"
                  textContentType="emailAddress"
                  placeholder="name@example.com"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => focusField("password")}
                  ref={emailRef}
                  {...field("email")}
                />
              </FormField>
              <FormField
                label="Password"
                icon="lock"
                focused={focused === "password"}
                error={signingUp ? undefined : problem("password")}
                accessory={
                  signingUp ? null : (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      hitSlop={10}
                      onPress={() => void forgotPassword()}
                      style={({ pressed }) => pressed && styles.pressed}
                    >
                      <Text style={styles.link}>{resetting ? "Sending…" : "Forgot password?"}</Text>
                    </Pressable>
                  )
                }
                trailing={
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                    hitSlop={8}
                    onPress={() => {
                      haptic.tap();
                      setShowPassword((value) => !value);
                    }}
                    style={({ pressed }) => [styles.reveal, pressed && styles.pressed]}
                  >
                    <Text style={styles.revealText}>{showPassword ? "Hide" : "Show"}</Text>
                  </Pressable>
                }
              >
                <TextInput
                  accessibilityLabel="Password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  autoComplete={signingUp ? "new-password" : "current-password"}
                  textContentType={signingUp ? "newPassword" : "password"}
                  passwordRules={signingUp ? `minlength: ${MIN_PASSWORD};` : undefined}
                  placeholder={signingUp ? `At least ${MIN_PASSWORD} characters` : "Your password"}
                  returnKeyType={signingUp ? "next" : "go"}
                  submitBehavior={signingUp ? "submit" : "blurAndSubmit"}
                  onSubmitEditing={() => (signingUp ? focusField("confirm") : void submit())}
                  ref={passwordRef}
                  {...field("password")}
                />
              </FormField>
              {signingUp ? (
                <Animated.View key="confirm" entering={APPEAR} exiting={LEAVE} style={styles.fields}>
                  <FormField label="Confirm password" icon="lock" focused={focused === "confirm"}>
                    <TextInput
                      accessibilityLabel="Confirm password"
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      spellCheck={false}
                      autoComplete="new-password"
                      textContentType="newPassword"
                      placeholder="Type it again"
                      returnKeyType="go"
                      onSubmitEditing={() => void submit()}
                      ref={confirmRef}
                      {...field("confirm")}
                    />
                  </FormField>
                  <View style={styles.rules} accessibilityLiveRegion="polite">
                    <Rule met={longEnough} failed={(tried || !!touched.password) && !longEnough} label={`At least ${MIN_PASSWORD} characters`} />
                    <Rule met={matches} failed={(tried || !!touched.confirm) && !matches} label="Passwords match" />
                  </View>
                </Animated.View>
              ) : null}
            </Animated.View>

            {notice ? (
              <Animated.View entering={APPEAR} layout={SLIDE} style={[styles.message, styles.notice]}>
                <AppIcon name="check" size={18} color={C.success} />
                <Text accessibilityLiveRegion="polite" style={[styles.messageText, styles.noticeText]}>
                  {notice}
                </Text>
              </Animated.View>
            ) : null}
            {error ? (
              <Animated.View entering={APPEAR} layout={SLIDE} style={[styles.message, styles.error]}>
                <AppIcon name="alert" size={18} color={C.danger} />
                <Text accessibilityLiveRegion="polite" style={[styles.messageText, styles.errorText]}>
                  {error}
                </Text>
              </Animated.View>
            ) : null}

            <Animated.View layout={SLIDE}>
              <Button
                label={copy.action}
                arrow
                loading={submitting}
                disabled={resetting}
                onPress={() => void submit()}
              />
            </Animated.View>
          </Animated.View>

          <Animated.View entering={enter(2)} layout={SLIDE} style={styles.perks}>
            {PERKS.map((perk) => (
              <View key={perk.label} style={styles.perk}>
                <View style={styles.perkIcon}>
                  <AppIcon name={perk.icon} size={17} color={C.primary} />
                </View>
                <Text style={styles.perkText}>{perk.label}</Text>
              </View>
            ))}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Sign in / Create account, with an indicator that springs to the chosen side (as in Settings). */
function ModeSwitch({ mode, disabled, onChange }: { mode: Mode; disabled: boolean; onChange: (mode: Mode) => void }) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const placedFor = useRef(0);
  const index = MODES.findIndex((option) => option.value === mode);
  const segment = width > 0 ? (width - SEGMENT_PAD * 2) / MODES.length : 0;

  useEffect(() => {
    if (!segment) return;
    const target = index * segment;
    // Jump into place on first layout (or a resize); spring when the choice changes.
    if (placedFor.current !== segment) {
      placedFor.current = segment;
      x.set(target);
    } else {
      x.set(withSpring(target, SNAP));
    }
  }, [index, segment, x]);

  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View
      accessibilityRole="tablist"
      style={styles.segments}
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width;
        if (Math.abs(next - width) > 0.5) setWidth(next);
      }}
    >
      {segment ? (
        <Animated.View pointerEvents="none" style={[styles.segmentIndicator, { width: segment }, indicator]} />
      ) : null}
      {MODES.map((option) => {
        const selected = option.value === mode;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={styles.segment}
          >
            <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Label, icon-led input and its message, in the style of Edit profile. */
function FormField({
  label,
  icon,
  focused,
  error,
  hint,
  accessory,
  trailing,
  children,
}: {
  label: string;
  icon: AppIconName;
  focused: boolean;
  error?: string;
  hint?: string | null;
  accessory?: ReactNode;
  trailing?: ReactNode;
  children: ReactNode;
}) {
  const styles = useStyles();
  const C = useColors();
  const flagged = !!error && !focused;
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {accessory}
      </View>
      <View style={[styles.inputWrap, focused && styles.inputWrapFocused, flagged && styles.inputWrapError]}>
        <AppIcon name={icon} size={17} color={flagged ? C.danger : focused ? C.primary : C.muted} />
        {children}
        {trailing}
      </View>
      {error ? (
        <Text style={styles.fieldError} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={styles.fieldHint}>{hint}</Text>
      ) : null}
    </View>
  );
}

/** A password requirement that ticks itself off as the person types. */
function Rule({ met, failed, label }: { met: boolean; failed: boolean; label: string }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={styles.rule} accessibilityLabel={`${label}${met ? ", done" : ""}`}>
      <View style={[styles.ruleMark, met && styles.ruleMarkMet, failed && styles.ruleMarkFailed]}>
        {met ? <AppIcon name="check" size={11} color={C.onPrimary} /> : <View style={[styles.ruleDot, failed && styles.ruleDotFailed]} />}
      </View>
      <Text style={[styles.ruleText, met && styles.ruleTextMet, failed && styles.ruleTextFailed]}>{label}</Text>
    </View>
  );
}

// Text on the lime gradient is ink in both themes.
const ON_HERO = "#0B0B0C";

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  page: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },

  // Hero: the one bright card, as on Home.
  hero: {
    marginTop: 12,
    padding: 18,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: C.lime,
    backgroundImage: VOLT,
    boxShadow: `0px 18px 40px rgba(212, 255, 58, ${t.dark ? 0.28 : 0.32})`,
  },
  eyebrow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: "rgba(11, 11, 12, 0.12)",
  },
  eyebrowDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ON_HERO },
  eyebrowText: { color: ON_HERO, fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  heroTitle: { color: ON_HERO, fontSize: 38, lineHeight: 43, marginTop: 12 },
  heroText: { color: ON_HERO, fontSize: 13.5, lineHeight: 19, fontWeight: "600", marginTop: 6, maxWidth: 300, opacity: 0.82 },
  heroRoute: { marginTop: 14 },

  // Form card.
  card: {
    marginTop: 16,
    padding: 16,
    gap: 16,
    borderRadius: 24,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  fields: { gap: 16 },

  segments: { flexDirection: "row", padding: SEGMENT_PAD, borderRadius: 16, backgroundColor: C.field },
  segmentIndicator: {
    position: "absolute",
    top: SEGMENT_PAD,
    bottom: SEGMENT_PAD,
    left: SEGMENT_PAD,
    borderRadius: 12,
    backgroundColor: C.lime,
    boxShadow: t.shadow.button,
  },
  segment: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  segmentText: { color: C.muted, fontSize: 14, fontWeight: "600" },
  segmentTextSelected: { color: C.onLime, fontWeight: "700" },

  field: { gap: 8 },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  label: { color: C.muted, fontSize: 13, fontWeight: "600", marginLeft: 2 },
  link: { color: C.primary, fontSize: 13, fontWeight: "700" },
  inputWrap: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 14,
    paddingRight: 8,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "transparent",
    backgroundColor: C.field,
  },
  inputWrapFocused: { borderColor: C.mark, backgroundColor: C.surface },
  inputWrapError: { borderColor: t.dark ? "rgba(255, 138, 128, 0.55)" : "#F4B4AC" },
  input: {
    flex: 1,
    minHeight: 50,
    paddingVertical: 12,
    color: C.text,
    fontSize: 16,
    fontWeight: "600",
    ...Platform.select({ web: { outlineStyle: "none" } as object }),
  },
  fieldError: { color: C.danger, fontSize: 13, lineHeight: 18, fontWeight: "600", marginLeft: 2 },
  fieldHint: { color: C.muted, fontSize: 13, lineHeight: 18, marginLeft: 2 },
  locate: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.limeSoft,
  },
  reveal: { minHeight: 36, paddingHorizontal: 10, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  revealText: { color: C.primary, fontSize: 13, fontWeight: "700" },

  rules: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: -6 },
  rule: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 28,
    paddingLeft: 5,
    paddingRight: 10,
    borderRadius: 14,
    backgroundColor: C.field,
  },
  ruleMark: { width: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: C.surface },
  ruleMarkMet: { backgroundColor: C.success },
  ruleMarkFailed: { backgroundColor: C.dangerSoft },
  ruleDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.placeholder },
  ruleDotFailed: { backgroundColor: C.danger },
  ruleText: { color: C.muted, fontSize: 12.5, fontWeight: "600" },
  ruleTextMet: { color: C.success },
  ruleTextFailed: { color: C.danger },

  message: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 },
  messageText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "600" },
  error: { backgroundColor: C.dangerSoft },
  errorText: { color: C.danger },
  notice: { backgroundColor: C.successSoft },
  noticeText: { color: C.success },

  // Why sign up: the same promises as "Ride with confidence" on Home.
  perks: { flexDirection: "row", gap: 10, marginTop: 16 },
  perk: {
    flex: 1,
    alignItems: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 6,
    borderRadius: 20,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  perkIcon: { width: 34, height: 34, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: C.limeSoft },
  perkText: { color: C.text, fontSize: 12, lineHeight: 16, fontWeight: "700", textAlign: "center" },
}));
