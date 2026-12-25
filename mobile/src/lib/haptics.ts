import * as Haptics from 'expo-haptics';

// Light feedback on iOS only; Android vibration motors vary too much to feel the same.
const enabled = process.env.EXPO_OS === 'ios';

/** The photo was taken or picked. */
export function tapFeedback() {
  if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** A result appeared. A plain light tap on purpose: no "success" pattern for a medical result. */
export function resultFeedback() {
  if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** The photo failed the quality check and must be retaken. */
export function rejectFeedback() {
  if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
}
