import * as Haptics from 'expo-haptics';

// Light feedback on iOS only; Android vibration motors vary too much to feel the same.
const enabled = process.env.EXPO_OS === 'ios';

/** The photo was taken or picked. */
export function tapFeedback() {
  if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** A result or a retake message appeared. Neutral on purpose: no "success" buzz for a medical result. */
export function resultFeedback() {
  if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}
