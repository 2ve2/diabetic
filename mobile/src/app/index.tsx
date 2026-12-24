import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { t } from '@/lib/strings';
import { colors, radius } from '@/lib/theme';

export default function Home() {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.tagline}>{t.tagline}</Text>

      <View style={styles.card}>
        <Text style={styles.title}>{t.homeTitle}</Text>
        <Text style={styles.body}>{t.homeBody}</Text>
      </View>

      <Button title={t.startCheck} onPress={() => router.push('/capture')} />

      <Text style={styles.disclaimer}>{t.disclaimer}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16 },
  tagline: { fontSize: 16, color: colors.muted, textAlign: 'center' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 8,
  },
  title: { fontSize: 20, fontWeight: '700', color: colors.ink, textAlign: 'left' },
  body: { fontSize: 16, lineHeight: 26, color: colors.ink, textAlign: 'left' },
  disclaimer: { fontSize: 13, lineHeight: 21, color: colors.muted, textAlign: 'left' },
});
