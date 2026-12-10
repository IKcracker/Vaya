import { AppIcon, type AppIconName } from "@/components/app-icon";
import { Badge, Button, ScreenHeader } from "@/components/ui/kit";
import { PressableScale, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { useRouter } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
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
  DriverDocumentKind,
  submitDriverApplication,
  uploadDriverDocument,
} from "@/lib/auth";
import {
  DRIVER_DOCUMENT_REQUIREMENTS,
  formatFileSize,
  pickDriverDocument,
  PickedDriverDocument,
} from "@/lib/driver-documents";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

type FieldKey =
  | "name"
  | "phone"
  | "location"
  | "make"
  | "model"
  | "year"
  | "registration"
  | "color";

export default function DriverApplicationScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const { loading, session, passenger, user } = usePassengerAuth();
  const [name, setName] = useState(passenger?.name || user?.name || "");
  const [phone, setPhone] = useState(passenger?.phone || "");
  const [location, setLocation] = useState(passenger?.city || "");
  const [vehicleMake, setVehicleMake] = useState("");
  const [vehicleModel, setVehicleModel] = useState("");
  const [vehicleYear, setVehicleYear] = useState("");
  const [vehicleRegistration, setVehicleRegistration] = useState("");
  const [vehicleColor, setVehicleColor] = useState("");
  const [documents, setDocuments] = useState<
    Partial<Record<DriverDocumentKind, PickedDriverDocument>>
  >({});
  const [picking, setPicking] = useState<DriverDocumentKind | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applicationSaved, setApplicationSaved] = useState(false);
  const [uploaded, setUploaded] = useState<DriverDocumentKind[]>([]);
  const [uploadLabel, setUploadLabel] = useState("Saving application…");
  const [consent, setConsent] = useState(false);
  const [focus, setFocus] = useState<FieldKey | null>(null);

  const year = Number(vehicleYear);
  const requiredDocumentsReady = useMemo(
    () =>
      DRIVER_DOCUMENT_REQUIREMENTS.filter((item) => item.required).every(
        (item) => Boolean(documents[item.kind]),
      ),
    [documents],
  );

  const valid =
    name.trim().length >= 2 &&
    location.trim().length >= 2 &&
    vehicleMake.trim().length >= 2 &&
    vehicleModel.trim().length >= 1 &&
    vehicleRegistration.trim().length >= 2 &&
    vehicleColor.trim().length >= 2 &&
    Number.isInteger(year) &&
    year >= 1980 &&
    year <= 2100 &&
    requiredDocumentsReady &&
    consent;

  async function chooseDocument(kind: DriverDocumentKind) {
    if (submitting || picking) return;
    setPicking(kind);
    setError(null);

    try {
      const picked = await pickDriverDocument(kind);
      if (picked) {
        setDocuments((current) => ({ ...current, [kind]: picked }));
        setUploaded((current) => current.filter((item) => item !== kind));
      }
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to select document",
      );
    } finally {
      setPicking(null);
    }
  }

  async function submit() {
    if (!session || !valid || submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      if (!applicationSaved) {
        setUploadLabel("Saving application…");
        await submitDriverApplication(session, {
          name: name.trim(),
          phone: phone.trim(),
          location: location.trim(),
          vehicleMake: vehicleMake.trim(),
          vehicleModel: vehicleModel.trim(),
          vehicleYear: year,
          vehicleRegistration: vehicleRegistration.trim().toUpperCase(),
          vehicleColor: vehicleColor.trim(),
        });
        setApplicationSaved(true);
      }

      for (const requirement of DRIVER_DOCUMENT_REQUIREMENTS) {
        const document = documents[requirement.kind];
        if (!document || uploaded.includes(document.kind)) continue;
        setUploadLabel(`Uploading ${requirement.label.toLowerCase()}…`);

        await uploadDriverDocument(session, {
          kind: document.kind,
          fileName: document.fileName,
          contentType: document.contentType,
          fileData: document.fileData,
        });
        setUploaded((current) => [
          ...current.filter((kind) => kind !== document.kind),
          document.kind,
        ]);
      }

      router.replace({
        pathname: "/driver-verification",
        params: { refresh: String(Date.now()) },
      });
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to submit driver application",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function blur(key: FieldKey) {
    setFocus((current) => (current === key ? null : current));
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
        </View>
      </SafeAreaView>
    );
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
              Sign in to become a driver
            </Text>
            <Text style={styles.gateText}>
              Driver verification is linked to your Vaya account.
            </Text>
            <Button
              label="Sign in"
              arrow
              onPress={() =>
                router.replace({
                  pathname: "/auth",
                  params: { next: "/driver-application" },
                })
              }
              style={styles.gateButton}
            />
          </Animated.View>
        </View>
      </SafeAreaView>
    );
  }

  const editable = !submitting && !applicationSaved;
  const selectedRequired = DRIVER_DOCUMENT_REQUIREMENTS.filter(
    (item) => item.required && documents[item.kind],
  ).length;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader onBack={() => router.back()} />
        <Animated.View entering={enter(0)}>
          <Text style={styles.eyebrow}>DRIVER VERIFICATION</Text>
          <Text style={styles.title} accessibilityRole="header">
            Apply to drive with Vaya
          </Text>
        </Animated.View>

        <Animated.View entering={enter(1)} style={styles.intro}>
          <View pointerEvents="none" style={styles.introGlow} />
          <View style={styles.introIcon}>
            <AppIcon name="shield" size={20} color={C.lime} />
          </View>
          <Text style={styles.introTitle}>
            Safety first, before the first trip.
          </Text>
          <Text style={styles.introText}>
            Complete your profile and attach the documents Vaya Operations needs
            to verify you and your vehicle. Required documents must be approved
            before driver access can be activated.
          </Text>
        </Animated.View>

        <Animated.View entering={enter(2)}>
          <SectionTitle title="Driver details" />
          <View style={styles.card}>
            <FormField
              label="Full name"
              icon="profile"
              focused={focus === "name"}
              disabled={!editable}
            >
              <TextInput
                accessibilityLabel="Full name"
                editable={editable}
                value={name}
                onChangeText={setName}
                onFocus={() => setFocus("name")}
                onBlur={() => blur("name")}
                autoCapitalize="words"
                style={styles.input}
                selectionColor={C.primary}
              />
            </FormField>
            <FormField
              label="Phone"
              icon="phone"
              focused={focus === "phone"}
              disabled={!editable}
            >
              <TextInput
                accessibilityLabel="e.g. 071 234 5678"
                editable={editable}
                value={phone}
                onChangeText={setPhone}
                onFocus={() => setFocus("phone")}
                onBlur={() => blur("phone")}
                keyboardType="phone-pad"
                style={styles.input}
                placeholder="e.g. 071 234 5678"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
              />
            </FormField>
            <FormField
              label="Operating area"
              icon="pin"
              focused={focus === "location"}
              disabled={!editable}
            >
              <TextInput
                accessibilityLabel="Johannesburg"
                editable={editable}
                value={location}
                onChangeText={setLocation}
                onFocus={() => setFocus("location")}
                onBlur={() => blur("location")}
                autoCapitalize="words"
                style={styles.input}
                placeholder="Johannesburg"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
              />
            </FormField>
          </View>
        </Animated.View>

        <Animated.View entering={enter(3)}>
          <SectionTitle title="Vehicle" />
          <View style={styles.card}>
            <FormField
              label="Make"
              icon="car"
              focused={focus === "make"}
              disabled={!editable}
            >
              <TextInput
                accessibilityLabel="Toyota"
                editable={editable}
                value={vehicleMake}
                onChangeText={setVehicleMake}
                onFocus={() => setFocus("make")}
                onBlur={() => blur("make")}
                autoCapitalize="words"
                style={styles.input}
                placeholder="Toyota"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
              />
            </FormField>
            <FormField
              label="Model"
              icon="car"
              focused={focus === "model"}
              disabled={!editable}
            >
              <TextInput
                accessibilityLabel="Corolla"
                editable={editable}
                value={vehicleModel}
                onChangeText={setVehicleModel}
                onFocus={() => setFocus("model")}
                onBlur={() => blur("model")}
                autoCapitalize="words"
                style={styles.input}
                placeholder="Corolla"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
              />
            </FormField>
            <FormField
              label="Year"
              icon="calendar"
              focused={focus === "year"}
              disabled={!editable}
            >
              <TextInput
                accessibilityLabel="2022"
                editable={editable}
                value={vehicleYear}
                onChangeText={setVehicleYear}
                onFocus={() => setFocus("year")}
                onBlur={() => blur("year")}
                keyboardType="number-pad"
                maxLength={4}
                style={styles.input}
                placeholder="2022"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
              />
            </FormField>
            <FormField
              label="Registration number"
              icon="document"
              focused={focus === "registration"}
              disabled={!editable}
            >
              <TextInput
                accessibilityLabel="AB 12 CD GP"
                editable={editable}
                value={vehicleRegistration}
                onChangeText={setVehicleRegistration}
                onFocus={() => setFocus("registration")}
                onBlur={() => blur("registration")}
                autoCapitalize="characters"
                style={styles.input}
                placeholder="AB 12 CD GP"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
              />
            </FormField>
            <FormField
              label="Vehicle colour"
              icon="appearance"
              focused={focus === "color"}
              disabled={!editable}
            >
              <TextInput
                accessibilityLabel="White"
                editable={editable}
                value={vehicleColor}
                onChangeText={setVehicleColor}
                onFocus={() => setFocus("color")}
                onBlur={() => blur("color")}
                autoCapitalize="words"
                style={styles.input}
                placeholder="White"
                placeholderTextColor={C.placeholder}
                selectionColor={C.primary}
              />
            </FormField>
          </View>
        </Animated.View>

        <Animated.View entering={enter(4)}>
          <SectionTitle
            title="Verification documents"
            subtitle="PDF, JPG, PNG or WEBP · max 3 MB each"
          />
          <View style={styles.progressNote}>
            <View style={styles.progressHead}>
              <View style={styles.noticeIcon}>
                <AppIcon name="document" size={17} color={C.primary} />
              </View>
              <Text style={[styles.noticeTitle, styles.flex]}>
                {selectedRequired} of 4 required documents selected
              </Text>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.min(1, selectedRequired / 4) * 100}%` },
                ]}
              />
            </View>
            <Text style={styles.noticeText}>
              Choose clear, complete copies. Staff compare the details with your
              profile and vehicle.
            </Text>
          </View>
          <View style={styles.documentsCard}>
            {DRIVER_DOCUMENT_REQUIREMENTS.map((item, index) => {
              const selected = documents[item.kind];
              const isPicking = picking === item.kind;
              const isUploaded = uploaded.includes(item.kind);

              return (
                <View
                  key={item.kind}
                  style={[
                    styles.documentRow,
                    index < DRIVER_DOCUMENT_REQUIREMENTS.length - 1 &&
                      styles.documentBorder,
                  ]}
                >
                  <View style={styles.documentTop}>
                    <View
                      style={[
                        styles.documentIcon,
                        selected && styles.documentIconDone,
                      ]}
                    >
                      <AppIcon
                        name={selected ? "check" : "document"}
                        size={18}
                        color={selected ? C.onLime : C.text}
                      />
                    </View>
                    <View style={styles.flex}>
                      <View style={styles.documentTitleRow}>
                        <Text style={styles.documentTitle}>{item.label}</Text>
                        <Badge
                          label={item.required ? "Required" : "Optional"}
                          tone={item.required ? "lime" : "neutral"}
                        />
                      </View>
                      <Text style={styles.documentDescription}>
                        {item.description}
                      </Text>
                    </View>
                  </View>

                  {selected ? (
                    <View>
                      {selected.contentType.startsWith("image/") ? (
                        <Image
                          source={{ uri: selected.uri }}
                          accessibilityLabel={`${item.label} preview`}
                          style={styles.preview}
                          resizeMode="contain"
                        />
                      ) : null}
                      <View style={styles.selectedFile}>
                        <View style={styles.flex}>
                          <Text style={styles.selectedName} numberOfLines={1}>
                            {selected.fileName}
                          </Text>
                          <View style={styles.selectedMetaRow}>
                            <AppIcon
                              name={isUploaded ? "check" : "clock"}
                              size={13}
                              color={isUploaded ? C.success : C.primary}
                            />
                            <Text
                              style={[
                                styles.selectedMeta,
                                isUploaded && styles.selectedMetaDone,
                              ]}
                            >
                              {formatFileSize(selected.sizeBytes)} ·{" "}
                              {isUploaded ? "Uploaded" : "Ready to upload"}
                            </Text>
                          </View>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Replace ${item.label}`}
                          disabled={submitting || Boolean(picking)}
                          onPress={() => void chooseDocument(item.kind)}
                          style={({ pressed }) => [
                            styles.replaceButton,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text style={styles.replaceText}>Replace</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : (
                    <PressableScale
                      scaleTo={0.98}
                      accessibilityRole="button"
                      accessibilityLabel={`Choose document: ${item.label}`}
                      disabled={submitting || Boolean(picking)}
                      onPress={() => void chooseDocument(item.kind)}
                      style={styles.uploadButton}
                    >
                      {isPicking ? (
                        <ActivityIndicator size="small" color={C.primary} />
                      ) : (
                        <>
                          <AppIcon name="plus" size={17} color={C.primary} />
                          <Text style={styles.uploadText}>Choose document</Text>
                        </>
                      )}
                    </PressableScale>
                  )}
                </View>
              );
            })}
          </View>
        </Animated.View>

        {error ? (
          <View style={styles.error}>
            <View style={styles.errorHead}>
              <AppIcon name="alert" size={18} color={C.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
            {applicationSaved ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.replace("/driver-verification")}
                style={({ pressed }) => [styles.errorLink, pressed && styles.pressed]}
              >
                <Text style={styles.errorLinkText}>
                  Continue from my saved application →
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <Animated.View entering={enter(5)}>
          <View style={styles.notice}>
            <View style={styles.noticeIcon}>
              <AppIcon name="info" size={17} color={C.primary} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.noticeTitle}>How approval works</Text>
              <Text style={styles.noticeText}>
                Every required document is reviewed individually. If a document
                is rejected or needs more information, Vaya will show the reason
                and you can replace only that document.
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: consent }}
            disabled={submitting}
            onPress={() => setConsent((value) => !value)}
            style={({ pressed }) => [
              styles.consent,
              consent && styles.consentOn,
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.checkbox, consent && styles.checkboxOn]}>
              {consent ? (
                <AppIcon name="check" size={16} color={C.onLime} />
              ) : null}
            </View>
            <Text style={styles.consentText}>
              These documents belong to me and this vehicle. I understand Vaya
              staff must review them before I can publish trips.
            </Text>
          </Pressable>
        </Animated.View>
      </ScrollView>

      <StickyFooter>
        {!requiredDocumentsReady ? (
          <Text style={styles.helperText}>
            Add all four required documents to continue.
          </Text>
        ) : null}
        <Button
          label={submitting ? uploadLabel : "Submit verification"}
          arrow={!submitting}
          loading={submitting}
          disabled={!valid || Boolean(picking)}
          onPress={() => void submit()}
        />
      </StickyFooter>
    </SafeAreaView>
  );
}

