import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import type { Analysis } from '@/lib/api';
import { FootSide, saveCheck } from '@/lib/history';
import { t } from '@/lib/strings';
import { colors, radius } from '@/lib/theme';

type Props = { tempUri: string; analysis: Analysis };

export function SaveCheck({ tempUri, analysis }: Props) {
  const db = useSQLiteContext();
  const [side, setSide] = useState<FootSide | null>(null);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');

  async function save() {
    setStatus('saving');
    try {
      await saveCheck(db, { tempUri, analysis, side, note });
      setStatus('saved');
    } catch {
      setStatus('failed');
    }
  }

  if (status === 'saved') {
    return <Text style={[styles.info, { color: colors.primaryDark }]}>{t.saved}</Text>;
  }

  return (
    <View style={styles.card}>
      <Text style={styles.label}>{t.footSide}</Text>
      <View style={styles.row}>
        {(['right', 'left'] as const).map((s) => (
          <Pressable
            key={s}
            accessibilityRole="radio"
            accessibilityState={{ selected: side === s }}
            onPress={() => setSide(side === s ? null : s)}
            style={[styles.chip, side === s && styles.chipOn]}>
            <Text style={[styles.chipText, side === s && { color: '#fff' }]}>{t[s]}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder={t.notePlaceholder}
        placeholderTextColor={colors.muted}
        style={styles.input}
        maxLength={120}
        multiline
      />
      <Button title={t.saveCheck} onPress={save} loading={status === 'saving'} variant="secondary" />
      {status === 'failed' && <Text style={[styles.info, { color: colors.danger }]}>{t.saveFailed}</Text>}
      <Text style={styles.info}>{t.savedOnPhoneOnly}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10,
  },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink, textAlign: 'left' },
  row: { flexDirection: 'row', gap: 8 },
  chip: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 15, color: colors.ink },
  input: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    fontSize: 15,
    color: colors.ink,
    textAlign: 'right',
  },
  info: { fontSize: 13, color: colors.muted, textAlign: 'center' },
});
