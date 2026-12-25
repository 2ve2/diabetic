import { SymbolView } from 'expo-symbols';
import type { ColorValue } from 'react-native';

// One place for the app's icons: SF Symbols on iOS, Material Symbols on Android.
// The app is always right-to-left, so "forward" points left.
const ICONS = {
  camera: { ios: 'camera.fill', android: 'photo_camera' },
  photo: { ios: 'photo.on.rectangle', android: 'photo_library' },
  flashOn: { ios: 'bolt.fill', android: 'flash_on' },
  flashOff: { ios: 'bolt.slash.fill', android: 'flash_off' },
  history: { ios: 'clock.arrow.circlepath', android: 'history' },
  tips: { ios: 'lightbulb.fill', android: 'lightbulb' },
  forward: { ios: 'chevron.left', android: 'chevron_left' },
  close: { ios: 'xmark', android: 'close' },
  retake: { ios: 'arrow.counterclockwise', android: 'refresh' },
  home: { ios: 'house.fill', android: 'home' },
  trash: { ios: 'trash', android: 'delete' },
  compare: { ios: 'rectangle.split.2x1', android: 'compare' },
  lock: { ios: 'lock.fill', android: 'lock' },
  sun: { ios: 'sun.max.fill', android: 'light_mode' },
  steady: { ios: 'hand.raised.fill', android: 'back_hand' },
  frame: { ios: 'viewfinder', android: 'center_focus_strong' },
  distance: { ios: 'ruler', android: 'straighten' },
  lens: { ios: 'sparkles', android: 'auto_awesome' },
  no_signs: { ios: 'checkmark.circle.fill', android: 'check_circle' },
  inconclusive: { ios: 'questionmark.circle.fill', android: 'help' },
  attention: { ios: 'exclamationmark.triangle.fill', android: 'warning' },
  unsupported: { ios: 'arrow.counterclockwise.circle.fill', android: 'replay' },
} as const satisfies Record<string, { ios: string; android: string }>;

export type IconName = keyof typeof ICONS;

type Props = { name: IconName; size?: number; color: ColorValue };

/** Decorative by default: put the meaning in the surrounding text or the control's label. */
export function Icon({ name, size = 22, color }: Props) {
  const { ios, android } = ICONS[name];
  return (
    <SymbolView
      name={{ ios, android, web: android }}
      size={size}
      tintColor={color}
      resizeMode="scaleAspectFit"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
