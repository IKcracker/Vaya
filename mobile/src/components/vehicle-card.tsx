import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Design } from "@/constants/design";
import { themedStyles, useColors } from "@/hooks/use-design";
import type { MobileDriverVehicle } from "@/lib/auth";
import { AppIcon } from "./app-icon";
import { Badge, type BadgeTone } from "./ui/kit";
import { PressableScale } from "./ui/motion";

type Props = {
  vehicle: MobileDriverVehicle;
  busy?: boolean;
  disabled?: boolean;
  onVerify: () => void;
  onEdit?: () => void;
  onManage?: () => void;
  onPrimary?: () => void;
  onRemove?: () => void;
};

/** Vehicle status → badge colour. Approved is green; rejected or suspended is red; the rest wait. */
function vehicleTone(status: string): BadgeTone {
  if (status === "Approved") return "success";
  if (status === "Rejected" || status === "Suspended") return "danger";
  return "warning";
}

/** One vehicle: name, plate, status, verification progress and its actions. */
export function VehicleCard({
  vehicle,
  busy = false,
  disabled = false,
  onVerify,
  onEdit,
  onManage,
  onPrimary,
  onRemove,
}: Props) {
  const styles = useStyles();
  const C = useColors();
  const approved = vehicle.status === "Approved";
  const name = `${vehicle.make} ${vehicle.model}`;
  const verification = vehicle.verification;
  const ratio =
    verification && verification.requiredCount > 0
      ? Math.min(1, verification.approvedRequiredCount / verification.requiredCount)
      : null;
  const verifyLabel = approved ? "View documents" : "Complete verification";
  const secondary = onEdit ?? onManage;

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={[styles.tile, approved && styles.tileAccent]}>
          <AppIcon name="car" size={20} color={approved ? C.primary : C.text} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.cardMeta}>
            {vehicle.year} · {vehicle.color}
          </Text>
        </View>
        {busy ? <ActivityIndicator color={C.primary} /> : null}
        <Badge label={vehicle.status} tone={vehicleTone(vehicle.status)} />
      </View>

      <View style={styles.plateRow}>
        <View style={styles.plate} accessible accessibilityLabel={`Registration ${vehicle.registration}`}>
          <Text style={styles.plateText} numberOfLines={1}>
            {vehicle.registration}
          </Text>
        </View>
        {vehicle.isPrimary ? (
          <View style={styles.primaryTag}>
            <AppIcon name="star" size={12} color={C.primary} />
            <Text style={styles.primaryTagText}>Primary vehicle</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.verification}>
        <View style={styles.verificationHead}>
          <Text style={styles.verificationTitle}>Vehicle verification</Text>
          {verification ? (
            <Text style={styles.verificationCount}>
              {verification.approvedRequiredCount}/{verification.requiredCount} approved
            </Text>
          ) : null}
        </View>
        {ratio !== null ? (
          <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.fill, { width: `${Math.round(ratio * 100)}%` }]} />
          </View>
        ) : null}
        <Text style={styles.verificationText}>
          {vehicle.checks || "Upload your registration and roadworthy documents to begin verification."}
        </Text>
      </View>

      <View style={styles.actions}>
        <PressableScale
          scaleTo={0.97}
          accessibilityRole="button"
          accessibilityLabel={`${verifyLabel}, ${name}`}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={onVerify}
          style={[styles.verifyButton, disabled && styles.disabled]}
        >
          <AppIcon name="document" size={17} color={C.primary} />
          <Text style={styles.verifyText} numberOfLines={1}>
            {verifyLabel}
          </Text>
        </PressableScale>
        {secondary ? (
          <PressableScale
            scaleTo={0.97}
            accessibilityRole="button"
            accessibilityLabel={`${onEdit ? "Edit" : "Manage"} ${name}`}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={secondary}
            style={[styles.editButton, disabled && styles.disabled]}
          >
            {onEdit ? <AppIcon name="edit" size={16} color={C.text} /> : null}
            <Text style={styles.editText}>{onEdit ? "Edit" : "Manage"}</Text>
          </PressableScale>
        ) : null}
      </View>

      {onPrimary || onRemove ? (
        <View style={styles.cardFooter}>
          {onPrimary && !vehicle.isPrimary ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Set ${name} as primary`}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={onPrimary}
              style={({ pressed }) => [styles.link, (pressed || disabled) && styles.dim]}
            >
              <AppIcon name="star" size={15} color={C.primary} />
              <Text style={styles.linkText}>Set as primary</Text>
            </Pressable>
          ) : (
            <Text style={styles.note}>{vehicle.isPrimary ? "Used by default for new rides" : ""}</Text>
          )}
          {onRemove ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${name}`}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={onRemove}
              style={({ pressed }) => [styles.link, (pressed || disabled) && styles.dim]}
            >
              <AppIcon name="trash" size={15} color={C.danger} />
              <Text style={styles.removeText}>Remove</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = themedStyles((C, t) => ({
  flex: { flex: 1 },
  card: { padding: 18, borderRadius: Design.radius.card, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, boxShadow: t.shadow.card },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  tile: { width: 44, height: 44, borderRadius: 14, backgroundColor: C.field, alignItems: "center", justifyContent: "center" },
  tileAccent: { backgroundColor: C.limeSoft },
  cardTitle: { color: C.text, fontSize: 17, fontWeight: "800", letterSpacing: -0.4 },
  cardMeta: { color: C.muted, fontSize: 13, marginTop: 2 },
  plateRow: { marginTop: 14, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  plate: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: Design.radius.pill, backgroundColor: C.field, flexShrink: 1 },
  plateText: { color: C.text, fontSize: 14, fontWeight: "800", letterSpacing: 1.6 },
  primaryTag: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: Design.radius.pill, backgroundColor: C.limeSoft },
  primaryTagText: { color: C.primary, fontSize: 12, fontWeight: "700" },
  verification: { marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.divider, gap: 8 },
  verificationHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  verificationTitle: { color: C.text, fontSize: 14, fontWeight: "700" },
  verificationCount: { color: C.muted, fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  verificationText: { color: C.muted, fontSize: 13, lineHeight: 19 },
  track: { height: 6, borderRadius: 3, backgroundColor: C.field, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 3, backgroundColor: C.lime },
  actions: { marginTop: 16, flexDirection: "row", gap: 10 },
  verifyButton: { flex: 1, minHeight: 48, paddingHorizontal: 16, borderRadius: Design.radius.pill, backgroundColor: C.limeSoft, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  verifyText: { color: C.primary, fontSize: 14, fontWeight: "700", flexShrink: 1 },
  editButton: { minHeight: 48, minWidth: 92, paddingHorizontal: 18, borderRadius: Design.radius.pill, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  editText: { color: C.text, fontSize: 14, fontWeight: "700" },
  cardFooter: { marginTop: 6, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" },
  link: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 },
  linkText: { color: C.primary, fontSize: 13, fontWeight: "700" },
  removeText: { color: C.danger, fontSize: 13, fontWeight: "700" },
  note: { flex: 1, color: C.muted, fontSize: 12.5 },
  dim: { opacity: 0.6 },
  disabled: { opacity: 0.45 },
}));
