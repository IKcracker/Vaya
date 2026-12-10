import { AppIcon, type AppIconName } from "@/components/app-icon";
import { RetryButton } from "@/components/retry-button";
import { Badge, Button, ScreenHeader, type BadgeTone } from "@/components/ui/kit";
import { Skeleton, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useMemo, useState, useCallback, type ReactNode } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  DriverDocumentKind,
  DriverVerificationDocument,
  fetchMobileDriver,
  MobileDriver,
  uploadDriverDocument,
} from "@/lib/auth";
import {
  PERSONAL_DRIVER_DOCUMENT_REQUIREMENTS,
  VEHICLE_DOCUMENT_REQUIREMENTS,
  formatFileSize,
  pickDriverDocument,
} from "@/lib/driver-documents";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

type Requirement = (typeof PERSONAL_DRIVER_DOCUMENT_REQUIREMENTS)[number];

/** Document status → badge colour. Missing documents are neutral; anything not yet decided waits. */
function tone(status: string): BadgeTone {
  if (status === "Approved") return "success";
  if (status === "Rejected" || status === "Needs info") return "danger";
  if (status === "Missing") return "neutral";
  return "warning";
}

export default function DriverVerificationScreen() {
  const styles = useStyles();
  const C = useColors();
  const [retryVersion, setRetryVersion] = useState(0);
  const router = useRouter();
  const params = useLocalSearchParams<{
    refresh?: string;
    vehicleId?: string;
  }>();
  const { session } = usePassengerAuth();
  const [driver, setDriver] = useState<MobileDriver | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState<DriverDocumentKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshKey = typeof params.refresh === "string" ? params.refresh : "";
  const vehicleId =
    typeof params.vehicleId === "string" ? params.vehicleId : "";
  const selectedVehicle = vehicleId
    ? (driver?.vehicles?.find((vehicle) => vehicle.id === vehicleId) ?? null)
    : null;

  async function refreshDriver() {
    if (!session) return;
    setRefreshing(true);
    setError(null);
    try {
      const response = await fetchMobileDriver(session);
      setDriver(response.driver);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to load verification",
      );
    } finally {
      setRefreshing(false);
    }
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
            if (!active) return;
            setDriver(response.driver);
          })
          .catch((reason: unknown) => {
            if (!active) return;
            setError(
              reason instanceof Error
                ? reason.message
                : "Unable to load verification",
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
      [refreshKey, session, retryVersion],
    ),
  );

  const verification = selectedVehicle?.verification ?? driver?.verification;
  const requirements = vehicleId
    ? VEHICLE_DOCUMENT_REQUIREMENTS
    : PERSONAL_DRIVER_DOCUMENT_REQUIREMENTS;

  const documents = useMemo(
    () =>
      new Map(verification?.documents.map((item) => [item.kind, item]) ?? []),
    [verification?.documents],
  );

  async function replace(kind: DriverDocumentKind) {
    if (!session || uploading) return;
    setUploading(kind);
    setError(null);
    setNotice(null);

    try {
      const selected = await pickDriverDocument(kind);
      if (!selected) return;

      await uploadDriverDocument(session, {
        kind,
        vehicleId: vehicleId || null,
        fileName: selected.fileName,
        contentType: selected.contentType,
        fileData: selected.fileData,
      });

      await refreshDriver();
      setNotice("Document uploaded. Vaya staff will review this new copy.");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to upload document",
      );
    } finally {
      setUploading(null);
    }
  }

  if (!session) {
    return (
      <GateState
        icon="lock"
        title="Sign in required"
        text="Sign in to manage driver verification."
      >
        <Button
          label="Sign in"
          arrow
          onPress={() =>
            router.replace({
              pathname: "/auth",
              params: { next: "/driver-verification" },
            })
          }
          style={styles.gateButton}
        />
      </GateState>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View
          style={styles.page}
          accessible
          accessibilityLabel="Loading verification"
        >
          <ScreenHeader onBack={() => router.back()} />
          <Skeleton style={styles.skeletonEyebrow} />
          <Skeleton style={styles.skeletonTitle} />
          <Skeleton style={styles.skeletonSteps} />
          <Skeleton style={styles.skeletonHero} />
          <Skeleton style={styles.skeletonCard} />
          <Skeleton style={styles.skeletonCard} />
        </View>
      </SafeAreaView>
    );
  }

  if (!driver) {
    return (
      <GateState icon="document" title="No driver application found">
        {error ? (
          <>
            <Text style={styles.gateError}>{error}</Text>
            <RetryButton
              center
              onPress={() => setRetryVersion((v) => v + 1)}
            />
          </>
        ) : null}
        <Button
          label="Start application"
          arrow
          onPress={() => router.replace("/driver-application")}
          style={styles.gateButton}
        />
      </GateState>
    );
  }

  if (vehicleId && !selectedVehicle) {
    return (
      <GateState
        icon="car"
        title="Vehicle not found"
        text="Return to your vehicle list and choose a vehicle to verify."
      >
        <Button
          label="Open vehicles"
          arrow
          onPress={() => router.replace("/driver-vehicle")}
          style={styles.gateButton}
        />
      </GateState>
    );
  }

  const requiredCount =
    verification?.requiredCount ??
    requirements.filter((requirement) => requirement.required).length;
  const progress = verification
    ? `${verification.approvedRequiredCount}/${verification.requiredCount} approved`
    : vehicleId
      ? (selectedVehicle?.checks ?? "Verification required")
      : driver.checks;
  const approved = vehicleId
    ? selectedVehicle?.status === "Approved"
    : driver.status === "Approved" && verification?.readyToApprove;
  const needsAction = Boolean(
    verification?.missingKinds.length ||
    verification?.needsAttentionKinds.length,
  );
  const nextAction = approved
    ? vehicleId
      ? "Vehicle approved"
      : "You’re ready to drive"
    : needsAction
      ? "Complete your checklist"
      : verification?.readyToApprove
        ? "Final approval pending"
        : "Your documents are in review";
  const explanation = approved
    ? vehicleId
      ? "This vehicle is approved and can be selected when you publish a trip."
      : "Your identity and driving licence have been approved."
    : needsAction
      ? "Upload missing documents and replace any copies flagged by Vaya staff."
      : "Vaya Operations reviews every required document before approval.";
  const activeStep = approved
    ? 3
    : (verification?.uploadedRequiredCount ?? 0) >= requiredCount
      ? 2
      : 1;
  const ratio =
    verification && verification.requiredCount > 0
      ? Math.min(
          1,
          verification.approvedRequiredCount / verification.requiredCount,
        )
      : null;
  const heroIcon: AppIconName = approved
    ? "verified"
    : needsAction
      ? "document"
      : "clock";

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refreshDriver()}
            tintColor={C.primary}
          />
        }
      >
        <ScreenHeader onBack={() => router.back()} />

        <Animated.View entering={enter(0)} style={styles.intro}>
          <Text style={styles.eyebrow}>
            {vehicleId ? "VEHICLE VERIFICATION" : "DRIVER VERIFICATION"}
          </Text>
          <Text style={styles.title} accessibilityRole="header">
            {vehicleId
              ? (selectedVehicle?.label ?? "Vehicle verification")
              : "Identity verification"}
          </Text>
          {selectedVehicle ? (
            <View style={styles.plateRow}>
              <View
                style={styles.plate}
                accessible
                accessibilityLabel={`Registration ${selectedVehicle.registration}`}
              >
                <Text style={styles.plateText} numberOfLines={1}>
                  {selectedVehicle.registration}
                </Text>
              </View>
            </View>
          ) : (
            <Text style={styles.subtitle}>
              Your ID and driver’s licence, reviewed by Vaya Operations.
            </Text>
          )}
        </Animated.View>

        <Animated.View entering={enter(1)}>
          <StepIndicator
            current={activeStep}
            complete={Boolean(approved)}
            labels={["Upload", "Review", "Approved"]}
          />
        </Animated.View>

        <Animated.View entering={enter(2)} style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.heroIcon}>
              <AppIcon name={heroIcon} size={20} color={C.lime} />
            </View>
            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeText} numberOfLines={2}>
                {progress}
              </Text>
            </View>
          </View>
          <Text style={styles.heroTitle} accessibilityRole="header">
            {nextAction}
          </Text>
          <Text style={styles.heroText}>{explanation}</Text>
          {ratio !== null ? (
            <View
              style={styles.heroTrack}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <View
                style={[
                  styles.heroFill,
                  { width: `${Math.round(ratio * 100)}%` },
                ]}
              />
            </View>
          ) : null}
        </Animated.View>

        {notice ? (
          <View style={styles.success}>
            <AppIcon name="check" size={18} color={C.success} />
            <Text style={styles.successText}>{notice}</Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.error}>
            <View style={styles.errorRow}>
              <AppIcon name="alert" size={18} color={C.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
            <RetryButton onPress={() => setRetryVersion((v) => v + 1)} />
          </View>
        ) : null}

        <Animated.View entering={enter(3)}>
          <Text style={styles.sectionLabel} accessibilityRole="header">
            DOCUMENTS
          </Text>
        </Animated.View>

        <View style={styles.list}>
          {requirements.map((requirement, index) => (
            <Animated.View
              key={requirement.kind}
              entering={enter(Math.min(4 + index, 6))}
            >
              <DocumentItem
                requirement={requirement}
                document={documents.get(requirement.kind)}
                busy={uploading === requirement.kind}
                disabled={Boolean(uploading)}
                onUpload={() => void replace(requirement.kind)}
              />
            </Animated.View>
          ))}
        </View>

        <View style={styles.help}>
          <View style={styles.helpIcon}>
            <AppIcon name="info" size={17} color={C.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.helpTitle}>Clear copies make review easier</Text>
            <Text style={styles.helpText}>
              Keep the full document visible and legible. Use a PDF, JPG, PNG
              or WEBP up to 3 MB. Vehicle documents are tied only to the
              selected vehicle; replacing one returns that vehicle to review.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** One required document: status, the uploaded file, any review note and the upload action. */
