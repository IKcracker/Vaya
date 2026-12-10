import { AppIcon, type AppIconName } from "@/components/app-icon";
import { Button, ScreenHeader } from "@/components/ui/kit";
import { enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { createDriverVehicle } from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

type FieldKey = "make" | "model" | "year" | "registration" | "color";

export default function AddVehicleScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const { session } = usePassengerAuth();
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [registration, setRegistration] = useState("");
  const [color, setColor] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState<FieldKey | null>(null);

  const parsedYear = Number(year);
  const valid =
    make.trim().length >= 2 &&
    model.trim().length >= 1 &&
    registration.trim().length >= 2 &&
    color.trim().length >= 2 &&
    Number.isInteger(parsedYear) &&
    parsedYear >= 1980 &&
    parsedYear <= 2100;

  async function submit() {
    if (!session || !valid || saving) return;
    setSaving(true);
    setError(null);
    try {
      const response = await createDriverVehicle(session, {
        vehicleMake: make.trim(),
        vehicleModel: model.trim(),
        vehicleYear: parsedYear,
        vehicleRegistration: registration.trim().toUpperCase(),
        vehicleColor: color.trim(),
      });
      router.replace({
        pathname: "/driver-verification",
        params: { vehicleId: response.vehicle.id },
      });
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to add vehicle",
      );
    } finally {
      setSaving(false);
    }
  }

  function blur(key: FieldKey) {
    setFocus((current) => (current === key ? null : current));
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader onBack={() => router.back()} />

        <Animated.View entering={enter(0)} style={styles.intro}>
          <Text style={styles.eyebrow}>DRIVER · VEHICLES</Text>
          <Text style={styles.title} accessibilityRole="header">
            Add vehicle
          </Text>
          <Text style={styles.subtitle}>
            Enter the car’s details. You’ll upload its documents next.
          </Text>
        </Animated.View>

        <Animated.View entering={enter(1)}>
          <StepIndicator
            current={1}
            labels={["Details", "Documents", "Approval"]}
          />
        </Animated.View>

        <Animated.View entering={enter(2)}>
          <Text style={styles.sectionLabel} accessibilityRole="header">
            VEHICLE DETAILS
          </Text>
          <View style={styles.card}>
            <Field label="Make" icon="car" focused={focus === "make"}>
              <TextInput
                accessibilityLabel="Toyota"
                value={make}
                onChangeText={setMake}
                onFocus={() => setFocus("make")}
                onBlur={() => blur("make")}
                style={styles.input}
                placeholder="Toyota"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
              />
            </Field>
            <Field label="Model" icon="tune" focused={focus === "model"}>
              <TextInput
                accessibilityLabel="Prado"
                value={model}
                onChangeText={setModel}
                onFocus={() => setFocus("model")}
                onBlur={() => blur("model")}
                style={styles.input}
                placeholder="Prado"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
              />
            </Field>
            <View style={styles.twoColumns}>
              <View style={styles.flex}>
                <Field label="Year" icon="calendar" focused={focus === "year"}>
                  <TextInput
                    accessibilityLabel="2020"
                    value={year}
                    onChangeText={(v) =>
                      setYear(v.replace(/\D/g, "").slice(0, 4))
                    }
                    onFocus={() => setFocus("year")}
                    onBlur={() => blur("year")}
                    keyboardType="number-pad"
                    style={styles.input}
                    placeholder="2020"
                    placeholderTextColor={C.placeholder}
                    selectionColor={C.primary}
                  />
                </Field>
              </View>
              <View style={styles.flex}>
                <Field
                  label="Colour"
                  icon="appearance"
                  focused={focus === "color"}
                >
                  <TextInput
                    accessibilityLabel="White"
                    value={color}
                    onChangeText={setColor}
                    onFocus={() => setFocus("color")}
                    onBlur={() => blur("color")}
                    style={styles.input}
                    placeholder="White"
                    placeholderTextColor={C.placeholder}
                    selectionColor={C.primary}
                  />
                </Field>
              </View>
            </View>
            <Field
              label="Registration Number"
              icon="document"
              focused={focus === "registration"}
            >
              <TextInput
                accessibilityLabel="KCN 123A"
                value={registration}
                onChangeText={setRegistration}
                onFocus={() => setFocus("registration")}
                onBlur={() => blur("registration")}
                autoCapitalize="characters"
                style={[styles.input, styles.plateInput]}
                placeholder="KCN 123A"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
              />
            </Field>
          </View>
        </Animated.View>

        <Animated.View entering={enter(3)}>
          <Text style={styles.sectionLabel} accessibilityRole="header">
            VERIFICATION
          </Text>
          <View style={styles.info}>
            <View style={styles.infoIcon}>
              <AppIcon name="shield" size={17} color={C.primary} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.infoTitle}>
                Documents are verified per vehicle
              </Text>
              <Text style={styles.infoText}>
                After saving, upload the registration, roadworthy certificate
                and optional insurance for this vehicle.
              </Text>
            </View>
          </View>
        </Animated.View>

        {error ? (
          <View style={styles.error}>
            <AppIcon name="alert" size={18} color={C.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}
      </ScrollView>

      <StickyFooter>
        <Button
          label="Continue to Verification"
          arrow
          loading={saving}
          disabled={!valid}
          onPress={() => void submit()}
        />
      </StickyFooter>
    </SafeAreaView>
  );
}

