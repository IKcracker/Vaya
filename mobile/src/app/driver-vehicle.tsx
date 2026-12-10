import { AppIcon, type AppIconName } from "@/components/app-icon";
import { VehicleCard } from "@/components/vehicle-card";
import { RetryButton } from "@/components/retry-button";
import { Button, IconButton, ScreenHeader } from "@/components/ui/kit";
import { Skeleton, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { useRouter, useFocusEffect } from "expo-router";
import { useState, useCallback, type ReactNode } from "react";
import {
  Alert,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
  createDriverVehicle,
  fetchMobileDriver,
  MobileDriver,
  MobileDriverVehicle,
  removeDriverVehicle,
  setPrimaryDriverVehicle,
  updateDriverVehicleById,
} from "@/lib/auth";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

type VehicleDraft = {
  make: string;
  model: string;
  year: string;
  registration: string;
  color: string;
};

type FieldKey = keyof VehicleDraft;

const EMPTY: VehicleDraft = {
  make: "",
  model: "",
  year: "",
  registration: "",
  color: "",
};

export default function DriverVehicleScreen() {
  const styles = useStyles();
  const C = useColors();
  const [retryVersion, setRetryVersion] = useState(0);
  const router = useRouter();
  const { session } = usePassengerAuth();
  const [driver, setDriver] = useState<MobileDriver | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<MobileDriverVehicle | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState<VehicleDraft>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState<FieldKey | null>(null);

  const vehicles = driver?.vehicles ?? [];
  const approvedCount = vehicles.filter(
    (vehicle) => vehicle.status === "Approved",
  ).length;

  const parsedYear = Number(draft.year);
  const valid =
    draft.make.trim().length >= 2 &&
    draft.model.trim().length >= 1 &&
    draft.registration.trim().length >= 2 &&
    draft.color.trim().length >= 2 &&
    Number.isInteger(parsedYear) &&
    parsedYear >= 1980 &&
    parsedYear <= 2100;

  async function refresh() {
    if (!session) return;
    const response = await fetchMobileDriver(session);
    setDriver(response.driver);
  }

  useFocusEffect(
    useCallback(
      () => {
        if (!session) return;

        setLoading(true);
        setError(null);
        let active = true;
        fetchMobileDriver(session)
          .then((response) => {
            if (active) setDriver(response.driver);
          })
          .catch((reason) => {
            if (active) {
              setError(
                reason instanceof Error
                  ? reason.message
                  : "Unable to load vehicles",
              );
            }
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

  function startEdit(vehicle: MobileDriverVehicle) {
    setEditing(vehicle);
    setDraft({
      make: vehicle.make,
      model: vehicle.model,
      year: String(vehicle.year),
      registration: vehicle.registration,
      color: vehicle.color,
    });
    setShowForm(true);
    setError(null);
  }

  async function save() {
    if (!session || !valid || saving) return;
    setSaving(true);
    setError(null);

    const input = {
      vehicleMake: draft.make.trim(),
      vehicleModel: draft.model.trim(),
      vehicleYear: parsedYear,
      vehicleRegistration: draft.registration.trim().toUpperCase(),
      vehicleColor: draft.color.trim(),
    };

    try {
      if (editing) {
        await updateDriverVehicleById(session, editing.id, input);
      } else {
        await createDriverVehicle(session, input);
      }
      await refresh();
      setShowForm(false);
      setEditing(null);
      setDraft(EMPTY);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to save vehicle",
      );
    } finally {
      setSaving(false);
    }
  }

  async function makePrimary(vehicle: MobileDriverVehicle) {
    if (!session || actionId) return;
    setActionId(vehicle.id);
    setError(null);
    try {
      await setPrimaryDriverVehicle(session, vehicle.id);
      await refresh();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to set primary vehicle",
      );
    } finally {
      setActionId(null);
    }
  }

  function confirmRemove(vehicle: MobileDriverVehicle) {
    Alert.alert(
      "Remove vehicle?",
      `${vehicle.make} ${vehicle.model} · ${vehicle.registration} will be removed from your account.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => void remove(vehicle),
        },
      ],
    );
  }

  async function remove(vehicle: MobileDriverVehicle) {
    if (!session || actionId) return;
    setActionId(vehicle.id);
    setError(null);
    try {
      await removeDriverVehicle(session, vehicle.id);
      await refresh();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to remove vehicle",
      );
    } finally {
      setActionId(null);
    }
  }

  function blur(key: FieldKey) {
    setFocus((current) => (current === key ? null : current));
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Animated.View entering={enter(0)} style={styles.gateCard}>
            <View style={styles.gateGlow} pointerEvents="none" />
            <View style={styles.gateIcon}>
              <AppIcon name="car" size={26} color={C.primary} />
            </View>
            <Text style={styles.gateTitle} accessibilityRole="header">
              Sign in required
            </Text>
            <Text style={styles.gateText}>
              Sign in to manage your driver vehicles.
            </Text>
            <Button
              label="Sign in"
              arrow
              onPress={() =>
                router.replace({
                  pathname: "/auth",
                  params: { next: "/driver-vehicle" },
                })
              }
              style={styles.gateButton}
            />
          </Animated.View>
        </View>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View
          style={styles.page}
          accessible
          accessibilityLabel="Loading vehicles"
        >
          <ScreenHeader onBack={() => router.back()} />
          <Skeleton style={styles.skeletonEyebrow} />
          <Skeleton style={styles.skeletonTitle} />
          <Skeleton style={styles.skeletonText} />
          <Skeleton style={styles.skeletonStats} />
          <Skeleton style={styles.skeletonCard} />
          <Skeleton style={styles.skeletonCard} />
        </View>
      </SafeAreaView>
    );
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
            Your vehicles
          </Text>
          <Text style={styles.subtitle}>
            Add every car you may use on Vaya. Each vehicle is verified
            separately.
          </Text>
        </Animated.View>

        <Animated.View
          entering={enter(1)}
          style={styles.stats}
          accessible
          accessibilityLabel={`My vehicles: ${vehicles.length} total, ${approvedCount} approved`}
        >
          <Stat icon="car" value={vehicles.length} label="My vehicles" />
          <View style={styles.statDivider} />
          <Stat icon="shield" value={approvedCount} label="Approved" />
        </Animated.View>

        {showForm ? (
          <Animated.View entering={enter(0)} style={styles.formCard}>
            <View style={styles.formHeader}>
              <View style={styles.flex}>
                <Text style={styles.formTitle}>
                  {editing ? "Edit vehicle" : "Add vehicle"}
                </Text>
                <Text style={styles.formMeta}>
                  Registration and roadworthy documents will need approval.
                </Text>
              </View>
              <IconButton
                icon="close"
                tone="field"
                size={40}
                accessibilityLabel="Close vehicle form"
                onPress={() => {
                  setShowForm(false);
                  setEditing(null);
                }}
              />
            </View>
            <Field label="Make" icon="car" focused={focus === "make"}>
              <TextInput
                accessibilityLabel="Toyota"
                value={draft.make}
                onChangeText={(value) =>
                  setDraft((current) => ({ ...current, make: value }))
                }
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
                accessibilityLabel="Corolla"
                value={draft.model}
                onChangeText={(value) =>
                  setDraft((current) => ({ ...current, model: value }))
                }
                onFocus={() => setFocus("model")}
                onBlur={() => blur("model")}
                style={styles.input}
                placeholder="Corolla"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
              />
            </Field>
            <View style={styles.twoColumns}>
              <View style={styles.flex}>
                <Field label="Year" icon="calendar" focused={focus === "year"}>
                  <TextInput
                    accessibilityLabel="2022"
                    value={draft.year}
                    onChangeText={(value) =>
                      setDraft((current) => ({
                        ...current,
                        year: value.replace(/\D/g, "").slice(0, 4),
                      }))
                    }
                    onFocus={() => setFocus("year")}
                    onBlur={() => blur("year")}
                    keyboardType="number-pad"
                    style={styles.input}
                    placeholder="2022"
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
                    value={draft.color}
                    onChangeText={(value) =>
                      setDraft((current) => ({ ...current, color: value }))
                    }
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
              label="Registration number"
              icon="document"
              focused={focus === "registration"}
            >
              <TextInput
                accessibilityLabel="AB 12 CD GP"
                value={draft.registration}
                onChangeText={(value) =>
                  setDraft((current) => ({ ...current, registration: value }))
                }
                onFocus={() => setFocus("registration")}
                onBlur={() => blur("registration")}
                autoCapitalize="characters"
                style={[styles.input, styles.plateInput]}
                placeholder="AB 12 CD GP"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
              />
            </Field>
            <Button
              label={editing ? "Save and re-verify vehicle" : "Add vehicle"}
              loading={saving}
              disabled={!valid}
              onPress={() => void save()}
              style={styles.saveButton}
            />
          </Animated.View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <View style={styles.errorRow}>
              <AppIcon name="alert" size={18} color={C.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
            <RetryButton onPress={() => setRetryVersion((v) => v + 1)} />
          </View>
        ) : null}

        <Animated.View entering={enter(2)}>
          <Text style={styles.sectionLabel} accessibilityRole="header">
            MY VEHICLES
          </Text>
        </Animated.View>

        {vehicles.length === 0 && !error ? (
          <Animated.View entering={enter(3)} style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <AppIcon name="car" size={24} color={C.primary} />
            </View>
            <Text style={styles.emptyTitle}>No vehicles yet</Text>
            <Text style={styles.emptyText}>
              Add the car you drive to start verifying it.
            </Text>
          </Animated.View>
        ) : null}

        <View style={styles.list}>
          {vehicles.map((vehicle, index) => {
            const busy = actionId === vehicle.id;
            return (
              <Animated.View
                key={vehicle.id}
                entering={enter(Math.min(3 + index, 5))}
              >
                <VehicleCard
                  vehicle={vehicle}
                  busy={busy}
                  disabled={Boolean(actionId) || saving}
                  onEdit={() => startEdit(vehicle)}
                  onVerify={() =>
                    router.push({
                      pathname: "/driver-verification",
                      params: { vehicleId: vehicle.id },
                    })
                  }
                  onPrimary={() => void makePrimary(vehicle)}
                  onRemove={() => confirmRemove(vehicle)}
                />
              </Animated.View>
            );
          })}
        </View>

        <Animated.View entering={enter(6)} style={styles.info}>
          <View style={styles.infoIcon}>
            <AppIcon name="info" size={17} color={C.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.infoTitle}>
              Trips keep their assigned vehicle
            </Text>
            <Text style={styles.infoText}>
              When you publish a trip you choose one approved vehicle. That
              exact car remains attached to the journey even if you later
              change your primary vehicle.
            </Text>
          </View>
        </Animated.View>
      </ScrollView>

      <StickyFooter>
        <Button
          label="Add vehicle"
          icon="plus"
          variant={showForm ? "outline" : "lime"}
          onPress={() => router.push("/add-vehicle")}
        />
      </StickyFooter>
    </SafeAreaView>
  );
}

function Stat({
  icon,
  value,
  label,
}: {
  icon: AppIconName;
  value: number;
  label: string;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={styles.stat}>
      <View style={styles.statIcon}>
        <AppIcon name={icon} size={18} color={C.primary} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </View>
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
  center: {
    flex: 1,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    justifyContent: "center",
    padding: 20,
  },

  // Signed-out gate
  gateCard: {
    alignItems: "center",
    padding: 24,
    paddingTop: 30,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  gateGlow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundImage: `radial-gradient(circle at 50% 0%, rgba(212, 255, 58, ${t.dark ? 0.24 : 0.14}) 0%, rgba(212, 255, 58, 0) 60%)`,
  },
  gateIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  gateTitle: {
    color: C.text,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "800",
    letterSpacing: -0.7,
    textAlign: "center",
  },
  gateText: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 8,
    maxWidth: 290,
  },
  gateButton: { alignSelf: "stretch", marginTop: 24 },

  // Loading
  skeletonEyebrow: { width: 130, height: 12, marginTop: 20, borderRadius: 6 },
  skeletonTitle: { width: 220, height: 34, marginTop: 12, borderRadius: 10 },
  skeletonText: { width: "80%", height: 14, marginTop: 12, borderRadius: 7 },
  skeletonStats: { height: 84, marginTop: 24, borderRadius: 24 },
  skeletonCard: { height: 250, marginTop: 14, borderRadius: 24 },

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

  // Stats
  stats: {
    marginTop: 22,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  stat: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  statIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  statValue: {
    color: C.text,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: "800",
    letterSpacing: -0.6,
    fontVariant: ["tabular-nums"],
  },
  statLabel: { color: C.muted, fontSize: 12, fontWeight: "600", marginTop: 1 },
  statDivider: {
    width: 1,
    alignSelf: "stretch",
    backgroundColor: C.divider,
    marginHorizontal: 14,
  },

  // Edit form
  formCard: {
    marginTop: 16,
    padding: 18,
    gap: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  formHeader: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  formTitle: {
    color: C.text,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  formMeta: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 3 },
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
  saveButton: { marginTop: 4 },

  // Error
  errorBox: {
    marginTop: 16,
    borderRadius: 18,
    backgroundColor: C.dangerSoft,
    padding: 16,
  },
  errorRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  errorText: { flex: 1, color: C.danger, fontSize: 14, lineHeight: 21 },

  // Vehicle list
  sectionLabel: {
    color: C.muted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: 28,
    marginBottom: 12,
    marginLeft: 4,
  },
  list: { gap: 14 },

  // Empty
  emptyCard: {
    alignItems: "center",
    padding: 24,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: C.limeSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    color: C.text,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.3,
    marginTop: 14,
  },
  emptyText: {
    color: C.muted,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 4,
  },

  // Info notice
  info: {
    marginTop: 24,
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
  infoTitle: { color: C.text, fontSize: 15, fontWeight: "800", letterSpacing: -0.2 },
  infoText: { color: C.muted, fontSize: 13.5, lineHeight: 20, marginTop: 3 },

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
