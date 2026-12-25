import { router, Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { ResultBadge } from '@/components/ResultBadge';
import { type Check, deleteAllChecks, formatDate, listChecks, photoUri } from '@/lib/history';
import { t } from '@/lib/strings';
import { startCheck } from '@/lib/tips';
import { colors, radius } from '@/lib/theme';

export default function History() {
  const db = useSQLiteContext();
  const [checks, setChecks] = useState<Check[] | null>(null);

  const load = useCallback(() => {
    let active = true;
    listChecks(db).then((rows) => active && setChecks(rows));
    return () => {
      active = false;
    };
  }, [db]);

  useFocusEffect(load);

  function confirmDeleteAll() {
    Alert.alert(t.deleteAll, t.deleteAllConfirm, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: async () => {
          await deleteAllChecks(db);
          setChecks([]);
        },
      },
    ]);
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () =>
            checks && checks.length > 0 ? (
              <Pressable accessibilityRole="button" onPress={confirmDeleteAll} hitSlop={10}>
                <Text style={styles.headerAction}>{t.deleteAll}</Text>
              </Pressable>
            ) : null,
        }}
      />
      <FlatList
        data={checks ?? []}
        keyExtractor={(c) => String(c.id)}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          checks ? (
            <View style={styles.empty}>
              <Icon name="history" color={colors.muted} size={44} />
              <Text style={styles.emptyText}>{t.historyEmpty}</Text>
              <Button
                title={t.startCheck}
                icon="camera"
                onPress={startCheck}
              />
            </View>
          ) : (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
          )
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/check/[id]', params: { id: String(item.id) } })}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}>
            <Image source={{ uri: photoUri(item) }} style={styles.thumb} />
            <View style={styles.rowText}>
              <Text style={styles.date}>{formatDate(item.createdAt)}</Text>
              <ResultBadge result={item.result} label={item.label} size="small" />
              {(item.side || item.note) && (
                <Text style={styles.note} numberOfLines={1}>
                  {[item.side && t[item.side], item.note].filter(Boolean).join(' · ')}
                </Text>
              )}
            </View>
            <Icon name="forward" color={colors.muted} size={16} />
          </Pressable>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, gap: 12 },
  empty: { alignItems: 'stretch', gap: 16, marginTop: 40 },
  emptyText: { fontSize: 16, lineHeight: 26, color: colors.muted, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    alignItems: 'center',
  },
  thumb: { width: 72, height: 72, borderRadius: 10, backgroundColor: colors.border },
  rowText: { flex: 1, gap: 6 },
  date: { fontSize: 15, fontWeight: '600', color: colors.ink, textAlign: 'left' },
  note: { fontSize: 13, color: colors.muted, textAlign: 'left' },
  headerAction: { color: colors.danger, fontSize: 15 },
});
