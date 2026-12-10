import { AppIcon, type AppIconName } from "@/components/app-icon";
import { Button, ScreenHeader } from "@/components/ui/kit";
import { PressableScale, enter } from "@/components/ui/motion";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import { initials } from "@/lib/trip-format";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  removePassengerProfileImage,
  updatePassengerProfile,
  uploadPassengerProfileImage,
} from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { pickProfileImage } from "@/lib/profile-image";
import { usePassengerAuth } from "@/providers/passenger-auth-provider";

type FieldKey = "name" | "phone" | "city";

export default function ProfileEditScreen() {
  const styles = useStyles();
  const C = useColors();
  const router = useRouter();
  const { session, passenger, refresh } = usePassengerAuth();
  const [name, setName] = useState(passenger?.name ?? "");
  const [phone, setPhone] = useState(passenger?.phone ?? "");
  const [city, setCity] = useState(passenger?.city ?? "");
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState<FieldKey | null>(null);

  const valid = name.trim().length >= 2 && city.trim().length >= 2;
  const profileImageSource = photoPreview
    ? { uri: photoPreview }
    : passenger?.profileImageUrl && session
      ? {
          uri: `${API_URL}${passenger.profileImageUrl}`,
          headers: { "x-vaya-session": session },
        }
      : null;

  function blur(key: FieldKey) {
    setFocus((current) => (current === key ? null : current));
  }

  async function changePhoto() {
    if (!session || photoBusy) return;

    setPhotoBusy(true);
    setError(null);

    try {
      const selected = await pickProfileImage();
      if (!selected) return;

      setPhotoPreview(selected.uri);
      await uploadPassengerProfileImage(session, {
        contentType: selected.contentType,
        fileData: selected.fileData,
      });
      await refresh();
    } catch (reason) {
      setPhotoPreview(null);
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to update profile photo",
      );
    } finally {
      setPhotoBusy(false);
    }
  }

  async function removePhoto() {
    if (!session || photoBusy || !passenger?.profileImageUrl) return;

    setPhotoBusy(true);
    setError(null);

    try {
      await removePassengerProfileImage(session);
      setPhotoPreview(null);
      await refresh();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to remove profile photo",
      );
    } finally {
      setPhotoBusy(false);
    }
  }

  async function save() {
    if (!session || !valid || saving) return;

    setSaving(true);
    setError(null);

    try {
      await updatePassengerProfile(session, {
        name: name.trim(),
        phone: phone.trim(),
        city: city.trim(),
      });
      await refresh();
      router.back();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to update profile",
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
        <ScreenHeader title="Personal details" fallback="/profile" />

        <Animated.View entering={enter(0)} style={styles.photoCard}>
          <View pointerEvents="none" style={styles.glow} />
          {/* The avatar is a shortcut to the photo button below, so screen readers skip it. */}
          <Pressable
            accessible={false}
            focusable={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            disabled={photoBusy}
            onPress={() => void changePhoto()}
            style={({ pressed }) => [styles.photoPress, pressed && !photoBusy && styles.pressed]}
          >
            <View style={styles.ring}>
              <View style={styles.photo}>
                {profileImageSource ? (
                  <Image
                    source={profileImageSource}
                    style={styles.photoImage}
                    contentFit="cover"
                  />
                ) : (
                  <Text style={styles.photoInitials}>
                    {initials(name || passenger?.name || "Vaya User")}
                  </Text>
                )}
                {photoBusy ? (
                  <View style={styles.photoBusy}>
                    <ActivityIndicator color="#FFFFFF" />
                  </View>
                ) : null}
              </View>
            </View>
            <View style={styles.cameraBadge}>
              <AppIcon name="camera" size={15} color={C.onLime} />
            </View>
          </Pressable>

          <Text style={styles.photoTitle}>Profile photo</Text>
          <Text style={styles.photoText}>
            This photo is used across your passenger account and driver
            profile.
          </Text>
          <View style={styles.photoActions}>
            <PressableScale
              accessibilityRole="button"
              disabled={photoBusy}
              onPress={() => void changePhoto()}
              style={[styles.photoButton, photoBusy && styles.disabled]}
            >
              {photoBusy ? (
                <ActivityIndicator size="small" color={C.onLime} />
              ) : (
                <>
                  <AppIcon name="camera" size={16} color={C.onLime} />
                  <Text style={styles.photoButtonText}>
                    {passenger?.profileImageUrl
                      ? "Change photo"
                      : "Upload photo"}
                  </Text>
                </>
              )}
            </PressableScale>
            {passenger?.profileImageUrl ? (
              <PressableScale
                accessibilityRole="button"
                disabled={photoBusy}
                onPress={() => void removePhoto()}
                style={[styles.removePhotoButton, photoBusy && styles.disabled]}
              >
                <AppIcon name="trash" size={16} color={C.danger} />
                <Text style={styles.removePhotoText}>Remove</Text>
              </PressableScale>
            ) : null}
          </View>
        </Animated.View>

        <Animated.View entering={enter(1)} style={styles.notice}>
          <View style={styles.noticeIcon}>
            <AppIcon name="mail" size={17} color={C.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.noticeTitle}>Account email</Text>
            <Text style={styles.noticeText}>
              {passenger?.email ?? "Your signed-in email"} is managed by your Vaya
              login and cannot be changed here.
            </Text>
          </View>
        </Animated.View>

        <Animated.View entering={enter(2)} style={styles.card}>
          <Field label="Full name" icon="profile" focused={focus === "name"}>
            <TextInput
              accessibilityLabel="Full name"
              value={name}
              onChangeText={setName}
              onFocus={() => setFocus("name")}
              onBlur={() => blur("name")}
              autoCapitalize="words"
              style={styles.input}
              placeholder="Full name"
              placeholderTextColor={C.placeholder}
              selectionColor={C.primary}
            />
          </Field>

          <Field label="Phone number" icon="phone" focused={focus === "phone"}>
            <TextInput
              accessibilityLabel="e.g. 071 234 5678"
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
          </Field>

          <Field label="Home city" icon="pin" focused={focus === "city"}>
            <TextInput
              accessibilityLabel="Johannesburg"
              value={city}
              onChangeText={setCity}
              onFocus={() => setFocus("city")}
              onBlur={() => blur("city")}
              autoCapitalize="words"
              style={styles.input}
              placeholder="Johannesburg"
              placeholderTextColor={C.placeholder}
              selectionColor={C.primary}
            />
          </Field>
        </Animated.View>

        {error ? (
          <View style={styles.error}>
            <AppIcon name="alert" size={18} color={C.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Animated.View entering={enter(3)}>
          <Button
            label="Save changes"
            loading={saving}
            disabled={!valid}
            onPress={() => void save()}
            style={styles.primary}
          />
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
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

const PHOTO = 112;

const useStyles = themedStyles((C, t) => ({
  safe: { flex: 1, backgroundColor: C.background },
  page: Design.page,
  flex: { flex: 1 },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.45 },

  // Photo picker.
  photoCard: {
    marginTop: 12,
    alignItems: "center",
    padding: 20,
    paddingTop: 24,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  glow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundImage: `radial-gradient(circle at 50% 0%, rgba(255, 107, 44, ${t.dark ? 0.28 : 0.16}) 0%, rgba(255, 107, 44, 0) 62%)`,
  },
  photoPress: { width: PHOTO, height: PHOTO },
  ring: {
    width: PHOTO,
    height: PHOTO,
    borderRadius: PHOTO / 2,
    padding: 4,
    borderWidth: 2,
    borderColor: C.lime,
    boxShadow: t.shadow.button,
  },
  photo: {
    flex: 1,
    borderRadius: PHOTO / 2,
    overflow: "hidden",
    backgroundColor: C.field,
    alignItems: "center",
    justifyContent: "center",
  },
  photoImage: { width: "100%", height: "100%" },
  photoInitials: { color: C.text, fontSize: 32, fontWeight: "800", letterSpacing: -0.8 },
  photoBusy: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.35)",
  },
  cameraBadge: {
    position: "absolute",
    right: 0,
    bottom: 2,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: C.surface,
    backgroundColor: C.lime,
    alignItems: "center",
    justifyContent: "center",
  },
  photoTitle: { color: C.text, fontSize: 18, fontWeight: "800", letterSpacing: -0.4, marginTop: 16 },
  photoText: {
    color: C.muted,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 4,
    maxWidth: 300,
  },
  photoActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
    marginTop: 16,
  },
  photoButton: {
    minHeight: 46,
    minWidth: 150,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 18,
    borderRadius: Design.radius.pill,
    backgroundColor: C.lime,
    boxShadow: t.shadow.button,
  },
  photoButtonText: { color: C.onLime, fontSize: 14, fontWeight: "700" },
  removePhotoButton: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 16,
    borderRadius: Design.radius.pill,
    backgroundColor: C.dangerSoft,
  },
  removePhotoText: { color: C.danger, fontSize: 14, fontWeight: "700" },

  // Email notice.
  notice: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 16,
    borderRadius: 20,
    backgroundColor: C.primarySoft,
  },
  noticeIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  noticeTitle: { color: C.text, fontSize: 15, fontWeight: "700" },
  noticeText: { color: C.muted, fontSize: 13.5, lineHeight: 20, marginTop: 2 },

  // Form.
  card: {
    marginTop: 14,
    padding: 18,
    gap: 16,
    borderRadius: Design.radius.card,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    boxShadow: t.shadow.card,
  },
  field: { gap: 8 },
  label: { color: C.muted, fontSize: 13, fontWeight: "600" },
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
  inputWrapFocused: { borderColor: C.lime },
  input: {
    flex: 1,
    minHeight: 50,
    color: C.text,
    fontSize: 16,
    fontWeight: "600",
    paddingVertical: 12,
  },

  error: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 20,
    backgroundColor: C.dangerSoft,
    padding: 16,
  },
  errorText: { flex: 1, color: C.danger, fontSize: 14, lineHeight: 21 },
  primary: { marginTop: 20 },
}));
