import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { formatDate } from '@/lib/history';
import { t } from '@/lib/strings';
import { colors, radius } from '@/lib/theme';

export default function Home() {
  const db = useSQLiteContext();
  const [lastCheck, setLastCheck] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      db.getFirstAsync<{ last: number | null }>('SELECT MAX(created_at) AS last FROM checks').then((row) => {
        if (active) setLastCheck(row?.last ?? null);
      });
      return () => {
        active = false;
      };
    }, [db]),
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.tagline}>{t.tagline}</Text>

      <View style={styles.card}>
        <Text style={styles.title}>{t.homeTitle}</Text>
        <Text style={styles.body}>{t.homeBody}</Text>
        <Text style={styles.meta}>
          {t.lastCheck} {lastCheck ? formatDate(lastCheck) : t.noChecksYet}
        </Text>
      </View>

      <Button title={t.startCheck} onPress={() => router.push('/capture')} />
      <Button title={t.history} onPress={() => router.push('/history')} variant="secondary" />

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
  meta: { fontSize: 14, color: colors.muted, textAlign: 'left' },
  disclaimer: { fontSize: 13, lineHeight: 21, color: colors.muted, textAlign: 'left' },
});
