import { StyleSheet, Text, View } from 'react-native';

import type { ResultKey } from '@/lib/api';
import { radius, resultColors } from '@/lib/theme';

export function ResultBadge({ result, label, size = 'large' }: { result: ResultKey; label: string; size?: 'large' | 'small' }) {
  const c = resultColors[result];
  const large = size === 'large';
  return (
    <View accessibilityRole="summary" style={[large ? styles.large : styles.small, { backgroundColor: c.bg }]}>
      <Text style={[large ? styles.largeText : styles.smallText, { color: c.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  large: { borderRadius: radius, padding: 20 },
  largeText: { fontSize: 20, fontWeight: '700', textAlign: 'center', lineHeight: 32 },
  small: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  smallText: { fontSize: 13, fontWeight: '600', textAlign: 'left' },
});
