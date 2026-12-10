import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

const android = Platform.OS === "android";

/**
 * Fire-and-forget haptics. Every call is a no-op on web, and on a development
 * build that predates expo-haptics (the native module is optional, so calls
 * reject instead of crashing).
 */
function run(task: () => Promise<void>) {
  if (Platform.OS === "web") return;
  task().catch(() => undefined);
}

export const haptic = {
  /** Light tap for opening surfaces and confirming a press. */
  tap: () =>
    run(() =>
      android
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Virtual_Key)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
    ),
  /** Detent tick for stepping through options such as dates and seat counts. */
  select: () =>
    run(() =>
      android
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick)
        : Haptics.selectionAsync(),
    ),
  /** Soft bump when a drag crosses the point where letting go will act. */
  threshold: () =>
    run(() =>
      android
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Gesture_End)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft),
    ),
  /** Firm confirmation for committing an action, such as running a search. */
  commit: () =>
    run(() =>
      android
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
    ),
};