function SectionTitle({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  const styles = useStyles();
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

/** Labelled input: a field-toned pill with an icon; the accent border marks focus. */
function FormField({
  label,
  icon,
  focused,
  disabled,
  children,
}: {
  label: string;
  icon: AppIconName;
  focused: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputWrap,
          focused && styles.inputWrapFocused,
          disabled && styles.inputWrapDisabled,
        ]}
      >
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
    <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
      <View style={styles.footerInner}>{children}</View>
    </View>
  );
}

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  flex: { flex: 1 },
  page: { ...Design.page, paddingBottom: 32 },
  pressed: { opacity: 0.72 },
  center: {
    flex: 1,
    justifyContent: "center",
    padding: 20,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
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

  // Header
  eyebrow: {
    color: C.primary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginTop: 14,
  },
  title: {
    color: C.text,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "800",
    letterSpacing: -1.1,
    marginTop: 4,
  },

  // Ink intro card
  intro: {
    marginTop: 20,
    padding: 20,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: C.ink,
    borderWidth: t.dark ? 1 : 0,
    borderColor: C.border,
    boxShadow: t.shadow.float,
  },
  introGlow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundImage:
      "radial-gradient(circle at 100% 0%, rgba(212, 255, 58, 0.2) 0%, rgba(212, 255, 58, 0) 60%)",
  },
  introIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.inkRaised,
    alignItems: "center",
    justifyContent: "center",
  },
  introTitle: {
    color: C.onInk,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: "800",
    letterSpacing: -0.5,
    marginTop: 14,
  },
  introText: {
    color: C.onInkMuted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 6,
  },

  // Sections and form
  sectionHeading: { marginTop: 28, marginBottom: 12, marginLeft: 4 },
  sectionTitle: {
    color: C.muted,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  sectionSubtitle: { color: C.muted, fontSize: 13, marginTop: 4 },
  card: {
    padding: 18,
    gap: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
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
  inputWrapDisabled: { opacity: 0.6 },
  input: {
    flex: 1,
    minHeight: 50,
    color: C.text,
    fontSize: 16,
    fontWeight: "600",
    paddingVertical: 12,
  },

  // Document progress and notices
  progressNote: {
    marginBottom: 12,
    padding: 16,
    borderRadius: 18,
    backgroundColor: C.limeSoft,
  },
  progressHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  progressTrack: {
    height: 6,
    marginTop: 14,
    borderRadius: 3,
    backgroundColor: C.surface,
    overflow: "hidden",
  },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: C.mark },
  notice: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 16,
    borderRadius: 18,
    backgroundColor: C.limeSoft,
  },
  noticeIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  noticeTitle: { color: C.text, fontSize: 15, fontWeight: "800", letterSpacing: -0.2 },
  noticeText: { color: C.muted, fontSize: 13.5, lineHeight: 20, marginTop: 8 },

  // Documents
  documentsCard: {
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
    overflow: "hidden",
  },
  documentRow: { padding: 16 },
  documentBorder: { borderBottomWidth: 1, borderBottomColor: C.divider },
  documentTop: { flexDirection: "row", gap: 12 },
  documentIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  documentIconDone: { backgroundColor: C.lime },
  documentTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  documentTitle: {
    flexShrink: 1,
    color: C.text,
    fontSize: 15,
    fontWeight: "700",
  },
  documentDescription: {
    color: C.muted,
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 4,
  },
  uploadButton: {
    minHeight: 52,
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: Design.radius.control,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: C.mark,
    backgroundColor: C.field,
  },
  uploadText: { color: C.primary, fontSize: 14, fontWeight: "700" },
  preview: {
    width: "100%",
    height: 150,
    borderRadius: 14,
    marginTop: 14,
    backgroundColor: C.field,
  },
  selectedFile: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    paddingLeft: 14,
    borderRadius: Design.radius.control,
    backgroundColor: C.field,
  },
  selectedName: { color: C.text, fontSize: 14, fontWeight: "700" },
  selectedMetaRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 },
  selectedMeta: { color: C.muted, fontSize: 12, fontWeight: "600" },
  selectedMetaDone: { color: C.success },
  replaceButton: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: Design.radius.pill,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  replaceText: { color: C.primary, fontSize: 13, fontWeight: "700" },

  // Error
  error: {
    marginTop: 16,
    padding: 16,
    borderRadius: 18,
    backgroundColor: C.dangerSoft,
  },
  errorHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  errorText: { flex: 1, color: C.danger, fontSize: 14, lineHeight: 21 },
  errorLink: { minHeight: 44, justifyContent: "center", marginTop: 6 },
  errorLinkText: { color: C.primary, fontSize: 14, fontWeight: "700" },

  // Consent
  consent: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    minHeight: 44,
    padding: 16,
    borderRadius: 18,
    backgroundColor: C.surface,
    borderWidth: 1.5,
    borderColor: C.border,
  },
  consentOn: { borderColor: C.mark },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: C.placeholder,
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: { backgroundColor: C.lime, borderColor: C.lime },
  consentText: { flex: 1, color: C.text, fontSize: 14, lineHeight: 21 },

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
    gap: 10,
  },
  helperText: { textAlign: "center", color: C.muted, fontSize: 13 },
}));
