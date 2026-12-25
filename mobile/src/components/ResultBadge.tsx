import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import type { ResultKey } from '@/lib/api';
import { radius, resultColors } from '@/lib/theme';

export function ResultBadge({ result, label, size = 'large' }: { result: ResultKey; label: string; size?: 'large' | 'small' }) {
  const c = resultColors[result];
  const large = size === 'large';
  return (
    <View accessibilityRole="summary" style={[large ? styles.large : styles.small, { backgroundColor: c.bg }]}>
      <Icon name={result} color={c.fg} size={large ? 30 : 15} />
      <Text selectable={large} style={[large ? styles.largeText : styles.smallText, { color: c.fg }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  large: { borderRadius: radius, borderCurve: 'continuous', padding: 20, gap: 10, alignItems: 'center' },
  largeText: { fontSize: 20, fontWeight: '700', textAlign: 'center', lineHeight: 32 },
  small: {
    borderRadius: 8,
    borderCurve: 'continuous',
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  smallText: { fontSize: 13, fontWeight: '600', textAlign: 'left' },
});
