import { StyleSheet } from "react-native";
import type { BookingTone } from "@/lib/trip-state";
import { Design } from "./design";

const C = Design.color;

/** Badge colours for booking states. Every pair meets WCAG AA contrast. */
export const toneStyles: Record<BookingTone, { badge: object; text: object }> = {
  warning: StyleSheet.create({ badge: { backgroundColor: C.warningSoft }, text: { color: C.warning } }),
  success: StyleSheet.create({ badge: { backgroundColor: C.successSoft }, text: { color: C.success } }),
  info: StyleSheet.create({ badge: { backgroundColor: C.primarySoft }, text: { color: C.primaryDark } }),
  neutral: StyleSheet.create({ badge: { backgroundColor: "#EEEFEA" }, text: { color: C.muted } }),
};
