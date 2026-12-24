import { router, Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { ResultBadge } from '@/components/ResultBadge';
import { Check, deleteAllChecks, formatDate, listChecks, photoUri } from '@/lib/history';
import { t } from '@/lib/strings';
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
        contentContainerStyle={styles.list}
        ListEmptyComponent={checks ? <Text style={styles.empty}>{t.historyEmpty}</Text> : undefined}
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
          </Pressable>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, gap: 12 },
  empty: { fontSize: 16, lineHeight: 26, color: colors.muted, textAlign: 'center', marginTop: 40 },
  row: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius,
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
