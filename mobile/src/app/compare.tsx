import { useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ResultBadge } from '@/components/ResultBadge';
import { Check, formatDate, listChecks, photoUri } from '@/lib/history';
import { t } from '@/lib/strings';
import { colors, radius } from '@/lib/theme';

function Panel({ title, check }: { title: string; check: Check | undefined }) {
  return (
    <View style={styles.panel}>
      <Text style={styles.panelTitle}>{title}</Text>
      {check ? (
        <>
          <Image source={{ uri: photoUri(check) }} style={styles.photo} />
          <Text style={styles.date}>{formatDate(check.createdAt)}</Text>
          <ResultBadge result={check.result} label={check.label} size="small" />
        </>
      ) : (
        <View style={[styles.photo, styles.placeholder]} />
      )}
    </View>
  );
}

export default function Compare() {
  const { a } = useLocalSearchParams<{ a: string }>();
  const db = useSQLiteContext();
  const [checks, setChecks] = useState<Check[]>([]);
  const [otherId, setOtherId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    listChecks(db).then((rows) => {
      if (!active) return;
      setChecks(rows);
      // Default to the check saved just before this one.
      const current = rows.find((c) => c.id === Number(a));
      const earlier = rows.find((c) => current && c.createdAt < current.createdAt);
      setOtherId(earlier?.id ?? null);
    });
    return () => {
      active = false;
    };
  }, [db, a]);

  const current = checks.find((c) => c.id === Number(a));
  const other = checks.find((c) => c.id === otherId);
  const others = checks.filter((c) => c.id !== Number(a));

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.pair}>
        <Panel title={t.thisCheck} check={current} />
        <Panel title={t.otherCheck} check={other} />
      </View>

      <Text style={styles.pickTitle}>{others.length ? t.comparePick : t.compareNone}</Text>
      <FlatList
        horizontal
        data={others}
        keyExtractor={(c) => String(c.id)}
        contentContainerStyle={{ gap: 10 }}
        showsHorizontalScrollIndicator={false}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: item.id === otherId }}
            accessibilityLabel={formatDate(item.createdAt)}
            onPress={() => setOtherId(item.id)}
            style={[styles.pick, item.id === otherId && styles.pickOn]}>
            <Image source={{ uri: photoUri(item) }} style={styles.pickThumb} />
            <Text style={styles.pickDate} numberOfLines={2}>
              {formatDate(item.createdAt)}
            </Text>
          </Pressable>
        )}
      />
      <Text style={styles.disclaimer}>{t.disclaimer}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  pair: { flexDirection: 'row', gap: 10 },
  panel: { flex: 1, gap: 6 },
  panelTitle: { fontSize: 14, fontWeight: '700', color: colors.ink, textAlign: 'left' },
  photo: { width: '100%', aspectRatio: 1, borderRadius: radius, backgroundColor: colors.border },
  placeholder: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.muted, backgroundColor: 'transparent' },
  date: { fontSize: 13, color: colors.muted, textAlign: 'left' },
  pickTitle: { fontSize: 15, fontWeight: '600', color: colors.ink, textAlign: 'left' },
  pick: { width: 96, gap: 4, padding: 4, borderRadius: 12, borderWidth: 2, borderColor: 'transparent' },
  pickOn: { borderColor: colors.primary },
  pickThumb: { width: 84, height: 84, borderRadius: 10, backgroundColor: colors.border },
  pickDate: { fontSize: 11, color: colors.muted, textAlign: 'left' },
  disclaimer: { fontSize: 13, lineHeight: 21, color: colors.muted, textAlign: 'left' },
});
