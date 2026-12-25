import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { ResultBadge } from '@/components/ResultBadge';
import { Check, deleteCheck, formatDate, getCheck, photoUri } from '@/lib/history';
import { t } from '@/lib/strings';
import { colors, radius } from '@/lib/theme';

export default function CheckDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [check, setCheck] = useState<Check | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    getCheck(db, Number(id)).then((c) => active && setCheck(c));
    return () => {
      active = false;
    };
  }, [db, id]);

  if (check === undefined) return null;
  if (check === null) return <Text style={[styles.meta, { padding: 20 }]}>{t.notFound}</Text>;

  function confirmDelete() {
    Alert.alert(t.deleteCheck, t.deleteCheckConfirm, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: async () => {
          await deleteCheck(db, check!);
          router.back();
        },
      },
    ]);
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.container}>
      <Image source={{ uri: photoUri(check) }} style={styles.photo} />
      <Text style={styles.date}>{formatDate(check.createdAt)}</Text>
      {(check.side || check.note) && (
        <Text style={styles.meta}>{[check.side && t[check.side], check.note].filter(Boolean).join(' · ')}</Text>
      )}
      <ResultBadge result={check.result} label={check.label} />
      <Text style={styles.disclaimer}>{t.disclaimer}</Text>
      <Button title={t.compare} icon="compare" onPress={() => router.push({ pathname: '/compare', params: { a: String(check.id) } })} />
      <Button title={t.deleteCheck} icon="trash" onPress={confirmDelete} variant="secondary" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 14 },
  photo: { width: '100%', aspectRatio: 1, borderRadius: radius, backgroundColor: colors.border },
  date: { fontSize: 17, fontWeight: '600', color: colors.ink, textAlign: 'left' },
  meta: { fontSize: 15, color: colors.muted, textAlign: 'left' },
  disclaimer: { fontSize: 13, lineHeight: 21, color: colors.muted, textAlign: 'left' },
});