/**
 * Three-step progress. Done and current steps are lime (done ones show a tick), upcoming ones
 * are `field`; connectors turn `mark` once reached. `complete` ticks every step.
 */
function StepIndicator({
  current,
  labels,
  complete = false,
}: {
  current: number;
  labels: string[];
  complete?: boolean;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View
      style={styles.steps}
      accessible
      accessibilityLabel={`Step ${current} of ${labels.length}: ${labels[current - 1] ?? ""}`}
    >
      {labels.map((label, index) => {
        const step = index + 1;
        const reached = step <= current;
        const done = complete ? reached : step < current;
        const isCurrent = !complete && step === current;
        return (
          <View key={label} style={styles.step}>
            <View style={styles.stepRail}>
              <View
                style={[
                  styles.stepLine,
                  styles.stepLineLeft,
                  index === 0 && styles.stepLineHidden,
                  index > 0 && reached && styles.stepLineOn,
                ]}
              />
              <View
                style={[
                  styles.stepCircle,
                  reached && styles.stepCircleOn,
                  isCurrent && styles.stepCircleCurrent,
                ]}
              >
                {done ? (
                  <AppIcon name="check" size={16} color={C.onLime} />
                ) : (
                  <Text
                    style={[styles.stepNumber, reached && styles.stepNumberOn]}
                  >
                    {step}
                  </Text>
                )}
              </View>
              <View
                style={[
                  styles.stepLine,
                  styles.stepLineRight,
                  index === labels.length - 1 && styles.stepLineHidden,
                  index < labels.length - 1 &&
                    step < current &&
                    styles.stepLineOn,
                ]}
              />
            </View>
            <Text
              style={[styles.stepLabel, reached && styles.stepLabelOn]}
              numberOfLines={1}
            >
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function Field({
  label,
  icon,
  focused,
  children,
}: {
  label: string;
  icon: AppIconName;
  focused: boolean;
  children: ReactNode;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputWrap, focused && styles.inputWrapFocused]}>
        <AppIcon name={icon} size={17} color={focused ? C.primary : C.muted} />
        {children}
      </View>
    </View>
  );
}

/** Action bar pinned under the scroll view, above the home indicator. */
function StickyFooter({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}
    >
      <View style={styles.footerInner}>{children}</View>
    </View>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  page: { ...Design.page, paddingBottom: 32 },

  // Title
  intro: { marginTop: 14 },
  eyebrow: {
    color: C.primary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  title: {
    color: C.text,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "800",
    letterSpacing: -1,
    marginTop: 6,
  },
  subtitle: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
    maxWidth: 420,
  },

  // Step indicator
  steps: { flexDirection: "row", marginTop: 24 },
  step: { flex: 1, alignItems: "center", gap: 8 },
  stepRail: { alignSelf: "stretch", flexDirection: "row", alignItems: "center" },
  stepLine: { flex: 1, height: 2, backgroundColor: C.border },
  stepLineLeft: { marginRight: 6 },
  stepLineRight: { marginLeft: 6 },
  stepLineOn: { backgroundColor: C.mark },
  stepLineHidden: { backgroundColor: "transparent" },
  stepCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.field,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  stepCircleOn: { backgroundColor: C.lime, borderColor: C.lime },
  stepCircleCurrent: { boxShadow: `0px 0px 0px 5px ${C.limeSoft}` },
  stepNumber: { color: C.muted, fontSize: 14, fontWeight: "800" },
  stepNumberOn: { color: C.onLime },
  stepLabel: { color: C.muted, fontSize: 12, fontWeight: "600" },
  stepLabelOn: { color: C.text, fontWeight: "700" },

  // Form
  sectionLabel: {
    color: C.muted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: 28,
    marginBottom: 12,
    marginLeft: 4,
  },
  card: {
    padding: 18,
    gap: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  twoColumns: { flexDirection: "row", gap: 12 },
  field: { gap: 8 },
  label: { color: C.muted, fontSize: 13, fontWeight: "700" },
  inputWrap: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: Design.radius.control,
    borderWidth: 1.5,
    borderColor: "transparent",
    backgroundColor: C.field,
  },
  inputWrapFocused: { borderColor: C.mark, backgroundColor: C.surface },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    color: C.text,
    fontSize: 16,
    fontWeight: "600",
    paddingVertical: 12,
  },
  plateInput: { fontWeight: "800", letterSpacing: 1.2 },

  // Verification notice
  info: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 16,
    borderRadius: 18,
    backgroundColor: C.limeSoft,
  },
  infoIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  infoTitle: {
    color: C.text,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  infoText: { color: C.muted, fontSize: 13.5, lineHeight: 20, marginTop: 3 },

  // Error
  error: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 18,
    backgroundColor: C.dangerSoft,
    padding: 16,
  },
  errorText: { flex: 1, color: C.danger, fontSize: 14, lineHeight: 21 },

  // Sticky footer
  footer: {
    paddingTop: 12,
    backgroundColor: C.surface,
    borderTopWidth: 1,
    borderTopColor: C.border,
    boxShadow: t.shadow.float,
  },
  footerInner: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 20,
  },
}));