function DocumentItem({
  requirement,
  document,
  busy,
  disabled,
  onUpload,
}: {
  requirement: Requirement;
  document: DriverVerificationDocument | undefined;
  busy: boolean;
  disabled: boolean;
  onUpload: () => void;
}) {
  const styles = useStyles();
  const C = useColors();
  const status = document?.status ?? "Missing";
  const statusTone = tone(status);
  const attention = statusTone === "danger";
  const tile =
    statusTone === "success"
      ? { style: styles.tileSuccess, icon: "check" as const, color: C.success }
      : statusTone === "danger"
        ? { style: styles.tileDanger, icon: "alert" as const, color: C.danger }
        : statusTone === "warning"
          ? {
              style: styles.tileWarning,
              icon: "clock" as const,
              color: C.warning,
            }
          : { style: undefined, icon: "document" as const, color: C.muted };
  const actionLabel = document ? "Replace document" : "Upload document";

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={[styles.tile, tile.style]}>
          <AppIcon name={tile.icon} size={19} color={tile.color} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.cardTitle}>{requirement.label}</Text>
          <Text style={styles.cardMeta}>{requirement.description}</Text>
        </View>
        <Badge label={status} tone={statusTone} />
      </View>

      {document ? (
        <View style={styles.fileBox}>
          <View style={styles.fileIcon}>
            <AppIcon name="document" size={16} color={C.text} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.fileName} numberOfLines={1}>
              {document.fileName}
            </Text>
            <Text style={styles.fileMeta}>
              {formatFileSize(document.sizeBytes)} · Uploaded{" "}
              {new Date(document.uploadedAt).toLocaleDateString()}
            </Text>
            {document.reviewedAt ? (
              <Text style={styles.fileMeta}>
                Reviewed {new Date(document.reviewedAt).toLocaleDateString()}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {document?.reviewNote ? (
        <View style={[styles.note, attention && styles.noteDanger]}>
          <View style={styles.noteHead}>
            <AppIcon
              name="alert"
              size={16}
              color={attention ? C.danger : C.warning}
            />
            <Text
              style={[styles.noteTitle, attention && styles.noteTitleDanger]}
            >
              Vaya Operations note
            </Text>
          </View>
          <Text style={styles.noteText}>{document.reviewNote}</Text>
        </View>
      ) : null}

      {status !== "Approved" ? (
        <Button
          label={actionLabel}
          accessibilityLabel={`${actionLabel}: ${requirement.label}`}
          icon={document ? "swap" : "plus"}
          variant={!document || attention ? "lime" : "outline"}
          loading={busy}
          disabled={disabled && !busy}
          onPress={onUpload}
          style={styles.uploadButton}
        />
      ) : (
        <View style={styles.approvedStrip}>
          <AppIcon name="verified" size={16} color={C.success} />
          <Text style={styles.approvedText}>Verified by Vaya Operations</Text>
        </View>
      )}
    </View>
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

/** Centred card for the signed-out, no-application and missing-vehicle states. */
function GateState({
  icon,
  title,
  text,
  children,
}: {
  icon: AppIconName;
  title: string;
  text?: string;
  children?: ReactNode;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.center}>
        <Animated.View entering={enter(0)} style={styles.gateCard}>
          <View style={styles.gateGlow} pointerEvents="none" />
          <View style={styles.gateIcon}>
            <AppIcon name={icon} size={26} color={C.primary} />
          </View>
          <Text style={styles.gateTitle} accessibilityRole="header">
            {title}
          </Text>
          {text ? <Text style={styles.gateText}>{text}</Text> : null}
          {children}
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  page: { ...Design.page, paddingBottom: 48 },
  center: {
    flex: 1,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    justifyContent: "center",
    padding: 20,
  },

  // Gates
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
  gateError: {
    color: C.danger,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 10,
  },
  gateButton: { alignSelf: "stretch", marginTop: 24 },

  // Loading
  skeletonEyebrow: { width: 150, height: 12, marginTop: 20, borderRadius: 6 },
  skeletonTitle: { width: 250, height: 34, marginTop: 12, borderRadius: 10 },
  skeletonSteps: { height: 58, marginTop: 24, borderRadius: 18 },
  skeletonHero: { height: 170, marginTop: 20, borderRadius: 28 },
  skeletonCard: { height: 190, marginTop: 14, borderRadius: 24 },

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
  plateRow: { flexDirection: "row", marginTop: 10 },
  plate: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Design.radius.pill,
    backgroundColor: C.field,
    flexShrink: 1,
  },
  plateText: {
    color: C.text,
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 1.6,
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

  // Readiness (ink hero)
  hero: {
    marginTop: 24,
    padding: 20,
    borderRadius: 28,
    backgroundColor: C.ink,
    borderWidth: t.dark ? 1 : 0,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  heroIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: C.inkRaised,
    alignItems: "center",
    justifyContent: "center",
  },
  heroBadge: {
    flexShrink: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Design.radius.pill,
    backgroundColor: C.lime,
  },
  heroBadgeText: { color: C.onLime, fontSize: 12, fontWeight: "800" },
  heroTitle: {
    color: C.onInk,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
    marginTop: 16,
  },
  heroText: { color: C.onInkMuted, fontSize: 14, lineHeight: 20, marginTop: 6 },
  heroTrack: {
    height: 6,
    marginTop: 16,
    borderRadius: 3,
    backgroundColor: C.inkRaised,
    overflow: "hidden",
  },
  heroFill: { height: "100%", borderRadius: 3, backgroundColor: C.lime },

  // Notices
  success: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 18,
    backgroundColor: C.successSoft,
    padding: 16,
  },
  successText: { flex: 1, color: C.text, fontSize: 14, lineHeight: 21 },
  error: {
    marginTop: 16,
    borderRadius: 18,
    backgroundColor: C.dangerSoft,
    padding: 16,
  },
  errorRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  errorText: { flex: 1, color: C.danger, fontSize: 14, lineHeight: 21 },

  // Documents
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
  card: {
    padding: 18,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  tile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  tileSuccess: { backgroundColor: C.successSoft },
  tileDanger: { backgroundColor: C.dangerSoft },
  tileWarning: { backgroundColor: C.warningSoft },
  cardTitle: {
    color: C.text,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  cardMeta: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 2 },
  fileBox: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: C.field,
  },
  fileIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  fileName: { color: C.text, fontSize: 14, fontWeight: "700" },
  fileMeta: { color: C.muted, fontSize: 12, marginTop: 2 },
  note: {
    marginTop: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: C.warningSoft,
  },
  noteDanger: { backgroundColor: C.dangerSoft },
  noteHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  noteTitle: { color: C.warning, fontSize: 13, fontWeight: "800" },
  noteTitleDanger: { color: C.danger },
  noteText: { color: C.text, fontSize: 14, lineHeight: 20, marginTop: 6 },
  uploadButton: { marginTop: 14 },
  approvedStrip: {
    marginTop: 14,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: C.successSoft,
  },
  approvedText: { color: C.success, fontSize: 14, fontWeight: "700" },

  // Tips
  help: {
    marginTop: 24,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 16,
    borderRadius: 18,
    backgroundColor: C.limeSoft,
  },
  helpIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  helpTitle: {
    color: C.text,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  helpText: { color: C.muted, fontSize: 13.5, lineHeight: 20, marginTop: 3 },
}));
