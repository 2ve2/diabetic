import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { ResultBadge } from '@/components/ResultBadge';
import { type Check, formatDate, latestCheck, photoUri } from '@/lib/history';
import { t } from '@/lib/strings';
import { colors, radius } from '@/lib/theme';
import { startCheck } from '@/lib/tips';

export default function Home() {
  const db = useSQLiteContext();
  const [last, setLast] = useState<Check | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      latestCheck(db)
        .then((c) => active && setLast(c))
        .catch(() => {}); // the card is optional; the screen works without it
      return () => {
        active = false;
      };
    }, [db]),
  );

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.container}>
      <Text style={styles.tagline}>{t.tagline}</Text>

      <View style={styles.card}>
        <Text style={styles.title}>{t.homeTitle}</Text>
        <Text style={styles.body}>{t.homeBody}</Text>
        <Button title={t.startCheck} icon="camera" onPress={startCheck} />
      </View>

      {last && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.lastCheckA11y(formatDate(last.createdAt), last.label)}
          onPress={() => router.push({ pathname: '/check/[id]', params: { id: String(last.id) } })}
          style={({ pressed }) => [styles.card, styles.lastRow, pressed && { opacity: 0.85 }]}>
          <Image source={{ uri: photoUri(last) }} style={styles.thumb} />
          <View style={styles.lastText}>
            <Text style={styles.meta}>{t.lastCheckTitle}</Text>
            <Text style={styles.date}>{formatDate(last.createdAt)}</Text>
            <ResultBadge result={last.result} label={last.label} size="small" />
          </View>
          <Icon name="forward" color={colors.muted} size={16} />
        </Pressable>
      )}

      <Button title={t.history} icon="history" onPress={() => router.push('/history')} variant="secondary" />
      <Button title={t.tipsLink} icon="tips" onPress={() => router.push('/tips')} variant="secondary" />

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
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 12,
  },
  title: { fontSize: 20, fontWeight: '700', color: colors.ink, textAlign: 'left' },
  body: { fontSize: 16, lineHeight: 26, color: colors.ink, textAlign: 'left' },
  lastRow: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  thumb: { width: 64, height: 64, borderRadius: 10, borderCurve: 'continuous', backgroundColor: colors.border },
  lastText: { flex: 1, gap: 4 },
  meta: { fontSize: 13, color: colors.muted, textAlign: 'left' },
  date: { fontSize: 15, fontWeight: '600', color: colors.ink, textAlign: 'left' },
  disclaimer: { fontSize: 13, lineHeight: 21, color: colors.muted, textAlign: 'left' },
});
